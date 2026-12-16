import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { positionLocal, vec3, float, sin, time, attribute, uniform, mix, texture, uv, smoothstep } from 'three/tsl';
import { Rng } from '../core/rng.ts';
import { crearMuro } from './rincon.ts';
import {
  crearMaterialFuego, crearMaterialHierro, crearMaterialLadrillo, crearMaterialLona, crearMaterialMadera, crearMaterialRuedo, crearMaterialTravertino,
} from './materiales-arena.ts';
import { asegurarAtributosHorneado, crearMaterialTela } from '../render/materiales.ts';
import { CASAS, type Blason } from '../heraldica/heraldica.ts';
import { texturaBlason } from '../heraldica/textura-heraldica.ts';
import { Publico } from './publico.ts';
import { ARENA, GRADAS, SECTORES, angulosEquidistantes, difAng, enSector, normalElipse, puntoElipse } from './elipse.ts';
export { ARENA, GRADAS, SECTORES, angulosEquidistantes, enSector, normalElipse, puntoElipse } from './elipse.ts';

/**
 * La Gran Liza de Varcastro (F4, sección 6): un anfiteatro romano en ruinas que el reino reconstruyó
 * para sus torneos. Todo sale de código, como el resto del arte: gradas romanas de travertino,
 * galerías medievales de madera con toldos, palco real, dos portones con rastrillo, un sector
 * derrumbado reparado con andamios, braseros, estandartes y público.
 *
 * Las gradas se construyen "barriendo" un perfil (distancia al ruedo, altura) a lo largo de la elipse.
 * Cada tramo del perfil lleva su oclusión en los extremos: es el horneado barato de la luz indirecta
 * (los rincones entre peldaños y el interior de los túneles quedan oscuros).
 */

const { A, B } = ARENA;
const DOS_PI = Math.PI * 2;
const enPorton = (th: number, m = 0) => enSector(th, 'portonEste', m) || enSector(th, 'portonOeste', m);

// ---------------------------------------------------------------------------------------------
// Barrido de perfiles

const M = { travertino: 0, ladrillo: 1, madera: 2, lona: 3, hierro: 4 } as const;
type Mat = (typeof M)[keyof typeof M];

interface Tramo {
  a: [number, number];
  b: [number, number];
  ao?: [number, number];
  mat?: Mat;
  saltar?: (th: number) => boolean;
  /** Atributo `libre` (0–1) en a y b: lo que el viento puede mover (lonas). */
  libre?: [number, number];
}

class Acumulador {
  private datos = new Map<Mat, { pos: number[]; nor: number[]; uv: number[]; ao: number[]; libre: number[]; idx: number[] }>();
  private de(m: Mat) {
    let d = this.datos.get(m);
    if (!d) this.datos.set(m, (d = { pos: [], nor: [], uv: [], ao: [], libre: [], idx: [] }));
    return d;
  }

  barrer(tramos: Tramo[], n: number, th0 = 0, th1 = DOS_PI): void {
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), rad = new THREE.Vector3(), nor = new THREE.Vector3();
    for (const t of tramos) {
      const d = this.de(t.mat ?? M.travertino);
      const base = d.pos.length / 3;
      const dd = t.b[0] - t.a[0], dh = t.b[1] - t.a[1];
      const L = Math.hypot(dd, dh) || 1;
      const nd = -dh / L, nh = dd / L; // normal "izquierda" en el plano del perfil: hacia el ruedo o hacia arriba
      const dm = (t.a[0] + t.b[0]) / 2;
      for (let i = 0; i <= n; i++) {
        const th = th0 + ((th1 - th0) * i) / n;
        puntoElipse(th, t.a[0], t.a[1], pa);
        puntoElipse(th, t.b[0], t.b[1], pb);
        normalElipse(th, dm, rad);
        nor.copy(rad).multiplyScalar(nd).add(new THREE.Vector3(0, nh, 0)).normalize();
        const u = th * (A + B + 2 * dm) * 0.5;
        for (const [p, v, ao, li] of [[pa, 0, t.ao?.[0] ?? 1, t.libre?.[0] ?? 0], [pb, L, t.ao?.[1] ?? 1, t.libre?.[1] ?? 0]] as const) {
          d.pos.push(p.x, p.y, p.z);
          d.nor.push(nor.x, nor.y, nor.z);
          d.uv.push(u, v);
          d.ao.push(ao);
          d.libre.push(li);
        }
      }
      // Orden de los triángulos según la normal deseada (si no, se verían por detrás).
      const P = (k: number) => new THREE.Vector3(d.pos[k * 3], d.pos[k * 3 + 1], d.pos[k * 3 + 2]);
      const q = Math.floor(n / 2);
      const v00 = P(base + q * 2), v10 = P(base + q * 2 + 2), v01 = P(base + q * 2 + 1);
      const geo = new THREE.Vector3().crossVectors(v10.sub(v00), v01.sub(v00));
      const N0 = new THREE.Vector3(d.nor[(base + q * 2) * 3], d.nor[(base + q * 2) * 3 + 1], d.nor[(base + q * 2) * 3 + 2]);
      const invertir = geo.dot(N0) < 0;
      for (let i = 0; i < n; i++) {
        const th = th0 + ((th1 - th0) * (i + 0.5)) / n;
        if (t.saltar?.(th)) continue;
        const a = base + i * 2, b = a + 1, c = a + 2, e = a + 3;
        if (invertir) d.idx.push(a, b, c, c, b, e);
        else d.idx.push(a, c, b, c, e, b);
      }
    }
  }

  /** Añade una geometría suelta (con su oclusión) a un material. */
  anadir(g: THREE.BufferGeometry, m: Mat, ao = 1): void {
    const gi = g.index ? g.toNonIndexed() : g;
    if (!gi.getAttribute('normal')) gi.computeVertexNormals();
    const d = this.de(m);
    const base = d.pos.length / 3;
    const p = gi.getAttribute('position'), n = gi.getAttribute('normal'), u = gi.getAttribute('uv');
    const o = gi.getAttribute('oclusion');
    for (let i = 0; i < p.count; i++) {
      d.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      d.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      d.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      d.ao.push(o ? o.getX(i) : ao);
      d.libre.push(0);
      d.idx.push(base + i);
    }
  }

  mallas(mats: Record<Mat, THREE.Material>): THREE.Mesh[] {
    const res: THREE.Mesh[] = [];
    for (const [m, d] of this.datos) {
      if (!d.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      g.setAttribute('oclusion', new THREE.Float32BufferAttribute(d.ao, 1));
      g.setAttribute('libre', new THREE.Float32BufferAttribute(d.libre, 1));
      g.setAttribute('curvatura', new THREE.Float32BufferAttribute(new Float32Array(d.ao.length), 1));
      g.setIndex(d.idx);
      g.computeBoundingSphere();
      const malla = new THREE.Mesh(g, mats[m]);
      malla.castShadow = true;
      malla.receiveShadow = true;
      res.push(malla);
    }
    return res;
  }
}

