import * as THREE from 'three/webgpu';
import {
  ConstructorPiel, construirAlmofar, construirCapa, construirExtremos, lerp, pesosColumna, radioTorso,
  type NombreHueso, type Pesos, type Proporciones,
} from './cuerpo.ts';
import { PIEZAS, caraVisible, pilaDeCapas, type DefinicionCaballero } from './equipo.ts';
import { crearCabeza } from './rostro.ts';
import type { ClaveMaterial } from './materiales-caballero.ts';

/**
 * El armero (F5): genera por código cada pieza del equipo sobre el cuerpo del caballero y lo
 * funde todo en UNA malla con pieles (un grupo por material). Las placas rígidas llevan pesos por
 * vértice; las prendas son tubos que se deforman con el cuerpo. Cada capa se separa del cuerpo
 * según la pila de grosores de `equipo.ts`, así que nada atraviesa lo que tapa.
 *
 * Convención: de pie en el origen, mirando hacia −Z, +X a su derecha (como `cuerpo.ts`).
 */

type Reposo = Record<NombreHueso, THREE.Vector3>;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const suave = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** Superficie paramétrica (u alrededor, v a lo largo) → geometría indexada con UV. */
export function superficie(nu: number, nv: number, f: (u: number, v: number, out: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const k = j * (nu + 1) + i;
    f(i / nu, j / nv, p);
    pos.set([p.x, p.y, p.z], k * 3);
    uv.set([i / nu, j / nv], k * 2);
  }
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Tubo de radio variable a lo largo de una curva (bordes vueltos, cuernos, cordones). */
export function tuboCurva(puntos: THREE.Vector3[], radio: (t: number) => number, seg = 6, cerrado = false): THREE.BufferGeometry {
  const n = puntos.length;
  const marcos = puntos.map((p, i) => {
    const a = puntos[cerrado ? (i - 1 + n) % n : Math.max(0, i - 1)]!, b = puntos[cerrado ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const t = b.clone().sub(a).normalize();
    const arriba = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const nn = new THREE.Vector3().crossVectors(t, arriba).normalize();
    const bb = new THREE.Vector3().crossVectors(t, nn).normalize();
    return { p, nn, bb };
  });
  const filas = cerrado ? n : n - 1;
  return superficie(seg, filas, (u, v, o) => {
    const k = Math.round(v * filas) % n;
    const m = marcos[k]!;
    const r = radio(v);
    const a = u * TAU;
    o.copy(m.p).addScaledVector(m.nn, Math.cos(a) * r).addScaledVector(m.bb, Math.sin(a) * r);
  });
}

/** Une varias geometrías (solo posición, UV e índices). */
function unir(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const b = pos.length / 3;
    const p = g.getAttribute('position'), u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    const ix = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: p.count }, (_, k) => k);
    for (const k of ix) idx.push(b + k);
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  r.setIndex(idx);
  return r;
}

interface Segmento { h: NombreHueso; a: THREE.Vector3; b: THREE.Vector3 }
/** Pesos de un punto según el tramo de la extremidad más cercano, mezclando en las articulaciones. */
function pesosCadena(p: THREE.Vector3, cadena: Segmento[], padre: NombreHueso): Pesos {
  let mejor = 0, dMin = Infinity, tMejor = 0;
  const ab = new THREE.Vector3(), ap = new THREE.Vector3();
  cadena.forEach((s, i) => {
    ab.subVectors(s.b, s.a);
    const t = THREE.MathUtils.clamp(ap.subVectors(p, s.a).dot(ab) / ab.lengthSq(), 0, 1);
    const d = p.distanceTo(s.a.clone().addScaledVector(ab, t));
    if (d < dMin) { dMin = d; mejor = i; tMejor = t; }
  });
  const s = cadena[mejor]!;
  const previo = mejor > 0 ? cadena[mejor - 1]!.h : padre;
  if (tMejor < 0.12) { const w = 0.5 + tMejor / 0.24; return [[s.h, w], [previo, 1 - w]]; }
  if (tMejor > 0.88 && mejor < cadena.length - 1) { const w = 0.5 + (1 - tMejor) / 0.24; return [[s.h, w], [cadena[mejor + 1]!.h, 1 - w]]; }
  return [[s.h, 1]];
}

// Radios del cuerpo desnudo (sin grosor) en metros normalizados, como en construirCapa.
const rBrazo = (t: number, c: number): [number, number] => [lerp(0.062, 0.048, t) * Math.sqrt(c), lerp(0.058, 0.046, t) * Math.sqrt(c)];
const rAntebrazo = (t: number, c: number): [number, number] => [lerp(0.048, 0.036, t) * Math.sqrt(c), lerp(0.044, 0.03, t) * Math.sqrt(c)];
const rMuslo = (t: number, c: number): [number, number] => [lerp(0.088, 0.058, t) * c, lerp(0.088, 0.06, t) * c];
const rPierna = (t: number, c: number): [number, number] => {
  const pant = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.012;
  return [lerp(0.056, 0.038, t) * Math.sqrt(c), lerp(0.058, 0.04, t) * Math.sqrt(c) + pant];
};

export interface ResultadoArmero {
  geo: THREE.BufferGeometry;
  /** Donde va el yelmo cargado (bacinete) si lo hay: hueso de la cabeza y su posición local. */
  bacinete: boolean;
  conVisera: boolean;
  alturaYelmo: number;
}

