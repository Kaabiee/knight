import * as THREE from 'three/webgpu';

/**
 * Cuerpo del caballero generado por código (F3): esqueleto y malla con pieles a partir de unas
 * pocas proporciones. Sustituye por ahora a MakeHuman y Mixamo (ver plan, F3): el cuerpo queda
 * casi siempre cubierto por gambesón y malla, y así no depende de servicios externos.
 *
 * Convención: de pie en el origen, mirando hacia −Z, +X a su derecha. Pose de unión en "A".
 */

export interface Proporciones { altura: number; complexion: number; tipo: 'masculino' | 'femenino' }
export const PROPORCIONES_BASE: Proporciones = { altura: 1.78, complexion: 1, tipo: 'masculino' };

export const NOMBRES_HUESOS = [
  'raiz', 'cadera', 'columna1', 'columna2', 'pecho', 'cuello', 'cabeza',
  'clavicula_d', 'brazo_d', 'antebrazo_d', 'mano_d', 'clavicula_i', 'brazo_i', 'antebrazo_i', 'mano_i',
  'muslo_d', 'pierna_d', 'pie_d', 'punta_d', 'muslo_i', 'pierna_i', 'pie_i', 'punta_i',
] as const;
export type NombreHueso = (typeof NOMBRES_HUESOS)[number];

const PADRE: Record<NombreHueso, NombreHueso | null> = {
  raiz: null, cadera: 'raiz', columna1: 'cadera', columna2: 'columna1', pecho: 'columna2', cuello: 'pecho', cabeza: 'cuello',
  clavicula_d: 'pecho', brazo_d: 'clavicula_d', antebrazo_d: 'brazo_d', mano_d: 'antebrazo_d',
  clavicula_i: 'pecho', brazo_i: 'clavicula_i', antebrazo_i: 'brazo_i', mano_i: 'antebrazo_i',
  muslo_d: 'cadera', pierna_d: 'muslo_d', pie_d: 'pierna_d', punta_d: 'pie_d',
  muslo_i: 'cadera', pierna_i: 'muslo_i', pie_i: 'pierna_i', punta_i: 'pie_i',
};

/** Posiciones de reposo de cada articulación (en el mundo, pose en A). */
export function posicionesReposo(p: Proporciones): Record<NombreHueso, THREE.Vector3> {
  const s = p.altura / 1.78;
  const c = p.complexion;
  const fem = p.tipo === 'femenino';
  const hombro = (fem ? 0.175 : 0.19) * c;
  const cad = (fem ? 0.1 : 0.092) * Math.sqrt(c);
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x * s, y * s, z * s);
  const brazo = new THREE.Vector3(Math.sin(0.62), -Math.cos(0.62), 0); // ~35° desde la vertical
  const r: Partial<Record<NombreHueso, THREE.Vector3>> = {
    raiz: v(0, 0), cadera: v(0, 0.95), columna1: v(0, 1.06), columna2: v(0, 1.2), pecho: v(0, 1.33), cuello: v(0, 1.5), cabeza: v(0, 1.6),
  };
  for (const [l, sg] of [['d', 1], ['i', -1]] as const) {
    const h = v(sg * hombro / s * s, 1.45);
    r[`clavicula_${l}`] = v(sg * 0.03, 1.45);
    r[`brazo_${l}`] = h;
    const codo = h.clone().add(new THREE.Vector3(sg * brazo.x, brazo.y, 0).multiplyScalar(0.29 * s));
    r[`antebrazo_${l}`] = codo;
    r[`mano_${l}`] = codo.clone().add(new THREE.Vector3(sg * brazo.x, brazo.y, 0).multiplyScalar(0.26 * s));
    r[`muslo_${l}`] = v(sg * cad / s * s, 0.92);
    r[`pierna_${l}`] = v(sg * (cad / s) * s * 0.95, 0.5, -0.01);
    r[`pie_${l}`] = v(sg * (cad / s) * s * 0.9, 0.085, 0.02);
    r[`punta_${l}`] = v(sg * (cad / s) * s * 0.9, 0.02, -0.14);
  }
  return r as Record<NombreHueso, THREE.Vector3>;
}

