import type { DireccionAtaque } from '../core/comandos.ts';
import type { Vec3 } from '../core/eventos.ts';
import { clamp, lerp, suave } from '../core/matematica.ts';

/**
 * Pose provisional del arma, sin animaciones todavía (llegan en F3). La hoja gira alrededor del hombro:
 * cada ataque va de un ángulo inicial a uno final (azimut desde el frente hacia la derecha, elevación).
 * La preparación lleva el arma visiblemente a la posición inicial: así se "ve venir" (legibilidad).
 */
export interface PoseArma { mango: Vec3; dir: Vec3 } // espacio local: x derecha, y arriba, z adelante

const RAD = Math.PI / 180;
export const HOMBRO: Vec3 = { x: 0.05, y: 1.42, z: 0.05 };
const BRAZO = 0.42;

interface Arco { az0: number; el0: number; az1: number; el1: number; alc0?: number; alc1?: number }
const ARCOS: Record<DireccionAtaque, Arco> = {
  arriba: { az0: 12, el0: 118, az1: 4, el1: -28 },
  derecha: { az0: 115, el0: 18, az1: -75, el1: -6 },
  izquierda: { az0: -115, el0: 18, az1: 75, el1: -6 },
  abajo: { az0: 95, el0: -38, az1: -65, el1: -40 },
  estocada: { az0: 6, el0: 2, az1: 2, el1: 4, alc0: 0.12, alc1: 0.62 },
};

/** Guardia de "arado" (pflug): manos a la altura del vientre y la punta hacia la cara del rival. */
const GUARDIA_POSE: PoseArma = { mango: { x: 0.08, y: 1.08, z: 0.3 }, dir: normal({ x: -0.04, y: 0.5, z: 0.86 }) };
function normal(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
const BLOQUEO: Record<string, { az: number; el: number; alc: number; giro: number }> = {
  arriba: { az: 0, el: 22, alc: 0.48, giro: 90 },
  derecha: { az: 38, el: 62, alc: 0.36, giro: 0 },
  izquierda: { az: -38, el: 62, alc: 0.36, giro: 0 },
  abajo: { az: 25, el: -55, alc: 0.36, giro: 0 },
};

function vecDir(az: number, el: number): Vec3 {
  const a = az * RAD, e = el * RAD;
  return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: Math.cos(a) * Math.cos(e) };
}
function pose(az: number, el: number, alc: number): PoseArma {
  const d = vecDir(az, el);
  return { mango: { x: HOMBRO.x + d.x * alc, y: HOMBRO.y + d.y * alc, z: HOMBRO.z + d.z * alc }, dir: d };
}
function mezcla(a: { az: number; el: number; alc: number }, b: { az: number; el: number; alc: number }, t: number) {
  return { az: lerp(a.az, b.az, t), el: lerp(a.el, b.el, t), alc: lerp(a.alc, b.alc, t) };
}

export function poseGuardia(): PoseArma {
  return GUARDIA_POSE;
}

export function poseBloqueo(dir: string): PoseArma {
  const b = BLOQUEO[dir] ?? BLOQUEO.derecha!;
  if (b.giro === 90) {
    // Bloqueo alto: hoja horizontal por encima de la cabeza.
    return { mango: { x: HOMBRO.x + 0.32, y: HOMBRO.y + 0.38, z: HOMBRO.z + 0.32 }, dir: { x: -0.97, y: 0.12, z: 0.2 } };
  }
  return pose(b.az, b.el, b.alc);
}

const inicioArco = (a: Arco) => ({ az: a.az0, el: a.el0, alc: a.alc0 ?? BRAZO });
const finArco = (a: Arco) => ({ az: a.az1, el: a.el1, alc: a.alc1 ?? BRAZO });

/** fase: 0 preparación, 1 golpe, 2 recuperación. t en [0,1] dentro de la fase. */
export function poseAtaque(direccion: DireccionAtaque, fase: 0 | 1 | 2, t: number, desde?: PoseArma): PoseArma {
  const arco = ARCOS[direccion];
  t = clamp(t, 0, 1);
  if (fase === 0) {
    const ini = inicioArco(arco);
    // Desde la guardia o desde donde quedó el arma (encadenado): mezcla de mango y dirección.
    return mezclaPoses(desde ?? GUARDIA_POSE, poseDe(ini), suave(t));
  }
  if (fase === 1) {
    const k = t * t * (2 - t); // acelera de golpe y frena un poco al final
    return poseDe(mezcla(inicioArco(arco), finArco(arco), k));
  }
  return mezclaPoses(poseDe(finArco(arco)), GUARDIA_POSE, suave(t));
}

function poseDe(p: { az: number; el: number; alc: number }): PoseArma {
  return pose(p.az, p.el, p.alc);
}

export function mezclaPoses(a: PoseArma, b: PoseArma, t: number): PoseArma {
  const d = { x: lerp(a.dir.x, b.dir.x, t), y: lerp(a.dir.y, b.dir.y, t), z: lerp(a.dir.z, b.dir.z, t) };
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  return {
    mango: { x: lerp(a.mango.x, b.mango.x, t), y: lerp(a.mango.y, b.mango.y, t), z: lerp(a.mango.z, b.mango.z, t) },
    dir: { x: d.x / l, y: d.y / l, z: d.z / l },
  };
}
