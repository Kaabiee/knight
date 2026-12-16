import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARMAS, type Arma } from '../combat/datos.ts';

/**
 * Generador de armas (F6): hojas con los perfiles de la tipología de Oakeshott, guardas,
 * empuñaduras, pomos, astas y cabezas, todo por código y a escala real. Lo usan el juego y el
 * Taller. El origen es la mano delantera; la hoja (o la cabeza) va hacia +Y y la empuñadura (o el
 * asta) hacia -Y. Calcula también la masa y el punto de equilibrio con densidades reales.
 */

export type TipoHoja = 'X' | 'XII' | 'XIV' | 'XV' | 'XVIIIa' | 'rondel';
export type TipoGuarda = 'recta' | 'curva' | 'anillo' | 'rondel';
export type TipoPomo = 'disco' | 'rueda' | 'pera' | 'escudete' | 'rondel';
export type MaterialArma = 'acero' | 'laton' | 'madera' | 'cuero';

export interface RecetaArma {
  hoja?: TipoHoja;
  guarda?: TipoGuarda;
  pomo?: TipoPomo;
  /** Variante de cabeza (hoja de hacha en el hacha de armas). */
  variante?: string;
  /** Guarda y pomo de latón en vez de acero. */
  adornosLaton?: boolean;
}

export const HOJAS: Record<TipoHoja, { nombre: string; nota: string }> = {
  X: { nombre: 'Tipo X', nota: 'Ancha y de filos paralelos, acanaladura larga: para cortar (s. X–XII).' },
  XII: { nombre: 'Tipo XII', nota: 'Se estrecha hacia la punta, acanaladura de dos tercios: corte y punta (s. XIII).' },
  XIV: { nombre: 'Tipo XIV', nota: 'Corta, muy ancha en la base y de punta aguda (s. XIII–XIV).' },
  XV: { nombre: 'Tipo XV', nota: 'Triangular, de sección en rombo y rígida: para la estocada (s. XIV–XV).' },
  XVIIIa: { nombre: 'Tipo XVIIIa', nota: 'Espada larga de sección en rombo con acanaladura corta (s. XV).' },
  rondel: { nombre: 'Rondel', nota: 'Hoja estrecha y rígida de sección triangular, para los huecos.' },
};
export const GUARDAS: Record<TipoGuarda, string> = { recta: 'Recta', curva: 'Curvada', anillo: 'Con anillo', rondel: 'Disco (rondel)' };
export const POMOS: Record<TipoPomo, string> = { disco: 'Disco', rueda: 'Rueda', pera: 'Pera', escudete: 'Escudete', rondel: 'Disco (rondel)' };

const DENSIDAD: Record<MaterialArma, number> = { acero: 7850, laton: 8500, madera: 680, cuero: 900 };

export interface ParteArma { nombre: string; geo: THREE.BufferGeometry; material: MaterialArma; masa?: number }
export interface ArmaGenerada {
  partes: ParteArma[];
  /** Masa total en kg (volumen de cada parte por su densidad). */
  masa: number;
  /** Distancia del punto de equilibrio a la mano (m, + hacia la hoja). */
  equilibrio: number;
  largoTotal: number;
}

function volumen(g: THREE.BufferGeometry): { v: number; c: THREE.Vector3 } {
  // Volumen con signo por tetraedros desde el origen (malla cerrada), y su centro de masas.
  const idx = g.index;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  const cen = new THREE.Vector3();
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    const vt = a.dot(b.clone().cross(c)) / 6;
    v += vt;
    cen.addScaledVector(a.clone().add(b).add(c), vt / 4);
  }
  return { v: Math.abs(v), c: Math.abs(v) > 1e-12 ? cen.divideScalar(v) : new THREE.Vector3() };
}