export function crearEsqueleto(p: Proporciones): { huesos: Record<NombreHueso, THREE.Bone>; esqueleto: THREE.Skeleton; reposo: Record<NombreHueso, THREE.Vector3> } {
  const reposo = posicionesReposo(p);
  const huesos = {} as Record<NombreHueso, THREE.Bone>;
  for (const n of NOMBRES_HUESOS) {
    const b = new THREE.Bone();
    b.name = n;
    huesos[n] = b;
  }
  for (const n of NOMBRES_HUESOS) {
    const padre = PADRE[n];
    const b = huesos[n];
    if (padre) {
      b.position.subVectors(reposo[n], reposo[padre]);
      huesos[padre].add(b);
    } else b.position.copy(reposo[n]);
  }
  huesos.raiz.updateMatrixWorld(true);
  return { huesos, esqueleto: new THREE.Skeleton(NOMBRES_HUESOS.map((n) => huesos[n])), reposo };
}

export type Pesos = [NombreHueso, number][];
export interface Anillo { c: THREE.Vector3; eje: THREE.Vector3; rx: number; rz: number; pesos: Pesos; frente?: THREE.Vector3 }

/** Acumula piezas con pieles en una sola geometría con grupos de material. */
export class ConstructorPiel {
  private pos: number[] = [];
  private idx: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private uvs: number[] = [];
  private grupos: { inicio: number; cuenta: number; material: number }[] = [];

  private pesosA(p: Pesos): { i: number[]; w: number[] } {
    const orden = [...p].filter(([, w]) => w > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = orden.reduce((a, [, w]) => a + w, 0) || 1;
    const i = orden.map(([n]) => NOMBRES_HUESOS.indexOf(n));
    const w = orden.map(([, x]) => x / total);
    while (i.length < 4) { i.push(0); w.push(0); }
    return { i, w };
  }

  private empezarGrupo(material: number): number {
    const inicio = this.idx.length;
    this.grupos.push({ inicio, cuenta: 0, material });
    return this.pos.length / 3;
  }
  private cerrarGrupo(): void {
    const g = this.grupos[this.grupos.length - 1]!;
    g.cuenta = this.idx.length - g.inicio;
  }

  /** Tubo deformable por anillos (extremidades, torso, faldones). */
  loft(anillos: Anillo[], seg: number, material: number, op: { tapaInicio?: boolean; tapaFin?: boolean; conservar?: (k: number, a: number) => boolean } = {}): void {
    const base = this.empezarGrupo(material);
    anillos.forEach((r, k) => {
      const eje = r.eje.clone().normalize();
      const frente = (r.frente ?? new THREE.Vector3(0, 0, -1)).clone();
      frente.addScaledVector(eje, -frente.dot(eje));
      if (frente.lengthSq() < 1e-6) frente.set(1, 0, 0).addScaledVector(eje, -eje.x);
      frente.normalize();
      const lado = new THREE.Vector3().crossVectors(eje, frente).normalize();
      const { i, w } = this.pesosA(r.pesos);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const q = r.c.clone().addScaledVector(lado, Math.cos(a) * r.rx).addScaledVector(frente, Math.sin(a) * r.rz);
        this.pos.push(q.x, q.y, q.z);
        this.si.push(...i);
        this.sw.push(...w);
        this.uvs.push(j / seg, k / Math.max(1, anillos.length - 1));
      }
    });
    const fila = seg + 1;
    // Orientación: la normal del primer cuadro debe apuntar hacia fuera del eje; si no, se invierte
    // el orden de todos los triángulos del tubo (si no, se verían por dentro).
    const P = (i: number) => new THREE.Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    const k0 = Math.floor((anillos.length - 1) / 2), j0 = Math.floor(seg / 4);
    const a0 = base + k0 * fila + j0;
    const nTri = new THREE.Vector3().crossVectors(P(a0 + 1).sub(P(a0)), P(a0 + fila).sub(P(a0)));
    const fuera = P(a0).sub(anillos[k0]!.c);
    const invertir = nTri.dot(fuera) < 0;
    for (let k = 0; k < anillos.length - 1; k++) {
      for (let j = 0; j < seg; j++) {
        if (op.conservar && !op.conservar(k, j / seg)) continue;
        const a = base + k * fila + j, b = a + 1, c = a + fila, d = c + 1;
        if (invertir) this.idx.push(a, c, b, b, c, d);
        else this.idx.push(a, b, c, b, d, c);
      }
    }
    // Tapa: su normal debe apuntar hacia fuera del tubo (lejos del anillo vecino).
    const tapa = (k: number) => {
      const r = anillos[k]!;
      const vecino = anillos[k === 0 ? 1 : k - 1]!.c;
      const centro = this.pos.length / 3;
      this.pos.push(r.c.x, r.c.y, r.c.z);
      const { i, w } = this.pesosA(r.pesos);
      this.si.push(...i);
      this.sw.push(...w);
      this.uvs.push(0.5, k ? 1 : 0);
      const a1 = base + k * fila;
      const n = new THREE.Vector3().crossVectors(P(a1).sub(r.c), P(a1 + 1).sub(r.c));
      const alReves = n.dot(r.c.clone().sub(vecino)) < 0;
      for (let j = 0; j < seg; j++) {
        const a = base + k * fila + j;
        if (alReves) this.idx.push(centro, a + 1, a);
        else this.idx.push(centro, a, a + 1);
      }
    };
    if (op.tapaInicio) tapa(0);
    if (op.tapaFin) tapa(anillos.length - 1);
    this.cerrarGrupo();
  }