/** Caja con oclusión más oscura abajo (para piezas sueltas: losas, columnas, tronos). */
function caja(w: number, h: number, d: number, x: number, y: number, z: number, aoAbajo = 0.6): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y + h / 2, z);
  const p = g.getAttribute('position');
  const ao = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) ao[i] = THREE.MathUtils.lerp(aoAbajo, 1, (p.getY(i) - y) / h);
  g.setAttribute('oclusion', new THREE.BufferAttribute(ao, 1));
  return g;
}

/** Coloca una geometría en el marco local de la elipse: x tangente, z hacia fuera, y arriba. */
function enMarco(g: THREE.BufferGeometry, th: number, d: number, h = 0): THREE.BufferGeometry {
  const n = normalElipse(th, d);
  const ang = Math.atan2(n.x, n.z);
  g.rotateY(ang);
  const p = puntoElipse(th, d, h);
  g.translate(p.x, p.y, p.z);
  return g;
}

// ---------------------------------------------------------------------------------------------

export interface PiezaFuego { pos: THREE.Vector3; sprite: THREE.Sprite; escala: number }

export interface OpcionesArena { semilla?: number; publico?: boolean; densidadPublico?: number }

export class Arena {
  readonly grupo = new THREE.Group();
  readonly fuegos: PiezaFuego[] = [];
  readonly luces: THREE.PointLight[] = [];
  readonly rastrillos: THREE.Object3D[] = [];
  readonly banderas: THREE.Mesh[] = [];
  publico: Publico | null = null;
  readonly viento = uniform(1);
  readonly suelo: THREE.Mesh;
  private horizonte!: THREE.Mesh;
  private matHorizonte = new THREE.MeshBasicNodeMaterial({ color: 0x40382f, fog: false });
  private estandartesListos: Promise<void>;
  private rng: Rng;

  constructor(op: OpcionesArena = {}) {
    this.rng = new Rng(op.semilla ?? 7);
    const mats: Record<Mat, THREE.Material> = {
      [M.travertino]: crearMaterialTravertino(),
      [M.ladrillo]: crearMaterialLadrillo(),
      [M.madera]: crearMaterialMadera(),
      [M.lona]: crearMaterialLona([new THREE.Color(0.62, 0.5, 0.3), new THREE.Color(0.42, 0.08, 0.05)], this.viento),
      [M.hierro]: crearMaterialHierro(),
    };
    const acc = new Acumulador();
    this.construirGradas(acc);
    this.construirGaleria(acc);
    this.construirDerrumbe(acc);
    this.construirPalco(acc);
    for (const m of acc.mallas(mats)) this.grupo.add(m);
    this.construirPortones(mats[M.hierro]);
    this.construirBraseros(mats[M.hierro]);
    this.suelo = this.construirSuelo();
    this.construirHorizonte();
    this.estandartesListos = this.construirHeraldica();
    if (op.publico !== false) {
      this.publico = new Publico({ semilla: op.semilla ?? 7, densidad: op.densidadPublico ?? 0.86 });
      this.grupo.add(this.publico.grupo);
    }
  }

  /** Espera a que las texturas de heráldica estén pintadas. */
  listo(): Promise<void> {
    return this.estandartesListos;
  }