/** Malla cerrada que barre una sección (anillo de puntos x,z) a lo largo de Y. */
function barrido(anillos: { y: number; puntos: [number, number][] }[]): THREE.BufferGeometry {
  const n = anillos[0]!.puntos.length;
  const pos: number[] = [];
  const uvs: number[] = [];
  const ind: number[] = [];
  // UV: u alrededor de la sección, v a lo largo (el acero procedural deriva sus rayas de la UV).
  for (const r of anillos) r.puntos.forEach(([x, z], k) => { pos.push(x, r.y, z); uvs.push(k / n, r.y * 4); });
  for (let i = 0; i < anillos.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + ((k + 1) % n), c = (i + 1) * n + k, d = (i + 1) * n + ((k + 1) % n);
      ind.push(a, c, b, b, c, d);
    }
  }
  // Tapas: abanico desde el centro de cada extremo.
  const tapa = (i: number, arriba: boolean) => {
    const r = anillos[i]!;
    const cx = r.puntos.reduce((s, p) => s + p[0], 0) / n, cz = r.puntos.reduce((s, p) => s + p[1], 0) / n;
    const c = pos.length / 3;
    pos.push(cx, r.y, cz);
    uvs.push(0.5, r.y * 4);
    for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + ((k + 1) % n);
      if (arriba) ind.push(c, a, b);
      else ind.push(c, b, a);
    }
  };
  tapa(0, false);
  tapa(anillos.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(ind);
  g.computeVertexNormals();
  return g;
}

/** Perfil de Oakeshott: ancho y grueso de la hoja en t (0 en la guarda, 1 en la punta) y la acanaladura. */
function perfil(tipo: TipoHoja, t: number): { ancho: number; grueso: number; acanaladura: number } {
  const punta = (desde: number, forma = 1) => (t < desde ? 1 : Math.max(0, 1 - ((t - desde) / (1 - desde)) ** forma));
  switch (tipo) {
    case 'X': return { ancho: 0.052 * (1 - 0.18 * t) * punta(0.9, 1.6), grueso: 0.0045 * (1 - 0.4 * t), acanaladura: t < 0.85 ? 0.55 : 0 };
    case 'XII': return { ancho: 0.05 * (1 - 0.42 * t) * punta(0.84, 1.2), grueso: 0.005 * (1 - 0.45 * t), acanaladura: t < 0.62 ? 0.5 : 0 };
    case 'XIV': return { ancho: 0.06 * (1 - 0.62 * t) * punta(0.78, 1), grueso: 0.0055 * (1 - 0.5 * t), acanaladura: t < 0.42 ? 0.5 : 0 };
    case 'XV': return { ancho: 0.05 * (1 - 0.95 * t) + 0.0008, grueso: 0.0068 * (1 - 0.7 * t) + 0.0006, acanaladura: 0 };
    case 'XVIIIa': return { ancho: 0.048 * (1 - 0.6 * t) * punta(0.82, 1), grueso: 0.0062 * (1 - 0.55 * t), acanaladura: t < 0.3 ? 0.4 : 0 };
    case 'rondel': return { ancho: 0.02 * (1 - 0.92 * t) + 0.0008, grueso: 0.012 * (1 - 0.85 * t) + 0.001, acanaladura: 0 };
  }
}

function hoja(tipo: TipoHoja, largo: number, base: number): THREE.BufferGeometry {
  const anillos: { y: number; puntos: [number, number][] }[] = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const { ancho, grueso, acanaladura } = perfil(tipo, t);
    const w = Math.max(0.0006, ancho) / 2, g = Math.max(0.0004, grueso) / 2;
    const centro = acanaladura ? g * (1 - acanaladura) : g;
    if (tipo === 'rondel') {
      // Sección triangular (tres caras), como las dagas de rondel.
      anillos.push({ y: base + t * largo, puntos: [[w, -g * 0.5], [0, g], [-w, -g * 0.5], [0, -g * 0.55]] });
      continue;
    }
    anillos.push({
      y: base + t * largo,
      puntos: [[w, 0], [w * 0.3, g], [0, centro], [-w * 0.3, g], [-w, 0], [-w * 0.3, -g], [0, -centro], [w * 0.3, -g]],
    });
  }
  return barrido(anillos);
}