  /** Geometría rígida (cabeza, manos, pies) atada a un hueso con un peso. */
  rigida(g: THREE.BufferGeometry, material: number, pesos: Pesos): void {
    const base = this.empezarGrupo(material);
    const ng = g.index ? g : g;
    const p = ng.getAttribute('position');
    const uv = ng.getAttribute('uv');
    const { i, w } = this.pesosA(pesos);
    for (let k = 0; k < p.count; k++) {
      this.pos.push(p.getX(k), p.getY(k), p.getZ(k));
      this.si.push(...i);
      this.sw.push(...w);
      this.uvs.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
    }
    const ix = ng.index ? Array.from(ng.index.array as ArrayLike<number>) : Array.from({ length: p.count }, (_, k) => k);
    for (const k of ix) this.idx.push(base + k);
    this.cerrarGrupo();
  }

  /** Geometría cualquiera con pesos por vértice (placas que abarcan varias articulaciones). */
  pieza(g: THREE.BufferGeometry, material: number, pesos: (p: THREE.Vector3) => Pesos): void {
    const base = this.empezarGrupo(material);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      this.pos.push(v.x, v.y, v.z);
      const { i, w } = this.pesosA(pesos(v));
      this.si.push(...i);
      this.sw.push(...w);
      this.uvs.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
    }
    const ix = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: p.count }, (_, k) => k);
    for (const k of ix) this.idx.push(base + k);
    this.cerrarGrupo();
  }

  /** `juntar`: los grupos del mismo material se funden (una llamada de dibujo por material). */
  terminar(juntar = true): THREE.BufferGeometry {
    if (juntar) this.juntarGrupos();
    return this.geometria();
  }

  private juntarGrupos(): void {
    const porMaterial = new Map<number, number[]>();
    for (const gr of this.grupos) {
      let lista = porMaterial.get(gr.material);
      if (!lista) porMaterial.set(gr.material, (lista = []));
      for (let k = gr.inicio; k < gr.inicio + gr.cuenta; k++) lista.push(this.idx[k]!);
    }
    this.idx = [];
    this.grupos = [];
    for (const [material, lista] of [...porMaterial].sort((a, b) => a[0] - b[0])) {
      this.grupos.push({ inicio: this.idx.length, cuenta: lista.length, material });
      for (const k of lista) this.idx.push(k);
    }
  }

  private geometria(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    for (const gr of this.grupos) g.addGroup(gr.inicio, gr.cuenta, gr.material);
    g.computeVertexNormals();
    const n = this.pos.length / 3;
    g.setAttribute('oclusion', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    g.setAttribute('curvatura', new THREE.BufferAttribute(new Float32Array(n), 1));
    return g;
  }
}

export const lerp = THREE.MathUtils.lerp;
const suave = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** Perfil por tramos: interpola [y, valor] ordenados por y. */
export function perfil(puntos: [number, number][], y: number): number {
  if (y <= puntos[0]![0]) return puntos[0]![1];
  for (let i = 1; i < puntos.length; i++) {
    const [y1, v1] = puntos[i]!, [y0, v0] = puntos[i - 1]!;
    if (y <= y1) return lerp(v0, v1, THREE.MathUtils.smoothstep(y, y0, y1) * 0 + (y - y0) / (y1 - y0));
  }
  return puntos[puntos.length - 1]![1];
}