  private construirGradas(acc: Acumulador): void {
    const g = GRADAS;
    const pal = (th: number) => enSector(th, 'palco');
    const tramos: Tramo[] = [
      // Muro del podio, con su albardilla.
      { a: [0, 0], b: [0, ARENA.podio], ao: [0.5, 0.95], saltar: (th) => enPorton(th) },
      { a: [0, ARENA.podio], b: [-0.15, ARENA.podio], ao: [0.8, 0.85], saltar: (th) => enPorton(th) },
      { a: [-0.15, ARENA.podio], b: [-0.15, 3.72], saltar: (th) => enPorton(th) },
      { a: [-0.15, 3.72], b: [g.d0, 3.72], ao: [1, 0.55], saltar: (th) => enPorton(th) || pal(th) },
      // Balteo: el pretil que separa el podio de las gradas.
      { a: [g.d0, 3.72], b: [g.d0, g.h0], ao: [0.55, 0.95], saltar: pal, mat: M.ladrillo },
    ];
    let d = g.d0, h = g.h0;
    for (let k = 0; k < g.filas; k++) {
      const altaDerrumbe = k >= 4;
      const saltar = (th: number) => (pal(th) && d < 4.7) || (altaDerrumbe && enSector(th, 'derrumbe'));
      tramos.push({ a: [d, h], b: [d + g.huella, h], ao: [0.97, 0.6], saltar });
      tramos.push({ a: [d + g.huella, h], b: [d + g.huella, h + g.contrahuella], ao: [0.6, 0.95], saltar, mat: k % 3 === 2 ? M.ladrillo : M.travertino });
      d += g.huella;
      h += g.contrahuella;
    }
    // Plataforma superior (sobre ella va la galería de madera) y fachada exterior de ladrillo.
    const der = (th: number) => enSector(th, 'derrumbe');
    tramos.push({ a: [d, h], b: [g.fondo, h], ao: [0.6, 0.9], saltar: der });
    tramos.push({ a: [g.fondo, h], b: [g.fondo, 4.6], mat: M.ladrillo, saltar: der });
    tramos.push({ a: [g.fondo, 4.6], b: [g.fondo, 0], mat: M.ladrillo, ao: [1, 0.7] });
    acc.barrer(tramos, 384);
  }

