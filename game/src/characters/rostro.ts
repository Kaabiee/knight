import * as THREE from 'three/webgpu';
import { Rng } from '../core/rng.ts';
import type { Rostro } from './equipo.ts';

/**
 * Rostros procedurales (F5, sección 7): una esfera que se deforma con rasgos (mandíbula, mentón,
 * nariz, cejas, pómulos, cuencas de los ojos) más orejas, ojos, pelo y barba. 12 caras base
 * (semillas) sobre las que se suman los ajustes del jugador. Todo en el espacio de la cabeza:
 * x derecha, y arriba, z atrás (la cara mira hacia −Z), con radio unidad antes de escalar.
 *
 * La cicatriz y las arrugas van en la UV de la cara (u = cicatriz, v = arrugas): el material de la
 * piel las lee sin necesitar atributos nuevos en la malla con pieles.
 */

interface Rasgos { mandibula: number; menton: number; nariz: number; narizLarga: number; cejas: number; pomulos: number; frente: number; ancho: number; ojos: number }

/** Rasgos de las 12 caras base (deterministas: la misma base siempre da la misma cara). */
export function rasgosBase(base: number): Rasgos {
  const r = new Rng(1009 + base * 7919);
  const v = () => r.rango(-1, 1);
  return { mandibula: v(), menton: v(), nariz: v(), narizLarga: v(), cejas: v(), pomulos: v(), frente: v(), ancho: v() * 0.6, ojos: v() };
}

const gauss = (d2: number, r: number) => Math.exp(-d2 / (r * r));

