import * as THREE from 'three/webgpu';

/** Geometría de la elipse de la Gran Liza: la comparten la arena, el público y las cámaras. */
export const ARENA = { A: 28, B: 18, podio: 3.5 } as const;
const { A, B } = ARENA;
const DOS_PI = Math.PI * 2;

/** Punto de la elipse desplazada `d` metros hacia fuera del ruedo, a la altura `h`. */
export function puntoElipse(th: number, d: number, h = 0, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set((A + d) * Math.cos(th), h, (B + d) * Math.sin(th));
}
/** Normal horizontal hacia fuera de la elipse desplazada. */
export function normalElipse(th: number, d: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(Math.cos(th) / (A + d), 0, Math.sin(th) / (B + d)).normalize();
}
export function difAng(a: number, b: number): number {
  let x = (a - b) % DOS_PI;
  if (x > Math.PI) x -= DOS_PI;
  if (x < -Math.PI) x += DOS_PI;
  return x;
}

/** Ángulos repartidos a distancia constante (en metros) a lo largo de la elipse desplazada. */
export function angulosEquidistantes(d: number, paso: number, desfase = 0): number[] {
  const N = 4096;
  const largo: number[] = [0];
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  for (let i = 1; i <= N; i++) {
    puntoElipse(((i - 1) / N) * DOS_PI, d, 0, p0);
    puntoElipse((i / N) * DOS_PI, d, 0, p1);
    largo.push(largo[i - 1]! + p0.distanceTo(p1));
  }
  const total = largo[N]!;
  const n = Math.max(1, Math.round(total / paso));
  const res: number[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = ((k + desfase) / n) * total;
    while (j < N && largo[j + 1]! < s) j++;
    const t = (s - largo[j]!) / Math.max(1e-6, largo[j + 1]! - largo[j]!);
    res.push(((j + t) / N) * DOS_PI);
  }
  return res;
}

// Sectores especiales (ángulo central y semiancho en radianes).
export const SECTORES = {
  portonEste: { th: 0, semi: 0.2 },
  portonOeste: { th: Math.PI, semi: 0.2 },
  palco: { th: Math.PI / 2, semi: 0.22 },
  derrumbe: { th: 3.95, semi: 0.2 },
} as const;
export type Sector = keyof typeof SECTORES;
export function enSector(th: number, s: Sector, margen = 0): boolean {
  const x = SECTORES[s];
  return Math.abs(difAng(th, x.th)) < x.semi + margen;
}

/** Dimensiones del perfil (también las usa el público para sentarse). */
export const GRADAS = {
  d0: 1.4, h0: 4.6, huella: 0.8, contrahuella: 0.42, filas: 12,
  madera: { d0: 11.3, h0: 9.64, huella: 1.05, contrahuella: 0.45, filas: 5 },
  fondo: 17.2,
} as const;