  private construirGaleria(acc: Acumulador): void {
    const m = GRADAS.madera;
    const fuera = (th: number) => enSector(th, 'derrumbe', 0.03);
    const tramos: Tramo[] = [];
    let d = m.d0, h = m.h0;
    for (let j = 0; j < m.filas; j++) {
      tramos.push({ a: [d, h], b: [d, h + m.contrahuella], ao: [0.5, 0.9], mat: M.madera, saltar: fuera });
      tramos.push({ a: [d, h + m.contrahuella], b: [d + m.huella, h + m.contrahuella], ao: [0.95, 0.55], mat: M.madera, saltar: fuera });
      d += m.huella;
      h += m.contrahuella;
    }
    const techoF = 15.0, techoB = 16.4, fondo = 16.95;
    tramos.push({ a: [fondo, h], b: [fondo, techoB], ao: [0.5, 0.75], mat: M.madera, saltar: fuera });
    tramos.push({ a: [GRADAS.fondo, techoB], b: [GRADAS.fondo, m.h0], mat: M.madera, saltar: fuera });
    tramos.push({ a: [fondo, techoB], b: [GRADAS.fondo, techoB], mat: M.madera, saltar: fuera });
    // Barandilla delantera.
    tramos.push({ a: [m.d0 - 0.2, 10.55], b: [m.d0 - 0.2, 10.75], mat: M.madera, saltar: fuera });
    tramos.push({ a: [m.d0 - 0.2, 10.75], b: [m.d0 - 0.06, 10.75], mat: M.madera, saltar: fuera });
    // Toldo de lona y su faldón ondeante.
    tramos.push({ a: [m.d0 - 0.35, techoF], b: [GRADAS.fondo + 0.1, techoB], mat: M.lona, libre: [1, 0], saltar: fuera });
    tramos.push({ a: [m.d0 - 0.35, techoF], b: [m.d0 - 0.35, techoF - 0.55], mat: M.lona, libre: [1, 1], saltar: fuera });
    acc.barrer(tramos, 384);

    // Postes delanteros y traseros, y mástiles de los gallardetes.
    const postes: THREE.BufferGeometry[] = [];
    this.posMastiles = [];
    for (const th of angulosEquidistantes(m.d0 - 0.2, 3.6)) {
      if (fuera(th)) continue;
      postes.push(enMarco(caja(0.22, techoF - m.h0, 0.22, 0, 0, 0, 0.5), th, m.d0 - 0.2, m.h0));
    }
    for (const th of angulosEquidistantes(fondo - 0.15, 3.6, 0.5)) {
      if (fuera(th)) continue;
      postes.push(enMarco(caja(0.24, techoB - m.h0 + 0.3, 0.24, 0, 0, 0, 0.5), th, fondo - 0.15, m.h0));
    }
    for (const th of angulosEquidistantes(fondo - 0.15, 10.8, 0.25)) {
      if (fuera(th) || enSector(th, 'palco', 0.05)) continue;
      const g = new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6).toNonIndexed();
      g.translate(0, 1.6, 0);
      postes.push(enMarco(g, th, fondo - 0.15, techoB));
      this.posMastiles.push({ th, p: puntoElipse(th, fondo - 0.15, techoB + 3.0) });
    }
    for (const p of postes) acc.anadir(p, M.madera, 0.85);
  }
  private posMastiles: { th: number; p: THREE.Vector3 }[] = [];

  /** Sector derrumbado: escombros, gradas de madera nuevas sobre andamios y vigas. */
  private construirDerrumbe(acc: Acumulador): void {
    const s = SECTORES.derrumbe;
    const rng = this.rng;
    const g = GRADAS;
    // Talud de escombros entre la fila 4 y la fachada.
    const nTh = 40, nD = 16;
    const pos: number[] = [], ao: number[] = [], idx: number[] = [];
    const dIni = g.d0 + 4 * g.huella, hIni = g.h0 + 4 * g.contrahuella;
    for (let i = 0; i <= nTh; i++) {
      const th = s.th - s.semi + (2 * s.semi * i) / nTh;
      const borde = Math.abs(i / nTh - 0.5) * 2; // 1 en los bordes del sector: los escombros suben
      for (let j = 0; j <= nD; j++) {
        const t = j / nD;
        const d = THREE.MathUtils.lerp(dIni, g.fondo, t);
        const hBase = THREE.MathUtils.lerp(hIni, 2.2, Math.pow(t, 0.8));
        const h = THREE.MathUtils.lerp(hBase, hIni + (g.fondo - dIni) * 0.45 * (1 - t * 0.3), Math.pow(borde, 3)) + (rng.siguiente() - 0.5) * 0.5;
        const p = puntoElipse(th, d, h);
        pos.push(p.x, p.y, p.z);
        ao.push(0.55 + rng.siguiente() * 0.35);
      }
    }
    for (let i = 0; i < nTh; i++) for (let j = 0; j < nD; j++) {
      const a = i * (nD + 1) + j, b = a + 1, c = a + nD + 1, e = c + 1;
      idx.push(a, b, c, c, b, e);
    }
    const talud = new THREE.BufferGeometry();
    talud.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    talud.setAttribute('oclusion', new THREE.Float32BufferAttribute(ao, 1));
    talud.setIndex(idx);
    talud.computeVertexNormals();
    // Que la normal mire hacia arriba.
    const n = talud.getAttribute('normal');
    if (n.getY(0) < 0) { talud.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]!]!)); talud.computeVertexNormals(); }
    acc.anadir(talud, M.travertino);
    // Sillares caídos.
    for (let k = 0; k < 70; k++) {
      const th = s.th + (rng.siguiente() - 0.5) * 2 * s.semi * 0.9;
      const d = rng.rango(dIni + 0.5, g.fondo + 3);
      const w = rng.rango(0.4, 1.1);
      const b = new THREE.BoxGeometry(w, w * rng.rango(0.4, 0.7), w * rng.rango(0.5, 0.9)).toNonIndexed();
      b.rotateX(rng.rango(-0.4, 0.4)); b.rotateY(rng.rango(0, 3)); b.rotateZ(rng.rango(-0.4, 0.4));
      const tt = Math.min(1, Math.max(0, (d - dIni) / (g.fondo - dIni)));
      const h = d > g.fondo ? w * 0.25 : THREE.MathUtils.lerp(hIni, 2.2, Math.pow(tt, 0.8)) + 0.1;
      const p = puntoElipse(th, d, h);
      b.translate(p.x, p.y, p.z);
      acc.anadir(b, M.travertino, 0.8);
    }
    // Gradas de tablas nuevas sobre andamios: continúan las filas de piedra.
    const madera: Tramo[] = [];
    let d = dIni, h = hIni;
    const dentro = (th: number) => !enSector(th, 'derrumbe');
    for (let k = 4; k < g.filas; k++) {
      madera.push({ a: [d, h + 0.04], b: [d + g.huella, h + 0.04], ao: [0.95, 0.7], mat: M.madera, saltar: dentro });
      madera.push({ a: [d + g.huella, h + 0.04], b: [d + g.huella, h + g.contrahuella + 0.04], ao: [0.7, 0.95], mat: M.madera, saltar: dentro });
      d += g.huella;
      h += g.contrahuella;
    }
    acc.barrer(madera, 384);
    // Andamio: pies derechos, travesaños y cruces de San Andrés bajo las tablas.
    const palos: THREE.BufferGeometry[] = [];
    const palo = (a: THREE.Vector3, b: THREE.Vector3, r = 0.06) => {
      const l = a.distanceTo(b);
      const c = new THREE.CylinderGeometry(r, r * 1.1, l, 6).toNonIndexed();
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      palos.push(c);
    };
    const ths = [-0.85, -0.45, 0, 0.45, 0.85].map((f) => s.th + f * s.semi);
    for (const th of ths) {
      let dd = dIni + g.huella, hh = hIni;
      const pies: THREE.Vector3[] = [];
      for (let k = 4; k < g.filas; k += 2) {
        const top = puntoElipse(th, dd, hh + g.contrahuella);
        const tt = Math.min(1, (dd - dIni) / (g.fondo - dIni));
        const suelo = puntoElipse(th, dd, THREE.MathUtils.lerp(hIni, 2.2, Math.pow(tt, 0.8)) - 0.3);
        palo(suelo, top);
        pies.push(top);
        dd += g.huella * 2;
        hh += g.contrahuella * 2;
      }
      for (let k = 1; k < pies.length; k++) palo(pies[k - 1]!, pies[k]!, 0.05);
    }
    for (let i = 1; i < ths.length; i++) {
      for (const [dd, hh] of [[dIni + 2.4, hIni - 0.5], [dIni + 5.6, hIni + 0.6], [dIni + 8.8, hIni + 2.0]] as const) {
        palo(puntoElipse(ths[i - 1]!, dd, hh), puntoElipse(ths[i]!, dd, hh + 1.6), 0.045);
        palo(puntoElipse(ths[i - 1]!, dd, hh + 1.6), puntoElipse(ths[i]!, dd, hh), 0.045);
      }
    }
    // Torre de andamio que apuntala la galería rota.
    for (const f of [-1, 1]) {
      const th = s.th + f * (s.semi + 0.02);
      palo(puntoElipse(th, g.fondo - 0.6, 9.6), puntoElipse(th, g.fondo - 0.6, 16.4), 0.09);
      palo(puntoElipse(th, GRADAS.madera.d0, 9.6), puntoElipse(th, GRADAS.madera.d0, 15.0), 0.09);
    }
    for (const p of palos) acc.anadir(p, M.madera, 0.75);
  }

  /** Palco real: losa, pretil, muros, columnas, dosel de terciopelo y tronos. Marco local: z hacia fuera. */
  private construirPalco(acc: Acumulador): void {
    const th = SECTORES.palco.th;
    const piezas: [THREE.BufferGeometry, Mat][] = [];
    const W = 12;
    piezas.push([caja(W, 0.3, 5.8, 0, 3.47, 1.85, 0.5), M.travertino]); // losa
    piezas.push([caja(W, 0.95, 0.3, 0, 3.77, -0.85, 0.6), M.travertino]); // pretil
    for (const x of [-W / 2, W / 2]) piezas.push([caja(0.5, 5.0, 5.8, x, 3.77, 1.85, 0.5), M.travertino]);
    piezas.push([caja(W + 0.5, 5.5, 0.5, 0, 3.77, 4.75, 0.45), M.ladrillo]); // muro de fondo
    for (const x of [-5.4, -1.9, 1.9, 5.4]) {
      const c = new THREE.CylinderGeometry(0.2, 0.24, 3.5, 14).toNonIndexed();
      c.translate(x, 4.72 + 1.75, -0.7);
      piezas.push([c, M.travertino]);
      piezas.push([caja(0.6, 0.25, 0.6, x, 8.2, -0.7, 0.9), M.travertino]);
    }
    // Tronos: el del rey en el centro, más alto.
    for (const [x, alto] of [[0, 2.2], [-1.6, 1.5], [1.6, 1.5], [-3.2, 1.3], [3.2, 1.3]] as const) {
      piezas.push([caja(0.9, 0.5, 0.8, x, 3.77, 2.6, 0.6), M.madera]);
      piezas.push([caja(0.9, alto, 0.14, x, 3.77, 3.0, 0.6), M.madera]);
    }
    for (const [g, m] of piezas) {
      g.rotateY(0); // el marco local ya coincide: en θ = π/2 la normal es +Z
      g.translate(0, 0, B);
      acc.anadir(g, m);
    }
    void th;
    // Dosel de terciopelo carmesí (aparte: material propio con brillo de terciopelo).
    const tela = crearMaterialTela({ color: new THREE.Color(0.32, 0.02, 0.04), acolchado: 0, escalaTrama: 2600 });
    tela.sheen = 1;
    tela.sheenRoughness = 0.35;
    tela.sheenColor = new THREE.Color(0.9, 0.3, 0.35);
    tela.side = THREE.DoubleSide;
    const dosel = new THREE.PlaneGeometry(W + 0.6, 6.2, 1, 1);
    dosel.rotateX(-Math.PI / 2 - 0.17);
    dosel.translate(0, 8.9, B + 1.9);
    const faldon = new THREE.PlaneGeometry(W + 0.6, 0.7, 24, 1);
    const pf = faldon.getAttribute('position');
    for (let i = 0; i < pf.count; i++) if (pf.getY(i) < 0) pf.setY(i, pf.getY(i) - 0.12 * Math.abs(Math.sin(pf.getX(i) * 2.6)));
    faldon.translate(0, 8.05, B - 1.05);
    const malla = new THREE.Mesh(asegurarAtributosHorneado(mergeGeometries([dosel.toNonIndexed(), faldon.toNonIndexed()])!), tela);
    malla.castShadow = malla.receiveShadow = true;
    this.grupo.add(malla);
  }

  /** Dos portones con arco, túnel y rastrillo, en los extremos del eje mayor. */
  private construirPortones(hierro: THREE.Material): void {
    const piedraTunel = crearMaterialTravertino(new THREE.Color(0.3, 0.26, 0.2));
    for (const [th, semilla] of [[0, 21], [Math.PI, 23]] as const) {
      const g = new THREE.Group();
      const muro = crearMuro({ largo: 7.2, alto: 4.6, grosor: 1.3, anchoArco: 3.4, altoArco: 3.7, semilla });
      muro.position.set(0, 0, 0.45);
      g.add(muro);
      // Túnel: caja vista por dentro, cada vez más oscura.
      const tunel = new THREE.BoxGeometry(3.4, 3.7, 12, 1, 1, 6);
      const p = tunel.getAttribute('position');
      const ao = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) ao[i] = THREE.MathUtils.lerp(0.55, 0.04, (p.getZ(i) + 6) / 12) * (p.getY(i) < -1.8 ? 0.7 : 1);
      tunel.setAttribute('oclusion', new THREE.BufferAttribute(ao, 1));
      tunel.setAttribute('curvatura', new THREE.BufferAttribute(new Float32Array(p.count), 1));
      tunel.translate(0, 1.85, 7.1);
      const mt = new THREE.Mesh(tunel, piedraTunel);
      (mt.material as THREE.Material).side = THREE.BackSide;
      mt.receiveShadow = true;
      g.add(mt);
      // Rastrillo: reja de hierro con puntas, que sube y baja.
      const barras: THREE.BufferGeometry[] = [];
      for (let x = -1.6; x <= 1.61; x += 0.27) {
        const b = new THREE.BoxGeometry(0.07, 3.9, 0.07).toNonIndexed();
        b.translate(x, 1.95 + 0.15, 0);
        barras.push(b);
        const punta = new THREE.ConeGeometry(0.06, 0.22, 4).toNonIndexed();
        punta.rotateX(Math.PI);
        punta.translate(x, 0.05, 0);
        barras.push(punta);
      }
      for (let y = 0.6; y < 4; y += 0.55) {
        const b = new THREE.BoxGeometry(3.4, 0.06, 0.09).toNonIndexed();
        b.translate(0, y, 0);
        barras.push(b);
      }
      const reja = new THREE.Mesh(mergeGeometries(barras.map((b) => { b.deleteAttribute('uv'); return b; }))!, hierro);
      reja.castShadow = true;
      reja.position.set(0, 0, 1.25);
      const rastrillo = new THREE.Group();
      rastrillo.add(reja);
      g.add(rastrillo);
      this.rastrillos.push(rastrillo);
      // Orientación: z local hacia fuera del ruedo.
      const n = normalElipse(th, 0);
      g.rotation.y = Math.atan2(n.x, n.z);
      g.position.copy(puntoElipse(th, -0.25, 0));
      this.grupo.add(g);
      // Antorchas a los lados del portón.
      for (const lado of [-1, 1]) {
        const pos = new THREE.Vector3(lado * 4.1, 3.0, -0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
        this.anadirFuego(pos, 0.5, hierro, 'antorcha');
      }
    }
  }

  private construirBraseros(hierro: THREE.Material): void {
    for (const th of angulosEquidistantes(0.5, 15, 0.5)) {
      if (enPorton(th, 0.1) || enSector(th, 'palco', 0.08)) continue;
      this.anadirFuego(puntoElipse(th, 0.55, 3.72), 1.0, hierro, 'brasero');
    }
    // Antorchas en los postes de la galería (cada tres postes).
    angulosEquidistantes(GRADAS.madera.d0 - 0.05, 10.8, 0.3).forEach((th) => {
      if (enSector(th, 'derrumbe', 0.05)) return;
      this.anadirFuego(puntoElipse(th, GRADAS.madera.d0 - 0.1, 12.6), 0.42, hierro, 'antorcha');
    });
  }

  private geoBrasero: THREE.BufferGeometry | null = null;
  private geoAntorcha: THREE.BufferGeometry | null = null;
  private soportes: { tipo: 'brasero' | 'antorcha'; pos: THREE.Vector3 }[] = [];
  private matHierro: THREE.Material | null = null;

  private anadirFuego(pos: THREE.Vector3, escala: number, hierro: THREE.Material, tipo: 'brasero' | 'antorcha'): void {
    this.matHierro = hierro;
    this.soportes.push({ tipo, pos: pos.clone() });
    const sprite = new THREE.Sprite(crearMaterialFuego(this.fuegos.length * 1.7));
    const alto = tipo === 'brasero' ? 1.05 : 0.38;
    sprite.position.copy(pos).add(new THREE.Vector3(0, tipo === 'brasero' ? alto + 0.25 : alto + 0.12, 0));
    sprite.scale.set(0.7 * escala, 1.1 * escala, 1);
    sprite.center.set(0.5, 0.15);
    sprite.renderOrder = 5;
    this.grupo.add(sprite);
    this.fuegos.push({ pos: sprite.position.clone(), sprite, escala });
  }

  /** Instancia los soportes de los fuegos (una llamada de dibujo por tipo). */
  private instanciarSoportes(): void {
    if (!this.matHierro) return;
    if (!this.geoBrasero) {
      const piezas: THREE.BufferGeometry[] = [];
      const cuenco = new THREE.LatheGeometry([new THREE.Vector2(0.05, 0), new THREE.Vector2(0.3, 0.05), new THREE.Vector2(0.42, 0.25), new THREE.Vector2(0.4, 0.27), new THREE.Vector2(0.28, 0.08)], 14).toNonIndexed();
      cuenco.translate(0, 1.0, 0);
      piezas.push(cuenco);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * DOS_PI;
        const pata = new THREE.CylinderGeometry(0.025, 0.03, 1.12, 5).toNonIndexed();
        pata.rotateZ(0.2);
        pata.rotateY(a);
        pata.translate(Math.cos(a) * 0.12, 0.52, -Math.sin(a) * 0.12);
        piezas.push(pata);
      }
      const brasas = new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12).toNonIndexed();
      brasas.translate(0, 1.2, 0);
      piezas.push(brasas);
      this.geoBrasero = mergeGeometries(piezas.map((p) => { p.deleteAttribute('uv'); return p; }))!;
      const asta = new THREE.CylinderGeometry(0.025, 0.02, 0.55, 6).toNonIndexed();
      asta.translate(0, 0.1, 0);
      const copa = new THREE.CylinderGeometry(0.06, 0.035, 0.14, 8).toNonIndexed();
      copa.translate(0, 0.42, 0);
      this.geoAntorcha = mergeGeometries([asta, copa].map((p) => { p.deleteAttribute('uv'); return p; }))!;
    }
    for (const tipo of ['brasero', 'antorcha'] as const) {
      const lista = this.soportes.filter((s) => s.tipo === tipo);
      const im = new THREE.InstancedMesh(tipo === 'brasero' ? this.geoBrasero : this.geoAntorcha!, this.matHierro, lista.length);
      lista.forEach((s, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.pos.x, s.pos.y, s.pos.z)));
      im.castShadow = true;
      im.receiveShadow = true;
      this.grupo.add(im);
    }
  }

  private construirSuelo(): THREE.Mesh {
    // Ruedo elíptico con un poco de oclusión junto al muro (donde se acumula la sombra del cielo).
    const geo = new THREE.CircleGeometry(1, 128, 0, DOS_PI);
    const p = geo.getAttribute('position');
    const ao = new Float32Array(p.count).fill(1);
    geo.scale(A + 0.05, B + 0.05, 1);
    for (let i = 0; i < p.count; i++) {
      const rr = Math.hypot(p.getX(i) / A, p.getY(i) / B);
      ao[i] = rr > 0.99 ? 0.6 : 1;
    }
    // Más anillos cerca del borde para que la oclusión no se estire hasta el centro.
    const anillo = new THREE.RingGeometry(0.93, 1.0, 128, 2);
    anillo.scale(A + 0.05, B + 0.05, 1);
    const pa = anillo.getAttribute('position');
    const aoA = new Float32Array(pa.count);
    for (let i = 0; i < pa.count; i++) aoA[i] = THREE.MathUtils.lerp(1, 0.55, THREE.MathUtils.smoothstep(Math.hypot(pa.getX(i) / A, pa.getY(i) / B), 0.93, 1.0));
    const disco = new THREE.CircleGeometry(1, 128);
    disco.scale((A + 0.05) * 0.935, (B + 0.05) * 0.935, 1);
    disco.setAttribute('oclusion', new THREE.BufferAttribute(new Float32Array(disco.getAttribute('position').count).fill(1), 1));
    anillo.setAttribute('oclusion', new THREE.BufferAttribute(aoA, 1));
    const g = mergeGeometries([disco.toNonIndexed(), anillo.toNonIndexed()])!;
    g.rotateX(-Math.PI / 2);
    g.setAttribute('curvatura', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
    void ao;
    const m = new THREE.Mesh(g, crearMaterialRuedo());
    m.receiveShadow = true;
    this.grupo.add(m);
    return m;
  }

  /** Silueta lejana de colinas, murallas y torres de Varcastro (por si se ve desde arriba). */
  private construirHorizonte(): void {
    const rng = new Rng(99);
    const N = 360, R = 300;
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * DOS_PI;
      let h = 14 + Math.sin(a * 3) * 6 + Math.sin(a * 7 + 1) * 4 + rng.siguiente() * 1.5;
      // Ciudad al oeste: torres.
      if (Math.abs(difAng(a, Math.PI * 1.1)) < 0.5 && i % 4 === 0) h += rng.rango(6, 20);
      pos.push(Math.cos(a) * R, -5, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.matHorizonte.side = THREE.DoubleSide;
    this.horizonte = new THREE.Mesh(g, this.matHorizonte);
    this.horizonte.frustumCulled = false;
    this.grupo.add(this.horizonte);
  }

  colorHorizonte(c: THREE.Color): void {
    this.matHorizonte.color.copy(c);
  }

  /** Escudos pintados en el muro del podio, estandartes colgados y gallardetes en los mástiles. */
  private async construirHeraldica(): Promise<void> {
    this.instanciarSoportes();
    const casas = Object.values(CASAS);
    // Escudos en el podio.
    const geoEscudo = new THREE.PlaneGeometry(0.9, 1.08);
    const ths = angulosEquidistantes(-0.02, 7, 0.25).filter((th) => !enPorton(th, 0.12) && !enSector(th, 'palco', 0.02));
    const texturas = await Promise.all(casas.map((c) => texturaBlason(c.blason, 'escudo', 0.55, 256)));
    casas.forEach((_, k) => {
      const lista = ths.filter((_, i) => i % 4 === k);
      const mat = new THREE.MeshStandardNodeMaterial({ map: texturas[k]!, alphaTest: 0.5, roughness: 0.8, transparent: false });
      const im = new THREE.InstancedMesh(geoEscudo, mat, lista.length);
      lista.forEach((th, i) => {
        const p = puntoElipse(th, -0.03, 2.3);
        const n = normalElipse(th, 0).negate();
        im.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), new THREE.Vector3(1, 1, 1)));
      });
      im.receiveShadow = true;
      this.grupo.add(im);
    });
    // Estandartes colgados del podio (con vaivén) y en el palco.
    const texEst = await Promise.all(casas.map((c) => texturaBlason(c.blason, 'estandarte', 0.25, 256)));
    const posiciones: { p: THREE.Vector3; n: THREE.Vector3 }[][] = [[], [], [], []];
    angulosEquidistantes(-0.2, 14, 0.75).filter((th) => !enPorton(th, 0.14) && !enSector(th, 'palco', 0.04)).forEach((th, i) => {
      posiciones[i % 4]!.push({ p: puntoElipse(th, -0.2, 3.68), n: normalElipse(th, 0).negate() });
    });
    [-3.65, -1.2, 1.2, 3.65].forEach((x, i) => posiciones[i]!.push({ p: new THREE.Vector3(x, 8.0, B - 1.05), n: new THREE.Vector3(0, 0, -1) }));
    casas.forEach((_, k) => {
      // Todos los estandartes de una casa en una sola geometría (una llamada de dibujo). El vaivén
      // usa atributos propios: `caida` (0 arriba, 1 abajo), `fase` y `eje` (la normal de la tela).
      const partes: THREE.BufferGeometry[] = [];
      posiciones[k]!.forEach((o, i) => {
        const g = new THREE.PlaneGeometry(1.1, 1.65, 6, 10);
        g.translate(0, -0.825, 0);
        const n = g.getAttribute('position').count;
        const caida = new Float32Array(n), fase = new Float32Array(n).fill(i * 1.7 + k), eje = new Float32Array(n * 3);
        for (let j = 0; j < n; j++) { caida[j] = -g.getAttribute('position').getY(j) / 1.65; eje.set([o.n.x, o.n.y, o.n.z], j * 3); }
        g.setAttribute('caida', new THREE.BufferAttribute(caida, 1));
        g.setAttribute('fase', new THREE.BufferAttribute(fase, 1));
        g.applyMatrix4(new THREE.Matrix4().compose(o.p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), o.n), new THREE.Vector3(1, 1, 1)));
        g.setAttribute('eje', new THREE.BufferAttribute(eje, 3));
        partes.push(g);
      });
      const mat = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85, sheen: 0.5, sheenRoughness: 0.6 });
      mat.colorNode = texture(texEst[k]!, uv()).rgb;
      mat.opacityNode = texture(texEst[k]!, uv()).a;
      mat.alphaTest = 0.5;
      const caida = attribute<'float'>('caida', 'float');
      const fase = attribute<'float'>('fase', 'float');
      const eje = attribute<'vec3'>('eje', 'vec3');
      mat.positionNode = positionLocal.add(eje.mul(sin(time.mul(1.3).add(fase).sub(caida.mul(3.3))).mul(0.07).mul(caida).mul(this.viento)));
      const malla = new THREE.Mesh(mergeGeometries(partes)!, mat);
      malla.castShadow = true;
      malla.receiveShadow = true;
      this.grupo.add(malla);
      this.banderas.push(malla);
    });
    // Gallardetes: banderolas de dos puntas con los colores de las casas, al viento (una geometría).
    const partesG: THREE.BufferGeometry[] = [];
    this.posMastiles.forEach((m, i) => {
      const g = new THREE.PlaneGeometry(2.2, 0.5, 12, 1).toNonIndexed();
      g.translate(1.1, -0.25, 0);
      const pg = g.getAttribute('position');
      const n = pg.count;
      const x01 = new Float32Array(n), col = new Float32Array(n * 3);
      const c = new THREE.Color(...casas[i % 4]!.colorTela).multiplyScalar(1.6);
      for (let j = 0; j < n; j++) {
        const x = pg.getX(j) / 2.2;
        x01[j] = x;
        pg.setY(j, -0.25 + (pg.getY(j) + 0.25) * (1 - x * 0.65));
        col.set([c.r, c.g, c.b], j * 3);
      }
      g.setAttribute('x01', new THREE.BufferAttribute(x01, 1));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.rotateY(0.6 + i * 0.05);
      g.translate(m.p.x, m.p.y, m.p.z);
      partesG.push(g);
    });
    const matG = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8, sheen: 0.4, vertexColors: true });
    const x01 = attribute<'float'>('x01', 'float');
    matG.positionNode = positionLocal.add(vec3(sin(time.mul(4.2).sub(x01.mul(6))).mul(0.15), sin(time.mul(5).sub(x01.mul(5.5))).mul(0.1), sin(time.mul(3.7).sub(x01.mul(6.5))).mul(0.22)).mul(x01).mul(this.viento));
    if (partesG.length) this.grupo.add(new THREE.Mesh(mergeGeometries(partesG)!, matG));
    // Colgadura del palco con las armas reales.
    const real: Blason = { campo: 'purpura', particion: 'pleno', campo2: 'oro', pieza: 'bordura', piezaTintura: 'oro', figura: 'corona', figuraTintura: 'oro', disposicion: 'centro' };
    const texReal = await texturaBlason(real, 'estandarte', 0.15, 256);
    const colgadura = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.4), new THREE.MeshPhysicalNodeMaterial({ map: texReal, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color(0.8, 0.6, 0.9) }));
    colgadura.position.set(0, 3.55, B - 1.02);
    colgadura.rotation.y = Math.PI;
    colgadura.receiveShadow = true;
    this.grupo.add(colgadura);
  }

  /** Abre o cierra los rastrillos (0 cerrado · 1 abierto). */
  abrirRastrillos(f: number): void {
    for (const r of this.rastrillos) r.position.y = f * 3.4;
  }

  /** Luces de fuego (para la noche): las 6 más cercanas al centro del palco y los portones. */
  encenderLuces(escena: THREE.Object3D, n = 6): void {
    if (this.luces.length) return;
    const orden = [...this.fuegos].filter((f) => f.escala >= 1).sort((a, b) => Math.abs(a.pos.z) - Math.abs(b.pos.z) || a.pos.x - b.pos.x);
    const elegidos = [...orden.filter((f) => f.pos.z > 0).slice(0, n / 2), ...orden.filter((f) => f.pos.z < 0).slice(0, n / 2)];
    for (const f of elegidos) {
      const l = new THREE.PointLight(0xff8a3a, 0, 22, 2);
      l.position.copy(f.pos).add(new THREE.Vector3(0, 0.3, 0));
      escena.add(l);
      this.luces.push(l);
    }
  }

  private tiempo = 0;
  /** Fuegos visibles o no, y parpadeo de sus luces. */
  actualizar(dt: number, intensidadFuego: number): void {
    this.tiempo += dt;
    const t = this.tiempo;
    for (const f of this.fuegos) f.sprite.visible = intensidadFuego > 0.01;
    this.luces.forEach((l, i) => {
      const parpadeo = 0.75 + 0.15 * Math.sin(t * 13 + i * 2) + 0.1 * Math.sin(t * 29 + i * 5);
      l.intensity = intensidadFuego * 30 * parpadeo;
    });
    this.publico?.actualizar(dt);
  }
}

void float; void mix; void smoothstep;