function torno(perfilR: [number, number][], segmentos = 16): THREE.BufferGeometry {
  // LatheGeometry con tapas: se cierra solo si el perfil empieza y acaba en el eje.
  const g = new THREE.LatheGeometry(perfilR.map(([r, y]) => new THREE.Vector2(r, y)), segmentos);
  return g;
}

function caja(ax: number, ay: number, az: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(ax, ay, az);
  g.translate(x, y, z);
  return g;
}

function guarda(tipo: TipoGuarda, ancho: number): THREE.BufferGeometry[] {
  switch (tipo) {
    case 'recta': return [caja(ancho, 0.011, 0.012, 0, 0.045)];
    case 'curva': {
      const pts = [-1, -0.5, 0, 0.5, 1].map((k) => new THREE.Vector3(k * ancho / 2, 0.045 + Math.abs(k) ** 2 * 0.025, 0));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0068, 8, false);
      return [g, caja(0.03, 0.016, 0.02, 0, 0.045)];
    }
    case 'anillo': {
      const anillo = new THREE.TorusGeometry(0.022, 0.0035, 6, 18);
      anillo.translate(0, 0.07, 0);
      anillo.rotateY(Math.PI / 2);
      return [caja(ancho, 0.012, 0.015, 0, 0.045), anillo];
    }
    case 'rondel': {
      const d = new THREE.CylinderGeometry(0.026, 0.026, 0.006, 20);
      d.translate(0, 0.045, 0);
      return [d];
    }
  }
}

function pomo(tipo: TipoPomo, y: number): THREE.BufferGeometry {
  switch (tipo) {
    case 'disco': { const g = new THREE.CylinderGeometry(0.03, 0.03, 0.016, 20); g.rotateX(Math.PI / 2); g.translate(0, y - 0.026, 0); return g; }
    case 'rueda': { const g = new THREE.CylinderGeometry(0.026, 0.026, 0.018, 20); g.rotateX(Math.PI / 2); g.translate(0, y - 0.028, 0); return g; }
    case 'pera': { const g = torno([[0, 0], [0.011, 0.004], [0.02, 0.02], [0.018, 0.04], [0.008, 0.055], [0, 0.056]], 16); g.translate(0, y - 0.058, 0); return g; }
    case 'escudete': { const g = new THREE.SphereGeometry(0.028, 8, 6); g.scale(1, 1.1, 0.45); g.translate(0, y - 0.03, 0); return g; }
    case 'rondel': { const g = new THREE.CylinderGeometry(0.024, 0.024, 0.006, 20); g.translate(0, y - 0.01, 0); return g; }
  }
}

/** Arma de hoja (espadas y daga): hoja, guarda, empuñadura de madera forrada de cuero y pomo. */
function armaDeHoja(a: Arma, r: Required<Pick<RecetaArma, 'hoja' | 'guarda' | 'pomo'>> & RecetaArma): ParteArma[] {
  const adorno: MaterialArma = r.adornosLaton ? 'laton' : 'acero';
  const largoGuarda = a.clase === 'dos_manos' ? 0.25 : a.clase === 'daga' ? 0.06 : 0.2;
  const p: ParteArma[] = [];
  p.push({ nombre: 'hoja', geo: hoja(r.hoja, a.largoHoja, 0.052), material: 'acero' });
  for (const g of guarda(r.guarda, largoGuarda)) p.push({ nombre: 'guarda', geo: g, material: adorno });
  const largoPuno = a.largoMango - (r.pomo === 'pera' ? 0.05 : 0.03);
  const puno = torno([[0, 0.04], [0.0125, 0.04], [0.0145, 0.04 - largoPuno * 0.5], [0.0125, 0.04 - largoPuno], [0, 0.04 - largoPuno]], 12);
  p.push({ nombre: 'empunadura', geo: puno, material: 'cuero' });
  p.push({ nombre: 'pomo', geo: pomo(r.pomo, 0.04 - largoPuno + 0.004), material: adorno });
  return p;
}