/** Forma general del cráneo: la mandíbula se estrecha abajo (menos si es ancha) y la nuca se llena. */
function formaCraneo(v: THREE.Vector3, R: Rasgos): void {
  if (v.y < -0.1) {
    const t = (-v.y - 0.1) / 0.9;
    v.x *= 1 - t * (0.32 - R.mandibula * 0.1);
    v.z *= 1 - t * 0.18;
    v.y *= 1 + t * 0.06;
  }
  v.x *= 1 + R.ancho * 0.05;
  if (v.z > 0.2) v.z *= 1.06;
}
function aplicarCraneo(g: THREE.BufferGeometry, R: Rasgos): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { formaCraneo(v.fromBufferAttribute(p, i), R); p.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

export interface GeometriaCabeza { cara: THREE.BufferGeometry; ojos: THREE.BufferGeometry; pelo: THREE.BufferGeometry | null; barba: THREE.BufferGeometry | null; cejas: THREE.BufferGeometry; labios: THREE.BufferGeometry; iris: THREE.BufferGeometry }

/**
 * Geometrías de la cabeza en el espacio del mundo de la pose de reposo (centro `c`, escala `e` =
 * semiejes de la cabeza). `conPelo` es falso si algo lo tapa (almófar, yelmo cerrado).
 */
export function crearCabeza(ro: Rostro, c: THREE.Vector3, e: THREE.Vector3, conPelo: boolean): GeometriaCabeza {
  const b = rasgosBase(ro.base);
  const R: Rasgos = { ...b, mandibula: THREE.MathUtils.clamp(b.mandibula * 0.6 + ro.mandibula, -1.5, 1.5), nariz: b.nariz * 0.6 + ro.nariz, cejas: b.cejas * 0.6 + ro.cejas };
  const cara = new THREE.SphereGeometry(1, 48, 36);
  const pos = cara.getAttribute('position');
  const uv = cara.getAttribute('uv');
  const v = new THREE.Vector3();
  const cicatriz = (x: number, y: number, z: number): number => {
    if (z > -0.2) return 0;
    const seg = (ax: number, ay: number, bx: number, by: number, w: number) => {
      const dx = bx - ax, dy = by - ay;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.max(0, 1 - Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) / w);
    };
    if (ro.cicatriz === 'mejilla') return seg(0.32, 0.05, 0.6, -0.45, 0.05);
    if (ro.cicatriz === 'ceja') return seg(-0.5, 0.45, -0.25, 0.05, 0.045);
    if (ro.cicatriz === 'labio') return seg(0.12, -0.32, 0.18, -0.62, 0.04);
    return 0;
  };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    formaCraneo(v, R);
    let { x, y, z } = v;
    const delante = Math.max(0, -z);
    let d = 0;
    // Nariz: cresta vertical delante, más larga y saliente según el rasgo.
    // Nariz: cresta del entrecejo a la punta, más saliente abajo; cae deprisa bajo la punta.
    const yPunta = -0.3 - R.narizLarga * 0.04;
    const tN = THREE.MathUtils.clamp((0.1 - y) / (0.1 - yPunta), 0, 1.25);
    const perfilN = tN <= 1 ? 0.05 + 0.22 * Math.pow(tN, 1.3) : 0.27 * Math.max(0, 1 - (tN - 1) * 4);
    d += gauss(x * x, 0.055 + tN * 0.035) * perfilN * Math.pow(delante, 3) * (1 + R.nariz * 0.3);
    d += gauss(x * x * 3 + Math.pow(y + 0.3, 2) * 8, 0.3) * delante * 0.05; // aletas
    // Cejas: arco sobre los ojos.
    d += gauss(Math.pow((Math.abs(x) - 0.33) * 1.2, 2) + Math.pow((y - 0.22) * 4, 2), 0.32) * delante * (0.05 + R.cejas * 0.025);
    // Cuencas de los ojos.
    d -= gauss(Math.pow(Math.abs(x) - 0.33, 2) * 4 + Math.pow(y - 0.08, 2) * 9, 0.32) * delante * (0.07 + R.ojos * 0.015);
    // Pómulos.
    d += gauss(Math.pow(Math.abs(x) - 0.55, 2) * 5 + Math.pow(y + 0.12, 2) * 7, 0.35) * Math.max(0, -z + 0.3) * (0.04 + R.pomulos * 0.025);
    // Boca: surco suave; mentón saliente.
    d -= gauss(x * x * 3 + Math.pow((y + 0.48) * 9, 2), 0.35) * delante * 0.025;
    d += gauss(x * x * 4 + Math.pow(y + 0.8, 2) * 6, 0.35) * delante * (0.06 + R.menton * 0.03);
    // Frente.
    d += gauss(x * x * 1.5 + Math.pow(y - 0.55, 2) * 3, 0.5) * delante * R.frente * 0.03;
    const n = new THREE.Vector3(x, y, z).normalize();
    x += n.x * d; y += n.y * d; z += n.z * d;
    pos.setXYZ(i, x, y, z);
    // UV: u = cicatriz (0–1), v = arrugas (frente y ojos, crecen con la edad).
    const arruga = ro.edad * (gauss(x * x + Math.pow(y - 0.5, 2) * 6, 0.6) * delante + gauss(Math.pow(Math.abs(x) - 0.55, 2) * 6 + Math.pow(y - 0.05, 2) * 6, 0.25));
    uv.setXY(i, cicatriz(x, y, z), Math.min(1, arruga));
  }
  // Orejas.
  const orejas: THREE.BufferGeometry[] = [];
  for (const l of [-1, 1]) {
    const o = new THREE.SphereGeometry(1, 10, 8);
    o.scale(0.07, 0.25, 0.16);
    o.rotateY(l * 0.25);
    o.translate(l * 0.97, 0.0, 0.05);
    orejas.push(o);
  }
  const ojos: THREE.BufferGeometry[] = [];
  const iris: THREE.BufferGeometry[] = [];
  for (const l of [-1, 1]) {
    const o = new THREE.SphereGeometry(0.12, 12, 10);
    o.translate(l * 0.32, 0.06, -0.79);
    ojos.push(o);
    const i = new THREE.SphereGeometry(0.06, 10, 8);
    i.scale(1, 1, 0.6);
    i.translate(l * 0.32, 0.06, -0.885);
    iris.push(i);
  }
  const unir = (gs: THREE.BufferGeometry[]) => {
    const pos2: number[] = [], uv2: number[] = [], idx: number[] = [];
    for (const g of gs) {
      const b0 = pos2.length / 3;
      const p = g.getAttribute('position'), u = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) { pos2.push(p.getX(i), p.getY(i), p.getZ(i)); uv2.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
      const ix = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: p.count }, (_, k) => k);
      for (const k of ix) idx.push(b0 + k);
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
    r.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2));
    r.setIndex(idx);
    return r;
  };
  for (const o of orejas) { const u = o.getAttribute('uv'); for (let i = 0; i < u.count; i++) u.setXY(i, 0, 0); }
  const caraTodo = unir([cara, ...orejas]);
  const aMundo = (g: THREE.BufferGeometry) => { g.scale(e.x, e.y, e.z); g.translate(c.x, c.y, c.z); return g; };

  // Pelo: casquete por encima de la línea del pelo, según el peinado.
  let pelo: THREE.BufferGeometry | null = null;
  if (conPelo) pelo = aMundo(aplicarCraneo(casquete(ro.pelo), R));
  let barba: THREE.BufferGeometry | null = null;
  if (ro.barba !== 'ninguna') barba = aMundo(aplicarCraneo(crearBarba(ro.barba, R), R));
  // Cejas (pelo) y labios: tiras finas sobre la superficie ya deformada.
  const sobre = (x: number, y: number, fuera: number) => {
    const dir = new THREE.Vector3(x, y, -Math.sqrt(Math.max(0.05, 1 - x * x - y * y))).normalize();
    // Busca el vértice de la cara más cercano a esa dirección y se apoya en él.
    let mejor = 0, dMax = -2;
    const q = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { q.fromBufferAttribute(pos, i); const d = q.clone().normalize().dot(dir); if (d > dMax) { dMax = d; mejor = i; } }
    q.fromBufferAttribute(pos, mejor);
    return q.addScaledVector(q.clone().normalize(), fuera);
  };
  const tira = (pts: THREE.Vector3[], r: (t: number) => number) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 1, 5, false);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const curva = new THREE.CatmullRomCurve3(pts);
    // TubeGeometry no admite radio variable: se encoge cada anillo hacia su centro.
    const seg = 10, rad = 5;
    for (let i = 0; i <= seg; i++) {
      const c = curva.getPointAt(i / seg);
      for (let j = 0; j <= rad; j++) {
        const k = i * (rad + 1) + j;
        const v = new THREE.Vector3().fromBufferAttribute(p, k).sub(c).multiplyScalar(r(i / seg));
        p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
      }
    }
    void n;
    const u = g.getAttribute('uv');
    for (let i = 0; i < u.count; i++) u.setXY(i, 0, 0);
    return g;
  };
  const alturaCeja = 0.25 + R.cejas * 0.03;
  const cejas = unir([-1, 1].map((l) => tira([sobre(l * 0.15, alturaCeja - 0.02, 0.015), sobre(l * 0.32, alturaCeja + 0.03, 0.02), sobre(l * 0.5, alturaCeja - 0.03, 0.012)], (t) => 0.028 * (1 - Math.abs(t - 0.35) * 0.9))));
  const yBoca = -0.5;
  const labios = unir([
    tira([sobre(-0.2, yBoca + 0.01, 0.0), sobre(0, yBoca - 0.005, 0.012), sobre(0.2, yBoca + 0.01, 0.0)], (t) => 0.024 * Math.sin(Math.PI * Math.min(1, Math.max(0.15, t)))),
    tira([sobre(-0.17, yBoca - 0.035, 0.0), sobre(0, yBoca - 0.06, 0.01), sobre(0.17, yBoca - 0.035, 0.0)], (t) => 0.03 * Math.sin(Math.PI * Math.min(1, Math.max(0.15, t)))),
  ]);
  return { cara: aMundo(caraTodo), ojos: aMundo(unir(ojos)), pelo, barba, cejas: aMundo(cejas), labios: aMundo(labios), iris: aMundo(unir(iris)) };
}

