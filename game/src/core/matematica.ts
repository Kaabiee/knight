import type { Vec3 } from './eventos.ts';

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const suma = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const resta = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const escala = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const punto = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const largo = (a: Vec3): number => Math.sqrt(punto(a, a));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const suave = (t: number): number => t * t * (3 - 2 * t);
export const normaliza = (a: Vec3): Vec3 => {
  const l = largo(a);
  return l > 1e-9 ? escala(a, 1 / l) : v3(0, 0, 1);
};

/** Convención: yaw = 0 mira hacia -Z (como la cámara de Three.js). */
export const adelante = (yaw: number): Vec3 => ({ x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) });
export const derechaDe = (yaw: number): Vec3 => ({ x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) });
export const yawHacia = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** Diferencia angular en (-π, π]. */
export function difAngulo(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Punto local del luchador (x derecha, y arriba, z adelante) a coordenadas del mundo. */
export function localAMundo(pos: Vec3, yaw: number, l: Vec3): Vec3 {
  const f = adelante(yaw);
  const r = derechaDe(yaw);
  return { x: pos.x + r.x * l.x + f.x * l.z, y: pos.y + l.y, z: pos.z + r.z * l.x + f.z * l.z };
}

/** Distancia mínima entre los segmentos p1-q1 y p2-q2 (Ericson, Real-Time Collision Detection). */
export function distSegmentos(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3): number {
  const d1 = resta(q1, p1), d2 = resta(q2, p2), r = resta(p1, p2);
  const a = punto(d1, d1), e = punto(d2, d2), f = punto(d2, r);
  let s: number, t: number;
  const EPS = 1e-9;
  if (a <= EPS && e <= EPS) return largo(r);
  if (a <= EPS) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = punto(d1, r);
    if (e <= EPS) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = punto(d1, d2);
      const den = a * e - b * b;
      s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const c1 = suma(p1, escala(d1, s));
  const c2 = suma(p2, escala(d2, t));
  return largo(resta(c1, c2));
}