/** Asta de madera desde el regatón hasta la cabeza, con su regatón y sus barretas de acero. */
function asta(desde: number, hasta: number, radio: number): ParteArma[] {
  const g = new THREE.CylinderGeometry(radio * 0.95, radio, hasta - desde, 10);
  g.translate(0, (desde + hasta) / 2, 0);
  const regaton = new THREE.ConeGeometry(radio * 1.05, 0.06, 10);
  regaton.rotateX(Math.PI);
  regaton.translate(0, desde - 0.03, 0);
  return [{ nombre: 'asta', geo: g, material: 'madera' }, { nombre: 'regaton', geo: regaton, material: 'acero' }];
}

function langetas(y0: number, y1: number, radio: number): ParteArma {
  const gs = [0, Math.PI].map((ang) => {
    const g = caja(0.012, y1 - y0, 0.003, 0, (y0 + y1) / 2, radio + 0.0015);
    g.rotateY(ang);
    return g;
  });
  return { nombre: 'langetas', geo: mergeGeometries(gs)!, material: 'acero' };
}

function puntaPiramidal(y: number, largo: number, base: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(base, largo, 4);
  g.rotateY(Math.PI / 4);
  g.translate(0, y + largo / 2, 0);
  return g;
}

function pico(y: number, largo: number, lado: number): THREE.BufferGeometry {
  // Pico curvado hacia abajo, de sección cuadrada.
  const pts = [0, 0.33, 0.66, 1].map((k) => new THREE.Vector3(lado * (0.015 + k * largo), y - k * k * 0.035, 0));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.009, 4, false);
  // Se estrecha hacia la punta.
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = Math.min(1, Math.abs(pos.getX(i)) / (largo + 0.015));
    const cy = y - k * k * 0.035;
    pos.setY(i, cy + (pos.getY(i) - cy) * (1 - k * 0.85));
    pos.setZ(i, pos.getZ(i) * (1 - k * 0.85));
  }
  g.computeVertexNormals();
  return g;
}