/** Reparte el peso entre los huesos de la columna según la altura. */
export function pesosColumna(y: number, s: number): Pesos {
  const cortes: [NombreHueso, number][] = [['cadera', 0.95], ['columna1', 1.06], ['columna2', 1.2], ['pecho', 1.36]];
  const yy = y / s;
  if (yy <= cortes[0]![1]) return [['cadera', 1]];
  for (let i = 1; i < cortes.length; i++) {
    const [n1, y1] = cortes[i]!, [n0, y0] = cortes[i - 1]!;
    if (yy <= y1) {
      const t = (yy - y0) / (y1 - y0);
      return [[n0, 1 - t], [n1, t]];
    }
  }
  return [['pecho', 1]];
}

function perfilesTorso(fem: boolean): { ancho: [number, number][]; fondo: [number, number][] } {
  return {
    ancho: [[0.84, 0.165], [0.95, fem ? 0.185 : 0.17], [1.06, fem ? 0.135 : 0.15], [1.2, 0.158], [1.33, fem ? 0.16 : 0.175], [1.44, fem ? 0.17 : 0.19], [1.5, 0.068]],
    fondo: [[0.84, 0.105], [0.95, 0.118], [1.06, 0.105], [1.2, 0.115], [1.33, fem ? 0.13 : 0.122], [1.44, 0.095], [1.5, 0.058]],
  };
}

/** Semiejes del torso desnudo a la altura `y` (normalizada a 1.78 m), en metros reales. */
export function radioTorso(y: number, p: Proporciones): { rx: number; rz: number } {
  const s = p.altura / 1.78;
  const { ancho, fondo } = perfilesTorso(p.tipo === 'femenino');
  return { rx: perfil(ancho, y) * p.complexion * s, rz: perfil(fondo, y) * Math.sqrt(p.complexion) * s };
}

export interface Capa { grosor: number; largoFaldon?: number; mangas?: 'ninguna' | 'codo' | 'muneca'; piernas?: boolean | 'muslos' | 'espinillas'; torso?: boolean; abrirFaldon?: number }

/**
 * Prenda o cuerpo: torso, faldón opcional (abarca los dos muslos), mangas y perneras, todo como
 * tubos con pieles. `grosor` separa la capa del cuerpo (gambesón < loriga < sobrevesta).
 */