/** Construye la geometría completa del caballero. `M` da el índice de material para cada clave. */
export function armarCaballero(d: DefinicionCaballero, p: Proporciones, reposo: Reposo, M: (c: ClaveMaterial) => number, hayBacinete: boolean): ResultadoArmero {
  const a = new Armero(d, p, reposo, M, hayBacinete);
  return a.construir();
}

class Armero {
  readonly cp = new ConstructorPiel();
  readonly s: number;
  readonly c: number;
  readonly e: DefinicionCaballero['equipo'];
  readonly pila: ReturnType<typeof pilaDeCapas>;
  /** Centro de la cabeza en reposo. */
  readonly hc: THREE.Vector3;

  constructor(readonly d: DefinicionCaballero, readonly p: Proporciones, readonly r: Reposo, readonly M: (c: ClaveMaterial) => number, readonly hayBacinete: boolean) {
    this.s = p.altura / 1.78;
    this.c = p.complexion;
    this.e = d.equipo;
    this.pila = pilaDeCapas(this.e);
    this.hc = V(0, r.cabeza.y + 0.06 * this.s, 0.006 * this.s);
  }

  /** Grosor acumulado de la capa `id` en la zona (0 si no está). */
  g(zona: 'torso' | 'brazos' | 'piernas', id: string): number {
    const i = this.pila.nombres[zona].indexOf(id);
    return i < 0 ? 0 : this.pila[zona][i]!;
  }
  /** Grosor de lo más exterior en la zona. */
  fuera(zona: 'torso' | 'brazos' | 'piernas'): number {
    return this.pila[zona][this.pila[zona].length - 1] ?? 0;
  }

  cadenaBrazo(l: 'd' | 'i'): Segmento[] {
    const r = this.r, m = r[`mano_${l}`], co = r[`antebrazo_${l}`];
    return [
      { h: `brazo_${l}`, a: r[`brazo_${l}`], b: co },
      { h: `antebrazo_${l}`, a: co, b: m },
      { h: `mano_${l}`, a: m, b: m.clone().add(m.clone().sub(co).normalize().multiplyScalar(0.18 * this.s)) },
    ];
  }
  cadenaPierna(l: 'd' | 'i'): Segmento[] {
    const r = this.r;
    return [
      { h: `muslo_${l}`, a: r[`muslo_${l}`], b: r[`pierna_${l}`] },
      { h: `pierna_${l}`, a: r[`pierna_${l}`], b: r[`pie_${l}`] },
      { h: `pie_${l}`, a: r[`pie_${l}`], b: r[`punta_${l}`] },
    ];
  }

  /**
   * Tubo (o parte de tubo) alrededor de un tramo a→b. `ang` en vueltas: 0 = `lado`, 0.25 = `frente`.
   * `radio(t)` da los semiejes [hacia lado, hacia frente] en metros reales.
   */
  tubo(a: THREE.Vector3, b: THREE.Vector3, lado: THREE.Vector3, frente: THREE.Vector3, t0: number, t1: number, radio: (t: number, ang: number) => [number, number], ang0 = 0, ang1 = 1, nu = 20, nv = 8): THREE.BufferGeometry {
    const eje = b.clone().sub(a);
    return superficie(nu, nv, (u, v, o) => {
      const t = lerp(t0, t1, v);
      const ang = lerp(ang0, ang1, u);
      const [rx, rz] = radio(t, ang);
      o.copy(a).addScaledVector(eje, t).addScaledVector(lado, Math.cos(ang * TAU) * rx).addScaledVector(frente, Math.sin(ang * TAU) * rz);
    });
  }

  /** Lado "hacia fuera y arriba" del brazo en reposo (perpendicular al hueso, en el plano XY). */
  marcoBrazo(_l: 'd' | 'i', h: THREE.Vector3, b: THREE.Vector3): { lado: THREE.Vector3; frente: THREE.Vector3 } {
    const eje = b.clone().sub(h).normalize();
    const lado = V(-eje.y, eje.x, 0).normalize();
    if (lado.y < 0) lado.negate();
    return { lado, frente: V(0, 0, -1) };
  }
  marcoPierna(l: 'd' | 'i'): { lado: THREE.Vector3; frente: THREE.Vector3 } {
    return { lado: V(l === 'd' ? 1 : -1, 0, 0), frente: V(0, 0, -1) };
  }