function hojaHacha(y: number, ancho: number, alto: number, lado: number, grueso = 0.006): THREE.BufferGeometry {
  // Hoja de hacha: un trapecio con el filo curvo, extruido.
  const s = new THREE.Shape();
  s.moveTo(0, -0.03);
  s.lineTo(lado * ancho * 0.4, -0.035);
  s.quadraticCurveTo(lado * ancho * 1.05, -alto * 0.5, lado * ancho, -alto * 0.6);
  s.quadraticCurveTo(lado * ancho * 1.12, 0, lado * ancho, alto * 0.4);
  s.quadraticCurveTo(lado * ancho * 0.6, 0.02, 0, 0.03);
  s.lineTo(0, -0.03);
  const g = new THREE.ExtrudeGeometry(s, { depth: grueso, bevelEnabled: true, bevelThickness: grueso * 0.4, bevelSize: 0.002, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, y, -grueso / 2);
  return g;
}

function armaDeAsta(id: string, a: Arma, r: RecetaArma): ParteArma[] {
  const p: ParteArma[] = [];
  const L = a.largoHoja;
  const cabeza = a.cabeza * L;
  const yCabeza = L - cabeza;
  switch (id) {
    case 'lanza': {
      p.push(...asta(-a.largoMango, yCabeza + 0.04, 0.0165));
      // Moharra en forma de hoja de laurel, con su cubo.
      const anillos: { y: number; puntos: [number, number][] }[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const w = Math.max(0.0008, Math.sin(Math.PI * Math.min(1, t * 1.35) ** 0.8) * 0.024 * (1 - t * 0.2)), g = Math.max(0.0006, 0.006 * (1 - t));
        anillos.push({ y: yCabeza + 0.06 + t * (cabeza - 0.06), puntos: [[w, 0], [0, g], [-w, 0], [0, -g]] });
      }
      p.push({ nombre: 'moharra', geo: barrido(anillos), material: 'acero' });
      const cubo = new THREE.CylinderGeometry(0.012, 0.019, 0.09, 10);
      cubo.translate(0, yCabeza + 0.03, 0);
      p.push({ nombre: 'cubo', geo: cubo, material: 'acero' });
      break;
    }
    case 'alabarda': {
      p.push(...asta(-a.largoMango, L - 0.02, 0.018));
      p.push(langetas(yCabeza - 0.3, yCabeza, 0.018));
      p.push({ nombre: 'hacha', geo: hojaHacha(yCabeza + 0.12, 0.17, 0.26, 1, 0.004), material: 'acero' });
      p.push({ nombre: 'gancho', geo: pico(yCabeza + 0.14, 0.12, -1), material: 'acero' });
      p.push({ nombre: 'punta', geo: puntaPiramidal(L - 0.03, 0.22, 0.014), material: 'acero' });
      break;
    }
    case 'hacha_armas': {
      p.push(...asta(-a.largoMango, L - 0.04, 0.0175));
      p.push(langetas(yCabeza - 0.22, yCabeza + 0.08, 0.0175));
      const y = L - 0.1;
      if (r.variante === 'hacha') p.push({ nombre: 'hacha', geo: hojaHacha(y, 0.13, 0.17, 1), material: 'acero' });
      else {
        // Martillo con la cara dentada.
        const cara = caja(0.06, 0.04, 0.04, 0.04, y);
        p.push({ nombre: 'martillo', geo: cara, material: 'acero' });
        for (const [dy, dz] of [[-0.012, -0.012], [-0.012, 0.012], [0.012, -0.012], [0.012, 0.012]] as const) {
          const d = new THREE.ConeGeometry(0.009, 0.014, 4);
          d.rotateZ(-Math.PI / 2);
          d.translate(0.077, y + dy, dz);
          p.push({ nombre: 'dientes', geo: d, material: 'acero' });
        }
      }
      p.push({ nombre: 'pico', geo: pico(y, 0.13, -1), material: 'acero' });
      p.push({ nombre: 'punta', geo: puntaPiramidal(L - 0.07, 0.16, 0.013), material: 'acero' });
      const rodela = new THREE.CylinderGeometry(0.035, 0.035, 0.004, 16);
      rodela.translate(0, -0.02, 0);
      p.push({ nombre: 'arandela', geo: rodela, material: 'acero' });
      break;
    }
    case 'maza': {
      // Mango de acero con empuñadura de cuero y cabeza de siete pestañas.
      const mango = new THREE.CylinderGeometry(0.007, 0.007, L - cabeza + a.largoMango, 10);
      mango.translate(0, (yCabeza - a.largoMango) / 2, 0);
      p.push({ nombre: 'mango', geo: mango, material: 'acero' });
      const puno = new THREE.CylinderGeometry(0.0145, 0.0145, a.largoMango + 0.06, 10);
      puno.translate(0, -a.largoMango / 2 + 0.02, 0);
      p.push({ nombre: 'empunadura', geo: puno, material: 'cuero' });
      const nucleo = new THREE.CylinderGeometry(0.01, 0.01, cabeza, 10);
      nucleo.translate(0, yCabeza + cabeza / 2, 0);
      p.push({ nombre: 'nucleo', geo: nucleo, material: 'acero' });
      const pest: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 7; k++) {
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(0.024, cabeza * 0.25); s.lineTo(0.027, cabeza * 0.6); s.lineTo(0.01, cabeza); s.lineTo(0, cabeza); s.lineTo(0, 0);
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false });
        g.translate(0.008, yCabeza, -0.0015);
        g.rotateY((k / 7) * Math.PI * 2);
        pest.push(g.index ? g.toNonIndexed() : g);
      }
      p.push({ nombre: 'pestanas', geo: mergeGeometries(pest)!, material: 'acero' });
      const remate = new THREE.SphereGeometry(0.016, 10, 8);
      remate.translate(0, L, 0);
      p.push({ nombre: 'remate', geo: remate, material: 'acero' });
      break;
    }
    case 'martillo': {
      const mango = new THREE.CylinderGeometry(0.012, 0.013, L + a.largoMango - 0.02, 10);
      mango.translate(0, (L - a.largoMango) / 2 - 0.01, 0);
      p.push({ nombre: 'mango', geo: mango, material: 'madera' });
      p.push(langetas(yCabeza - 0.12, L - 0.03, 0.012));
      const puno = new THREE.CylinderGeometry(0.0145, 0.0145, a.largoMango + 0.05, 10);
      puno.translate(0, -a.largoMango / 2 + 0.02, 0);
      p.push({ nombre: 'empunadura', geo: puno, material: 'cuero' });
      const y = L - 0.06;
      const cara = new THREE.CylinderGeometry(0.022, 0.019, 0.07, 12);
      cara.rotateZ(Math.PI / 2);
      cara.translate(0.042, y, 0);
      p.push({ nombre: 'martillo', geo: cara, material: 'acero' });
      p.push({ nombre: 'pico', geo: pico(y, 0.1, -1), material: 'acero' });
      p.push({ nombre: 'punta', geo: puntaPiramidal(L - 0.035, 0.07, 0.01), material: 'acero' });
      break;
    }
  }
  return p;
}