export function construirCapa(cp: ConstructorPiel, reposo: Record<NombreHueso, THREE.Vector3>, p: Proporciones, capa: Capa, mat: { torso: number; brazos: number; piernas: number; faldon?: number }): void {
  const s = p.altura / 1.78;
  const c = p.complexion;
  const fem = p.tipo === 'femenino';
  const g = capa.grosor;
  const SEG = 24;
  // Torso
  if (capa.torso !== false) {
    const { ancho, fondo } = perfilesTorso(fem);
    const anillos: Anillo[] = [];
    const y0 = capa.largoFaldon ? 0.88 : 0.84;
    for (let k = 0; k <= 16; k++) {
      const y = lerp(y0, 1.5, k / 16);
      anillos.push({ c: new THREE.Vector3(0, y * s, 0.005 * s), eje: new THREE.Vector3(0, 1, 0), rx: (perfil(ancho, y) * c + g) * s, rz: (perfil(fondo, y) * Math.sqrt(c) + g) * s, pesos: pesosColumna(y * s, s), frente: new THREE.Vector3(0, 0, -1) });
    }
    if (capa.largoFaldon) {
      // Faldón: de la cintura hacia abajo, abierto delante y detrás para poder andar.
      const faldon: Anillo[] = [];
      const yFin = capa.largoFaldon;
      for (let k = 0; k <= 10; k++) {
        const y = lerp(0.9, yFin, k / 10);
        // El vuelo depende de la altura (no del largo de la prenda): así las capas nunca se cruzan.
        const t = Math.min(1, (0.9 - y) / 0.4);
        faldon.push({ c: new THREE.Vector3(0, y * s, 0.005 * s), eje: new THREE.Vector3(0, -1, 0), rx: (0.17 * c + g + t * 0.07) * s, rz: (0.12 * c + g + t * 0.06) * s, pesos: [['cadera', 1 - t * 0.6], ['muslo_d', t * 0.3], ['muslo_i', t * 0.3]], frente: new THREE.Vector3(0, 0, -1) });
      }
      // Pesos por lado: a la derecha sigue al muslo derecho, a la izquierda al izquierdo.
      const ab = capa.abrirFaldon ?? 0.035;
      cp.loft(faldon, SEG, mat.faldon ?? mat.torso, { conservar: (k, a) => k < 3 || (Math.abs(a - 0.75) > ab && Math.abs(a - 0.25) > ab) });
    }
    cp.loft(anillos, SEG, mat.torso);
  }
  // Mangas
  if (capa.mangas !== 'ninguna') {
    for (const l of ['d', 'i'] as const) {
      const h = reposo[`brazo_${l}`], co = reposo[`antebrazo_${l}`], m = reposo[`mano_${l}`];
      const sup: Anillo[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        sup.push({ c: h.clone().lerp(co, lerp(-0.12, 1.04, t)), eje: co.clone().sub(h), rx: (lerp(0.062, 0.048, t) * Math.sqrt(c) + g) * s, rz: (lerp(0.058, 0.046, t) * Math.sqrt(c) + g) * s, pesos: t < 0.15 ? [[`clavicula_${l}`, 0.3], [`brazo_${l}`, 0.7]] : t > 0.85 ? [[`brazo_${l}`, 0.5], [`antebrazo_${l}`, 0.5]] : [[`brazo_${l}`, 1]] });
      }
      cp.loft(sup, 16, mat.brazos);
      if (capa.mangas !== 'codo') {
        const inf: Anillo[] = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          inf.push({ c: co.clone().lerp(m, lerp(-0.06, 0.95, t)), eje: m.clone().sub(co), rx: (lerp(0.048, 0.036, t) * Math.sqrt(c) + g) * s, rz: (lerp(0.044, 0.03, t) * Math.sqrt(c) + g) * s, pesos: t < 0.12 ? [[`brazo_${l}`, 0.4], [`antebrazo_${l}`, 0.6]] : t > 0.9 ? [[`antebrazo_${l}`, 0.6], [`mano_${l}`, 0.4]] : [[`antebrazo_${l}`, 1]] });
        }
        cp.loft(inf, 14, mat.brazos);
      }
    }
  }
  // Perneras
  if (capa.piernas) {
    for (const l of ['d', 'i'] as const) {
      const ca = reposo[`muslo_${l}`], ro = reposo[`pierna_${l}`], pi = reposo[`pie_${l}`];
      const muslo: Anillo[] = [];
      for (let k = 0; k <= 7; k++) {
        const t = k / 7;
        muslo.push({ c: ca.clone().lerp(ro, lerp(-0.08, 1.03, t)), eje: ro.clone().sub(ca), rx: (lerp(0.088, 0.058, t) * c + g) * s, rz: (lerp(0.088, 0.06, t) * c + g) * s, pesos: t < 0.12 ? [['cadera', 0.4], [`muslo_${l}`, 0.6]] : t > 0.88 ? [[`muslo_${l}`, 0.5], [`pierna_${l}`, 0.5]] : [[`muslo_${l}`, 1]] });
      }
      if (capa.piernas !== 'espinillas') cp.loft(muslo, 16, mat.piernas);
      if (capa.piernas === 'muslos') continue;
      const pierna: Anillo[] = [];
      for (let k = 0; k <= 7; k++) {
        const t = k / 7;
        const pant = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.012; // pantorrilla
        pierna.push({ c: ro.clone().lerp(pi, lerp(-0.05, 1.0, t)), eje: pi.clone().sub(ro), rx: (lerp(0.056, 0.038, t) * Math.sqrt(c) + g) * s, rz: (lerp(0.058, 0.04, t) * Math.sqrt(c) + pant + g) * s, pesos: t < 0.1 ? [[`muslo_${l}`, 0.4], [`pierna_${l}`, 0.6]] : t > 0.92 ? [[`pierna_${l}`, 0.6], [`pie_${l}`, 0.4]] : [[`pierna_${l}`, 1]] });
      }
      cp.loft(pierna, 14, mat.piernas);
    }
  }
}