function filtrarEsfera(seg: number, seleccionar: (n: THREE.Vector3) => number | null): THREE.BufferGeometry {
  // Esfera en la que cada vértice se empuja `seleccionar(n)` hacia fuera; los triángulos con algún
  // vértice no seleccionado (null) se descartan.
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.getAttribute('position');
  const ok: boolean[] = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const d = seleccionar(n);
    ok.push(d !== null);
    if (d !== null) p.setXYZ(i, n.x * (1 + d), n.y * (1 + d), n.z * (1 + d));
  }
  const idx = Array.from(g.index!.array as ArrayLike<number>);
  const nuevo: number[] = [];
  for (let t = 0; t < idx.length; t += 3) if (ok[idx[t]!] && ok[idx[t + 1]!] && ok[idx[t + 2]!]) nuevo.push(idx[t]!, idx[t + 1]!, idx[t + 2]!);
  g.setIndex(nuevo);
  const u = g.getAttribute('uv');
  for (let i = 0; i < u.count; i++) u.setXY(i, 0, 0);
  return g;
}

function casquete(estilo: Rostro['pelo']): THREE.BufferGeometry {
  return filtrarEsfera(36, (n) => {
    // Línea del pelo: alta en la frente, baja en la nuca y sobre las orejas.
    const delante = -n.z;
    const linea = delante > 0 ? 0.42 - delante * 0.05 : estilo === 'largo' ? -0.75 : -0.35;
    if (n.y < linea - (Math.abs(n.x) > 0.8 ? 0.15 : 0)) return null;
    if (estilo === 'tonsura' && n.y > 0.86) return null;
    if (estilo === 'rapado') return 0.012;
    const volumen = estilo === 'largo' ? 0.1 + Math.max(0, -n.y) * 0.08 : 0.05;
    return volumen * (0.85 + 0.15 * Math.sin(n.x * 30) * Math.sin(n.y * 25));
  });
}

function crearBarba(estilo: Rostro['barba'], _R: Rasgos): THREE.BufferGeometry {
  return filtrarEsfera(40, (n) => {
    if (n.z > 0.25) return null;
    const delante = Math.max(0, -n.z);
    if (estilo === 'perilla') {
      if (Math.abs(n.x) > 0.24 || n.y > -0.6) return null;
      return 0.02 + Math.max(0, -n.y - 0.68) * 0.12 - Math.pow(n.x / 0.24, 2) * 0.012;
    }
    // Patillas, mejillas bajas y mentón; boca despejada.
    if (n.y > -0.05 + Math.abs(n.x) * 0.05) return null;
    if (delante > 0.6 && Math.abs(n.x) < 0.25 && n.y > -0.55 && n.y < -0.32) return null;
    const largo = estilo === 'larga' ? Math.max(0, -n.y - 0.5) * 0.55 : 0;
    // La barba sigue el estrechamiento de la mandíbula.
    return 0.035 + largo + delante * 0.01;
  });
}