/** Receta por defecto de un arma (la de `armas.json`), con lo que pida el jugador encima. */
export function recetaDe(id: string, extra: RecetaArma = {}): RecetaArma {
  const base = (ARMAS[id]?.receta ?? {}) as Partial<Record<string, string | number>>;
  return { hoja: base.hoja as TipoHoja, guarda: base.guarda as TipoGuarda, pomo: base.pomo as TipoPomo, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)) };
}

export function generarArma(id: string, receta: RecetaArma = {}): ArmaGenerada {
  const a = ARMAS[id];
  if (!a) throw new Error(`Arma desconocida: ${id}`);
  const r = recetaDe(id, receta);
  const partes = a.clase === 'asta' || ['maza', 'martillo'].includes(id)
    ? armaDeAsta(id, a, r)
    : id === 'punos' ? [] : armaDeHoja(a, { ...r, hoja: r.hoja ?? 'XII', guarda: r.guarda ?? 'recta', pomo: r.pomo ?? 'rueda' });
  let masa = 0;
  let momento = 0;
  for (const p of partes) {
    const { v, c } = volumen(p.geo);
    const m = v * DENSIDAD[p.material];
    p.masa = m;
    masa += m;
    momento += m * c.y;
  }
  return { partes, masa, equilibrio: masa > 0 ? momento / masa : 0, largoTotal: a.largoHoja + a.largoMango };
}

/** Funde las partes por material: una malla por material (pocas llamadas de dibujo). */
export function fundirPorMaterial(partes: ParteArma[]): Map<MaterialArma, THREE.BufferGeometry> {
  const por = new Map<MaterialArma, THREE.BufferGeometry[]>();
  for (const p of partes) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    for (const nombre of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nombre)) g.deleteAttribute(nombre);
    if (!g.getAttribute('uv')) {
      // Proyección sencilla desde la posición: nunca UV constantes (darían derivadas nulas en el sombreado).
      const p = g.getAttribute('position');
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i)) * 6; uv[i * 2 + 1] = p.getY(i) * 6; }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    por.set(p.material, [...(por.get(p.material) ?? []), g]);
  }
  const res = new Map<MaterialArma, THREE.BufferGeometry>();
  for (const [m, gs] of por) res.set(m, mergeGeometries(gs)!);
  return res;
}