/** Cabeza, cuello, manos (guantes) y pies (zapatos). */
export function construirExtremos(cp: ConstructorPiel, reposo: Record<NombreHueso, THREE.Vector3>, p: Proporciones, mat: { piel: number; guantes: number; zapatos: number }, conCabeza = true): void {
  const s = p.altura / 1.78;
  if (conCabeza) {
  const cabeza = new THREE.SphereGeometry(1, 24, 18);
  cabeza.scale(0.078 * s, 0.1 * s, 0.09 * s);
  cabeza.translate(0, reposo.cabeza.y + 0.06 * s, 0.006 * s);
  cp.rigida(cabeza, mat.piel, [['cabeza', 1]]);
  }
  const cuello: Anillo[] = [0, 1, 2, 3].map((k) => ({ c: new THREE.Vector3(0, lerp(1.46, 1.64, k / 3) * s, 0), eje: new THREE.Vector3(0, 1, 0), rx: 0.054 * s, rz: 0.056 * s, pesos: k === 0 ? [['pecho', 0.5], ['cuello', 0.5]] : k === 3 ? [['cuello', 0.4], ['cabeza', 0.6]] : [['cuello', 1]] }));
  cp.loft(cuello, 14, mat.piel);
  for (const l of ['d', 'i'] as const) {
    const m = reposo[`mano_${l}`], co = reposo[`antebrazo_${l}`];
    const dir = m.clone().sub(co).normalize();
    const mano = new THREE.SphereGeometry(1, 12, 10);
    mano.scale(0.042 * s, 0.075 * s, 0.05 * s);
    mano.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    mano.translate(m.x + dir.x * 0.07 * s, m.y + dir.y * 0.07 * s, m.z + dir.z * 0.07 * s);
    cp.rigida(mano, mat.guantes, [[`mano_${l}`, 1]]);
    const pie = new THREE.SphereGeometry(1, 14, 10);
    pie.scale(0.05 * s, 0.045 * s, 0.13 * s);
    const pp = reposo[`pie_${l}`];
    pie.translate(pp.x, 0.045 * s, pp.z - 0.06 * s);
    cp.rigida(pie, mat.zapatos, [[`pie_${l}`, 0.85], [`punta_${l}`, 0.15]]);
  }
}

/** Almófar (capucha de malla): de la coronilla a una esclavina sobre los hombros, con la cara abierta. */
export function construirAlmofar(cp: ConstructorPiel, reposo: Record<NombreHueso, THREE.Vector3>, p: Proporciones, material: number, camal = false, extra = 0): void {
  const s = p.altura / 1.78;
  const yc = reposo.cabeza.y / s + 0.06;
  const anillos: Anillo[] = [];
  const perfilR: [number, number][] = [[yc + 0.118, 0.02], [yc + 0.095, 0.075], [yc + 0.03, 0.1], [yc - 0.06, 0.096], [1.52, 0.07], [1.47, 0.12], [1.4, 0.215]];
  // El camal cuelga del borde del bacinete (a la altura de las orejas): sin capucha.
  const yIni = camal ? yc - 0.02 : yc + 0.125;
  for (let k = 0; k <= 18; k++) {
    const y = lerp(yIni, 1.41, k / 18);
    const r = perfil(perfilR.slice().reverse(), y);
    const peso: Pesos = y > yc - 0.06 ? [['cabeza', 1]] : y > 1.5 ? [['cabeza', 0.4], ['cuello', 0.6]] : [['cuello', suave(1.44, 1.52, y)], ['pecho', 1 - suave(1.44, 1.52, y)]];
    // La esclavina se aplana delante y detrás para apoyarse en los hombros.
    const plano = THREE.MathUtils.smoothstep(1.52 - y, 0, 0.1);
    const rr = camal ? Math.max(r, 0.098) : r;
    anillos.push({ c: new THREE.Vector3(0, y * s, 0.008 * s), eje: new THREE.Vector3(0, -1, 0), rx: (rr + 0.004 + extra * plano) * s, rz: (rr * (1.04 - 0.42 * plano) + 0.004 + extra * plano) * s, pesos: peso, frente: new THREE.Vector3(0, 0, -1) });
  }
  // Abertura de la cara: delante, entre las cejas y la barbilla.
  cp.loft(anillos, 28, material, { conservar: (k, a) => camal || !(k >= 4 && k <= 8 && Math.abs(a - 0.25) < 0.11) });
}