  construir(): ResultadoArmero {
    const { cp, r, p, e, M } = this;
    const ocultaCabeza = ['gran_yelmo', 'almete'].includes(e.yelmo);
    construirExtremos(cp, r, p, { piel: M('piel'), guantes: M('cuero'), zapatos: M('cuero') }, false);
    if (!ocultaCabeza) this.cabeza();

    // Prendas: de dentro hacia fuera.
    const acolchado = PIEZAS[e.torsoAcolchado]!;
    construirCapa(cp, r, p, { grosor: this.g('torso', e.torsoAcolchado), largoFaldon: acolchado.largo, mangas: 'muneca', piernas: false }, { torso: M('gambeson'), brazos: M('gambeson'), piernas: M('gambeson') });
    const piernaInterior = e.muslos === 'quijotes' ? 'calzas' : e.muslos;
    construirCapa(cp, r, p, { grosor: this.g('piernas', piernaInterior), torso: false, mangas: 'ninguna', piernas: true }, { torso: M('calzas'), brazos: M('calzas'), piernas: e.muslos === 'calzas_malla' ? M('malla') : M('calzas') });
    if (e.torsoMalla !== 'malla_ninguna') {
      const f = PIEZAS[e.torsoMalla]!;
      construirCapa(cp, r, p, { grosor: this.g('torso', e.torsoMalla), largoFaldon: f.largo, mangas: f.mangas ?? 'muneca', piernas: false }, { torso: M('malla'), brazos: M('malla'), piernas: M('malla') });
    }
    if (e.cuello === 'almofar') construirAlmofar(cp, r, p, M('malla'), false, this.fuera('torso') * 0.6);
    if (e.cuello === 'camal') construirAlmofar(cp, r, p, M('malla'), true, this.fuera('torso') * 0.6);
    this.torsoPlacas();
    this.cintura();
    if (e.sobreveste !== 'sobreveste_ninguna') {
      const f = PIEZAS[e.sobreveste]!;
      construirCapa(cp, r, p, { grosor: this.g('torso', e.sobreveste), largoFaldon: e.cintura === 'escarcelas' ? Math.max(f.largo ?? 0.6, 0.66) : f.largo, mangas: 'ninguna', piernas: false, abrirFaldon: 0.06 },
        { torso: M('heraldica'), brazos: M('heraldica'), piernas: M('heraldica'), faldon: M('campo') });
    }
    this.hombros();
    this.brazos();
    this.manos();
    this.piernas();
    this.pies();
    this.capa();
    this.escudo();
    const yelmo = this.yelmo();
    return { geo: cp.terminar(), bacinete: e.yelmo === 'bacinete' && this.hayBacinete, conVisera: e.visera === 'visera_perro', alturaYelmo: yelmo };
  }

  // -------------------------------------------------------------------------------------------
  cabeza(): void {
    const { cp, M, s, hc, e, d } = this;
    const conPelo = e.yelmo === 'yelmo_ninguno' && e.cuello !== 'almofar';
    const g = crearCabeza(d.rostro, hc, V(0.078 * s, 0.1 * s, 0.09 * s), conPelo);
    cp.rigida(g.cara, M('piel'), [['cabeza', 1]]);
    cp.rigida(g.ojos, M('ojos'), [['cabeza', 1]]);
    cp.rigida(g.iris, M('iris'), [['cabeza', 1]]);
    cp.rigida(g.cejas, M('pelo'), [['cabeza', 1]]);
    cp.rigida(g.labios, M('labios'), [['cabeza', 1]]);
    if (g.pelo) cp.rigida(g.pelo, M('pelo'), [['cabeza', 1]]);
    // Con almófar la barba quedaría dentro de la malla: solo asoma la perilla.
    if (g.barba && caraVisible(e) && (e.cuello !== 'almofar' || d.rostro.barba === 'perilla')) cp.rigida(g.barba, M('pelo'), [['cabeza', 1]]);
  }

  /** Forma del torso con grosor `g`: semiejes en la altura normalizada `y`. */
  rt(y: number, g: number): { rx: number; rz: number } {
    const t = radioTorso(y, this.p);
    return { rx: t.rx + g * this.s, rz: t.rz + g * this.s };
  }

  torsoPlacas(): void {
    const { e, cp, M, s } = this;
    if (e.torsoPlacas === 'placas_ninguna') return;
    const g = this.g('torso', e.torsoPlacas);
    const peto = e.torsoPlacas === 'peto';
    const yb = peto ? 0.95 : 0.86;
    // Escote y sisas: más alto delante y detrás que en los costados.
    const arriba = (a: number) => 1.45 - 0.085 * Math.pow(Math.abs(Math.cos(a * TAU)), 1.5);
    const punto = (a: number, v: number, o: THREE.Vector3, extra = 0): THREE.Vector3 => {
      const y = lerp(yb - (peto ? 0.03 * Math.pow(Math.max(0, Math.sin(a * TAU)), 4) : 0), arriba(a), v);
      const { rx, rz } = this.rt(y, g + extra);
      const delante = Math.max(0, Math.sin(a * TAU));
      // El peto es abombado y lleva quilla en el centro.
      const bombeo = peto ? 1 + 0.1 * Math.sin(Math.PI * v) * delante : 1;
      const quilla = peto ? 0.012 * Math.exp(-Math.pow((a - 0.25) / 0.045, 2)) * suave(0, 0.5, v) : 0;
      return o.set(Math.cos(a * TAU) * rx, y * s, 0.005 * s - Math.sin(a * TAU) * (rz * bombeo + quilla * s));
    };
    const pesos = (q: THREE.Vector3) => pesosColumna(q.y, s);
    const mat = peto ? M('acero') : e.torsoPlacas === 'brigantina' ? M('terciopelo') : M('cuero');
    cp.pieza(superficie(40, 14, (u, v, o) => { punto(u, v, o); }), mat, pesos);
    if (peto) {
      // Bordes vueltos abajo y en el escote.
      const abajo: THREE.Vector3[] = [], cuello: THREE.Vector3[] = [];
      for (let i = 0; i < 40; i++) { abajo.push(punto(i / 40, 0, V(), 0.004)); cuello.push(punto(i / 40, 1, V(), 0.002)); }
      cp.pieza(tuboCurva(abajo, () => 0.006 * s, 5, true), M('acero'), pesos);
      cp.pieza(tuboCurva(cuello, () => 0.005 * s, 5, true), M('acero'), pesos);
    } else {
      // Remaches de las placas interiores: filas sobre el pecho y la espalda.
      const brig = e.torsoPlacas === 'brigantina';
      const filas = brig ? 11 : 7, cols = brig ? 30 : 20;
      const remaches: THREE.BufferGeometry[] = [];
      for (let f = 0; f < filas; f++) for (let k = 0; k < cols; k++) {
        const a = (k + (f % 2) * 0.5) / cols;
        if (Math.abs(Math.cos(a * TAU)) > 0.93) continue; // sisas
        const v = (f + 0.5) / filas * 0.92;
        const q = punto(a, v, V(), 0.003);
        const rem = new THREE.OctahedronGeometry((brig ? 0.0042 : 0.007) * s, 0);
        rem.scale(1, 1, 0.5);
        rem.lookAt(V(Math.cos(a * TAU), 0, -Math.sin(a * TAU)));
        rem.translate(q.x, q.y, q.z);
        remaches.push(rem);
      }
      cp.pieza(unir(remaches), M('adorno'), pesos);
    }
  }

  cintura(): void {
    const { e, cp, M, s } = this;
    const gT = this.fuera('torso');
    if (e.cintura === 'cinturon') {
      const pts: THREE.Vector3[] = [];
      const y = 0.885;
      const rx = (0.17 * this.c + gT + 0.014) * s, rz = (0.12 * this.c + gT + 0.014) * s;
      for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; pts.push(V(Math.cos(a) * rx, y * s - Math.sin(a) * 0.03 * s * 0, 0.005 * s - Math.sin(a) * rz)); }
      cp.pieza(tuboCurva(pts, () => 0.011 * s, 5, true), M('cuero'), () => [['cadera', 1]]);
      const hebilla = new THREE.BoxGeometry(0.045 * s, 0.035 * s, 0.008 * s);
      hebilla.translate(0, y * s, 0.005 * s - rz - 0.008 * s);
      cp.rigida(hebilla, M('adorno'), [['cadera', 1]]);
      return;
    }
    // Faldar: tres lamas que se ensanchan hacia abajo, debajo del peto.
    const gP = e.torsoPlacas === 'placas_ninguna' ? gT : this.g('torso', e.torsoPlacas);
    for (let k = 0; k < 3; k++) {
      const y0 = 0.97 - k * 0.045, y1 = y0 - 0.06;
      const extra = 0.006 + k * 0.007;
      cp.pieza(superficie(36, 3, (u, v, o) => {
        const a = u * TAU;
        const y = lerp(y0, y1, v);
        const rx = (0.168 * this.c + gP + extra + v * 0.012) * s, rz = (0.118 * this.c + gP + extra + v * 0.014) * s;
        o.set(Math.cos(a) * rx, y * s, 0.005 * s - Math.sin(a) * rz);
      }), M('acero'), (q) => [['cadera', 1 - suave(0.88, 0.82, q.y / s) * 0.3], ['columna1', 0]]);
    }
    if (e.cintura === 'escarcelas') {
      for (const l of ['d', 'i'] as const) {
        const cad = this.cadenaPierna(l);
        const { lado, frente } = this.marcoPierna(l);
        const gL = this.fuera('piernas');
        // Escarcela: placa curva delante del muslo que cuelga del faldar.
        const pl = this.tubo(cad[0]!.a, cad[0]!.b, lado, frente, -0.02, 0.42, (t) => {
          const [rx, rz] = rMuslo(t, this.c);
          return [(rx + gL + 0.03) * s, (rz + gL + 0.035) * s];
        }, 0.05, 0.47, 14, 5);
        cp.pieza(pl, M('acero'), (q) => {
          const t = THREE.MathUtils.clamp((r0y(cad) - q.y) / (r0y(cad) - cad[0]!.b.y), 0, 1);
          return [['cadera', 1 - t * 0.6], [`muslo_${l}`, t * 0.6]];
        });
      }
    }
  }

  hombros(): void {
    const { e, cp, M, s } = this;
    if (e.hombros === 'hombros_ninguno') return;
    const grande = e.hombros === 'guardabrazos';
    const gB = this.fuera('brazos');
    for (const l of ['d', 'i'] as const) {
      const cad = this.cadenaBrazo(l);
      const h = cad[0]!.a, co = cad[0]!.b;
      const { lado, frente } = this.marcoBrazo(l, h, co);
      const eje = co.clone().sub(h).normalize();
      // Cúpula sobre la articulación del hombro.
      const R = (0.072 * Math.sqrt(this.c) + gB * 0.55 + (grande ? 0.022 : 0.01)) * s;
      const centro = h.clone().addScaledVector(eje, 0.02 * s);
      const polo = lado.clone().multiplyScalar(0.6).addScaledVector(eje, -0.8).normalize();
      const t1 = new THREE.Vector3().crossVectors(polo, frente).normalize();
      const t2 = new THREE.Vector3().crossVectors(polo, t1).normalize();
      const tope = grande ? 1.45 : 1.25;
      const cupula = superficie(24, 8, (u, v, o) => {
        const th = v * tope, ph = u * TAU;
        o.copy(centro).addScaledVector(polo, Math.cos(th) * R).addScaledVector(t1, Math.sin(th) * Math.cos(ph) * R * (grande ? 1.15 : 1)).addScaledVector(t2, Math.sin(th) * Math.sin(ph) * R * (grande ? 1.25 : 1));
      });
      cp.pieza(cupula, M('acero'), () => [[`clavicula_${l}`, 0.45], [`brazo_${l}`, 0.55]]);
      // Lamas bajo la cúpula, por fuera del brazo.
      const n = grande ? 4 : 3;
      for (let k = 0; k < n; k++) {
        const ta = 0.08 + k * 0.1, tb = ta + 0.13;
        const ext = (n - k) * 0.003 + (grande ? 0.012 : 0.006);
        const lama = this.tubo(h, co, lado, frente, ta, tb, (t) => {
          const [rx, rz] = rBrazo(t, this.c);
          return [(rx + gB + ext) * s, (rz + gB + ext) * s];
        }, grande ? -0.36 : -0.3, grande ? 0.36 : 0.3, 16, 2);
        cp.pieza(lama, M('acero'), (q) => pesosCadena(q, cad, `clavicula_${l}`));
      }
    }
  }

  brazos(): void {
    const { e, cp, M, s } = this;
    if (e.brazos === 'brazos_ninguno') return;
    const g = this.g('brazos', e.brazos);
    for (const l of ['d', 'i'] as const) {
      const cad = this.cadenaBrazo(l);
      const [sup, inf] = cad;
      const ms = this.marcoBrazo(l, sup!.a, sup!.b);
      const pw = (q: THREE.Vector3) => pesosCadena(q, cad, `clavicula_${l}`);
      cp.pieza(this.tubo(sup!.a, sup!.b, ms.lado, ms.frente, e.hombros === 'hombros_ninguno' ? 0.1 : 0.42, 0.84, (t) => {
        const [rx, rz] = rBrazo(t, this.c); return [(rx + g) * s, (rz + g) * s];
      }, 0, 1, 18, 5), M('acero'), pw);
      const mi = this.marcoBrazo(l, inf!.a, inf!.b);
      cp.pieza(this.tubo(inf!.a, inf!.b, mi.lado, mi.frente, 0.12, 0.9, (t) => {
        const [rx, rz] = rAntebrazo(t, this.c); return [(rx + g + t * 0.004) * s, (rz + g + t * 0.004) * s];
      }, 0, 1, 18, 5), M('acero'), pw);
      // Codal: cúpula en el codo (detrás) con su aleta en forma de abanico por fuera.
      const co = sup!.b;
      const R = (0.05 * Math.sqrt(this.c) + g + 0.01) * s;
      const atras = V(0, 0, 1).addScaledVector(ms.lado, 0.25).normalize();
      const t1 = new THREE.Vector3().crossVectors(atras, V(0, 1, 0)).normalize();
      const t2 = new THREE.Vector3().crossVectors(atras, t1).normalize();
      cp.pieza(superficie(16, 6, (u, v, o) => {
        const th = v * 1.2, ph = u * TAU;
        o.copy(co).addScaledVector(atras, Math.cos(th) * R * 0.9).addScaledVector(t1, Math.sin(th) * Math.cos(ph) * R).addScaledVector(t2, Math.sin(th) * Math.sin(ph) * R * 1.2);
      }), M('acero'), () => [[`brazo_${l}`, 0.5], [`antebrazo_${l}`, 0.5]]);
      const aleta = new THREE.CircleGeometry(0.045 * s, 14, -Math.PI / 2, Math.PI);
      aleta.scale(1, 1.25, 1);
      const fuera = ms.lado.clone().setY(0).normalize();
      aleta.lookAt(fuera);
      aleta.translate(co.x + fuera.x * (R + 0.006 * s), co.y, co.z + 0.01 * s);
      cp.pieza(aleta, M('acero'), () => [[`brazo_${l}`, 0.5], [`antebrazo_${l}`, 0.5]]);
    }
  }

  manos(): void {
    const { e, cp, M, s, r } = this;
    if (e.manos === 'guantes') return;
    const reloj = e.manos === 'guanteletes';
    const g = this.fuera('brazos');
    for (const l of ['d', 'i'] as const) {
      const m = r[`mano_${l}`], co = r[`antebrazo_${l}`];
      const dir = m.clone().sub(co).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
      // Concha sobre el dorso de la mano.
      const concha = new THREE.SphereGeometry(1, 14, 10, 0, TAU, 0, Math.PI * 0.62);
      concha.rotateX(Math.PI); // abierta hacia la muñeca
      concha.scale(0.05 * s, (reloj ? 0.07 : 0.085) * s, 0.058 * s);
      concha.applyQuaternion(q);
      concha.translate(m.x + dir.x * 0.07 * s, m.y + dir.y * 0.07 * s, m.z + dir.z * 0.07 * s);
      cp.rigida(concha, M('acero'), [[`mano_${l}`, 1]]);
      // Puño acampanado (reloj de arena: estrecho en la muñeca y abierto arriba).
      const ms = this.marcoBrazo(l, co, m);
      const puno = this.tubo(co, m, ms.lado, ms.frente, reloj ? 0.7 : 0.62, 1.04, (t) => {
        const [rx, rz] = rAntebrazo(Math.min(t, 1), this.c);
        const abre = reloj ? 1 + Math.pow(Math.abs(t - 0.95) / 0.3, 2) * 0.5 : 1 + (1 - t) * 0.9;
        return [(rx * abre + g + 0.008) * s, (rz * abre + g + 0.008) * s];
      }, 0, 1, 18, 4);
      cp.pieza(puno, M('acero'), () => [[`antebrazo_${l}`, 0.55], [`mano_${l}`, 0.45]]);
    }
  }

  piernas(): void {
    const { e, cp, M, s } = this;
    for (const l of ['d', 'i'] as const) {
      const cad = this.cadenaPierna(l);
      const { lado, frente } = this.marcoPierna(l);
      const pw = (q: THREE.Vector3) => pesosCadena(q, cad, 'cadera');
      if (e.muslos === 'quijotes') {
        const g = this.g('piernas', 'quijotes');
        cp.pieza(this.tubo(cad[0]!.a, cad[0]!.b, lado, frente, 0.06, 0.9, (t) => {
          const [rx, rz] = rMuslo(t, this.c); return [(rx + g) * s, (rz + g + 0.006) * s];
        }, -0.12, 0.62, 18, 6), M('acero'), pw);
      }
      if (e.rodillas === 'rodilleras') {
        const ro = cad[1]!.a;
        const gR = this.fuera('piernas') + 0.012;
        const R = (0.055 * this.c + gR) * s;
        const centro = ro.clone().add(V(0, 0, -0.02 * s));
        const t1 = V(1, 0, 0), t2 = V(0, 1, 0), polo = V(0, 0, -1);
        cp.pieza(superficie(16, 6, (u, v, o) => {
          const th = v * 1.25, ph = u * TAU;
          o.copy(centro).addScaledVector(polo, Math.cos(th) * R).addScaledVector(t1, Math.sin(th) * Math.cos(ph) * R).addScaledVector(t2, Math.sin(th) * Math.sin(ph) * R * 1.15);
        }), M('acero'), () => [[`muslo_${l}`, 0.5], [`pierna_${l}`, 0.5]]);
        const aleta = new THREE.CircleGeometry(0.04 * s, 12);
        aleta.scale(0.8, 1.1, 1);
        aleta.lookAt(lado);
        aleta.translate(ro.x + lado.x * (0.06 * this.c + gR) * s, ro.y, ro.z - 0.005 * s);
        cp.pieza(aleta, M('acero'), () => [[`muslo_${l}`, 0.5], [`pierna_${l}`, 0.5]]);
      }
      if (e.espinillas === 'grebas') {
        const g = this.g('piernas', 'grebas');
        cp.pieza(this.tubo(cad[1]!.a, cad[1]!.b, lado, frente, 0.08, 0.93, (t) => {
          const [rx, rz] = rPierna(t, this.c); return [(rx + g) * s, (rz + g) * s];
        }, 0, 1, 18, 7), M('acero'), pw);
      }
    }
  }

  pies(): void {
    const { e, cp, M, s, r } = this;
    for (const l of ['d', 'i'] as const) {
      const pp = r[`pie_${l}`];
      const pesosPie = (q: THREE.Vector3): Pesos => { const w = suave(-0.04, -0.12, q.z / s); return [[`pie_${l}`, 1 - w], [`punta_${l}`, w]]; };
      if (e.pies === 'botas' && e.espinillas !== 'grebas') {
        const cad = this.cadenaPierna(l);
        const { lado, frente } = this.marcoPierna(l);
        const g = this.fuera('piernas') + 0.006;
        cp.pieza(this.tubo(cad[1]!.a, cad[1]!.b, lado, frente, 0.3, 1.02, (t) => {
          const [rx, rz] = rPierna(t, this.c); return [(rx + g + (t < 0.4 ? 0.006 : 0)) * s, (rz + g + (t < 0.4 ? 0.006 : 0)) * s];
        }, 0, 1, 16, 6), M('cuero'), (q) => pesosCadena(q, cad, 'cadera'));
      }
      if (e.pies === 'escarpes' || e.pies === 'escarpes_goticos') {
        const gotico = e.pies === 'escarpes_goticos';
        // Lamas sobre el empeine y la puntera; la gótica se alarga en punta.
        const zTalon = pp.z + 0.04 * s, zPunta = pp.z - (gotico ? 0.27 : 0.2) * s;
        const n = 6;
        for (let k = 0; k < n; k++) {
          const v0 = k / n, v1 = (k + 1.25) / n;
          cp.pieza(superficie(14, 3, (u, v, o) => {
            const t = lerp(v0, Math.min(1, v1), v);
            const z = lerp(zTalon, zPunta, t);
            const ancho = (gotico ? Math.max(0.004, 0.058 * Math.pow(Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45), 1.3)) : 0.058 * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, t - 0.35) / 0.65, 2)))) * s;
            const alto = (0.06 - t * 0.035) * s;
            const a = u * Math.PI;
            o.set(pp.x + Math.cos(a) * ancho, 0.012 * s + Math.sin(a) * alto + k * 0.0015 * s, z);
          }), M('acero'), pesosPie);
        }
      }
    }
  }

  capa(): void {
    const { e, cp, M, s } = this;
    if (e.capa === 'capa_ninguna') return;
    const largo = PIEZAS[e.capa]!.largo ?? 0.7;
    const g = this.fuera('torso') + 0.03 + (e.hombros !== 'hombros_ninguno' ? 0.02 : 0);
    cp.pieza(superficie(28, 14, (u, v, o) => {
      const a = lerp(0.53, 0.97, u) * TAU;
      const y = lerp(1.47, largo, v);
      const { rx, rz } = this.rt(Math.max(1.0, Math.min(1.44, y)), g);
      const abre = 1 + v * 0.35;
      const pliegue = Math.sin(u * TAU * 4) * 0.012 * v * s;
      o.set(Math.cos(a) * (rx * abre + pliegue), y * s, 0.005 * s - Math.sin(a) * (rz * abre + pliegue) + v * 0.05 * s);
    }), M('tela'), (q) => (q.y / s > 0.95 ? pesosColumna(q.y, s) : [['cadera', 1]]));
    // Broche sobre el pecho.
    const broche = new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.006 * s, 12);
    broche.rotateX(Math.PI / 2);
    const { rz } = this.rt(1.42, g);
    broche.translate(0, 1.42 * s, 0.005 * s - rz * 0.6);
    cp.rigida(broche, M('adorno'), [['pecho', 1]]);
  }

  escudo(): void {
    const { d, cp, M, s } = this;
    if (d.escudo === 'ninguno') return;
    if (d.escudo === 'broquel') {
      // Broquel colgado de la cadera izquierda: disco de acero con su umbo.
      const g = new THREE.SphereGeometry(0.16 * s, 24, 6, 0, TAU, 0, 0.42);
      const umbo = new THREE.SphereGeometry(0.045 * s, 12, 6, 0, TAU, 0, Math.PI / 2);
      umbo.translate(0, 0.14 * s, 0);
      const geo = unir([g, umbo]);
      geo.rotateZ(Math.PI / 2);
      geo.translate(-(0.2 * this.c + this.fuera('torso')) * s - 0.13 * s, 0.84 * s, 0.03 * s);
      cp.rigida(geo, M('acero'), [['cadera', 1]]);
      return;
    }
    // Escudo a la espalda (colgado del tiracol): frente con el blasón, dorso de madera y canto.
    const cometa = d.escudo === 'cometa';
    const ancho = (cometa ? 0.46 : 0.5) * s, alto = (cometa ? 0.78 : 0.6) * s;
    // Medio ancho del escudo (0–0.5) a una fracción k de su altura, de arriba (0) a la punta (1).
    const medio = (k: number) => cometa
      ? 0.5 * (1 - Math.pow(k, 1.5)) * (k < 0.14 ? 0.86 + k : 1)
      : k < 0.35 ? 0.5 : 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow((k - 0.35) / 0.65, 2)));
    const contorno: THREE.Vector2[] = [];
    const N = 24;
    for (let i = 0; i < N; i++) { const t = i / N; contorno.push(new THREE.Vector2(lerp(-0.5, 0.5, t) * ancho, (0.5 + (cometa ? 0.05 * Math.sin(Math.PI * t) : 0)) * alto)); }
    for (let i = 0; i < N; i++) { const k = i / N; contorno.push(new THREE.Vector2(medio(k) * ancho, (0.5 - k) * alto)); }
    for (let i = 0; i < N; i++) { const k = 1 - i / N; contorno.push(new THREE.Vector2(-medio(k) * ancho, (0.5 - k) * alto)); }
    const forma = new THREE.Shape(contorno);
    const frente = new THREE.ShapeGeometry(forma, 6);
    // UV normalizada al rectángulo del escudo (la textura del blasón cubre 100 × 120).
    const pos = frente.getAttribute('position');
    const uvs = frente.getAttribute('uv');
    const curvar = (geo: THREE.BufferGeometry, dz: number) => {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, dz - Math.pow(p.getX(i) / ancho, 2) * 0.12 * s);
    };
    for (let i = 0; i < pos.count; i++) uvs.setXY(i, pos.getX(i) / ancho + 0.5, pos.getY(i) / alto + 0.5);
    curvar(frente, 0);
    const dorso = frente.clone();
    curvar(dorso, -0.012 * s);
    const canto = tuboCurva(contorno.map((v) => V(v.x, v.y, -Math.pow(v.x / ancho, 2) * 0.12 * s - 0.006 * s)), () => 0.009 * s, 5, true);
    const colocar = (geo: THREE.BufferGeometry) => {
      geo.rotateY(Math.PI); // el frente mira hacia atrás (+Z)
      geo.rotateZ(0.18);
      const { rz } = this.rt(1.2, this.fuera('torso'));
      geo.translate(0.03 * s, 1.12 * s, 0.005 * s + rz + (0.06 + (this.e.capa !== 'capa_ninguna' ? 0.04 : 0)) * s);
      return geo;
    };
    const pesos = (q: THREE.Vector3) => pesosColumna(Math.max(q.y, 1.1 * s), s);
    cp.pieza(colocar(frente), M('escudo'), pesos);
    cp.pieza(colocar(dorso), M('madera'), pesos);
    cp.pieza(colocar(canto), M('cuero'), pesos);
  }

  /** Yelmo (salvo el bacinete cargado, que se cuelga del hueso aparte). Devuelve la altura de su cima. */
  yelmo(): number {
    const { e, cp, M, s, hc } = this;
    const piezas: { geo: THREE.BufferGeometry; mat: ClaveMaterial }[] = [];
    const lathe = (perfil: [number, number][], seg = 40, sz = 1.08) => {
      const g = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg);
      g.scale(1, 1, sz);
      return g;
    };
    let cima = 0.13;
    switch (e.yelmo) {
      case 'nasal': {
        const perfil: [number, number][] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          perfil.push([0.118 * Math.pow(1 - t, 0.75) * (1 + 0.06 * Math.sin(t * Math.PI)), t * 0.175]);
        }
        const casco = lathe(perfil.reverse(), 40, 1.12);
        casco.translate(0, 0.045, 0);
        const banda = new THREE.TorusGeometry(0.119, 0.006, 6, 40);
        banda.rotateX(Math.PI / 2);
        banda.scale(1, 1, 1.12);
        banda.translate(0, 0.05, 0);
        const nasal = new THREE.BoxGeometry(0.024, 0.09, 0.006);
        nasal.translate(0, 0.01, -0.136);
        piezas.push({ geo: casco, mat: 'acero' }, { geo: banda, mat: 'acero' }, { geo: nasal, mat: 'acero' });
        cima = 0.22;
        break;
      }
      case 'capelina': {
        const perfil: [number, number][] = [[0, 0.19], [0.06, 0.18], [0.1, 0.14], [0.122, 0.08], [0.124, 0.04], [0.2, 0.0], [0.215, -0.012], [0.2, -0.005], [0.124, 0.032]];
        const g = lathe(perfil, 44, 1.1);
        g.translate(0, 0.02, 0.005);
        piezas.push({ geo: g, mat: 'acero' });
        cima = 0.21;
        break;
      }
      case 'gran_yelmo': {
        const perfil: [number, number][] = [[0, 0.165], [0.09, 0.155], [0.122, 0.12], [0.128, 0.06], [0.13, -0.08], [0.128, -0.155], [0.12, -0.16]];
        const g = lathe(perfil, 40, 1.1);
        piezas.push({ geo: g, mat: 'acero' });
        for (const sx of [-1, 1]) {
          const ranura = new THREE.BoxGeometry(0.052, 0.009, 0.02);
          ranura.translate(sx * 0.038, 0.012, -0.136);
          piezas.push({ geo: ranura, mat: 'forro' });
        }
        for (let i = 0; i < 12; i++) {
          const ag = new THREE.BoxGeometry(0.006, 0.006, 0.02);
          ag.translate(0.03 + (i % 3) * 0.016, -0.05 - Math.floor(i / 3) * 0.018, -0.134);
          piezas.push({ geo: ag, mat: 'forro' });
        }
        const cruzV = new THREE.BoxGeometry(0.022, 0.25, 0.008);
        cruzV.translate(0, -0.035, -0.143);
        const cruzH = new THREE.BoxGeometry(0.2, 0.02, 0.008);
        cruzH.translate(0, 0.035, -0.139);
        piezas.push({ geo: cruzV, mat: 'adorno' }, { geo: cruzH, mat: 'adorno' });
        cima = 0.17;
        break;
      }
      case 'almete': {
        const perfil: [number, number][] = [[0, 0.155], [0.07, 0.145], [0.112, 0.1], [0.126, 0.03], [0.124, -0.06], [0.112, -0.12], [0.085, -0.155], [0.075, -0.16]];
        piezas.push({ geo: lathe(perfil, 40, 1.13), mat: 'acero' });
        // Visera baja abombada y ranura de visión.
        const visera = new THREE.SphereGeometry(0.132, 28, 10, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.45, Math.PI * 0.38);
        visera.rotateY(Math.PI / 2);
        visera.scale(1, 1, 1.13);
        piezas.push({ geo: visera, mat: 'acero' });
        const ranura = new THREE.BoxGeometry(0.13, 0.01, 0.03);
        ranura.translate(0, 0.012, -0.135);
        piezas.push({ geo: ranura, mat: 'forro' });
        const rondela = new THREE.CylinderGeometry(0.035, 0.035, 0.006, 16);
        rondela.rotateX(Math.PI / 2);
        rondela.translate(0, -0.1, 0.138);
        piezas.push({ geo: rondela, mat: 'acero' });
        cima = 0.16;
        break;
      }
      case 'bacinete': {
        cima = 0.2;
        if (!this.hayBacinete) {
          // Sin el modelo del Taller: bacinete sencillo en punta.
          const perfil: [number, number][] = [[0, 0.21], [0.05, 0.17], [0.1, 0.1], [0.122, 0.03], [0.124, -0.04], [0.118, -0.06]];
          piezas.push({ geo: lathe(perfil, 40, 1.1), mat: 'acero' });
        }
        break;
      }
    }
    // Cimeras y penachos sobre la cima.
    if (e.visera === 'penacho') {
      for (let i = 0; i < 5; i++) {
        const pl = new THREE.ConeGeometry(0.014, 0.24, 6, 1);
        pl.translate(0, 0.12, 0);
        pl.rotateX(0.5 + i * 0.08);
        pl.rotateZ((i - 2) * 0.18);
        pl.translate(0, cima - 0.01, 0.04);
        piezas.push({ geo: pl, mat: 'tela2' });
      }
    }
    if (e.visera === 'cimera') {
      for (const sx of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(sx * (0.05 + t * 0.11), cima - 0.02 + Math.sin(t * 1.9) * 0.16, -t * 0.03)); }
        piezas.push({ geo: tuboCurva(pts, (t) => 0.024 * (1 - t) + 0.002, 8), mat: 'tela' });
      }
    }
    for (const pz of piezas) {
      pz.geo.scale(s, s, s);
      pz.geo.translate(hc.x, hc.y, hc.z);
      cp.rigida(pz.geo.index ? pz.geo : pz.geo, M(pz.mat), [['cabeza', 1]]);
    }
    // Gorjal: anillos de placas sobre el cuello que se apoyan en los hombros.
    if (e.cuello === 'gorjal') {
      const yb = 1.43, yt = 1.56;
      for (let k = 0; k < 3; k++) {
        const y0 = lerp(yb, yt, k / 3), y1 = lerp(yb, yt, (k + 1.3) / 3);
        cp.pieza(superficie(32, 3, (u, v, o) => {
          const a = u * TAU;
          const y = lerp(y0, y1, v);
          const rr = lerp(0.15, 0.07, suave(yb, yb + 0.06, y)) + 0.006 * (2 - k);
          o.set(Math.cos(a) * rr * s, y * s, 0.005 * s - Math.sin(a) * rr * 0.78 * s);
        }), M('acero'), (q) => { const t = suave(1.44, 1.54, q.y / s); return [['pecho', 1 - t], ['cuello', t]]; });
      }
    }
    return hc.y + cima * s;
  }
}

function r0y(cad: Segmento[]): number { return cad[0]!.a.y; }
