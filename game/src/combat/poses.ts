import type { Direccion, DireccionAtaque } from '../core/comandos.ts';
import type { Vec3 } from '../core/eventos.ts';
import { clamp, lerp, suave } from '../core/matematica.ts';
import type { ClaseArma } from './datos.ts';

/**
 * Pose del arma por clase (sección 15: una mano, dos manos, asta y daga). La hoja gira alrededor
 * del hombro: cada ataque va de un ángulo inicial a uno final (azimut desde el frente hacia la
 * derecha, elevación). La preparación lleva el arma visiblemente a la posición inicial: así se
 * "ve venir" (legibilidad). `mango` es la mano delantera; la hoja sale por `dir`.
 */
export interface PoseArma { mango: Vec3; dir: Vec3 } // espacio local: x derecha, y arriba, z adelante

const RAD = Math.PI / 180;

interface Arco { az0: number; el0: number; az1: number; el1: number; alc0?: number; alc1?: number }
interface Estilo {
  hombro: Vec3;
  brazo: number;
  guardia: PoseArma;
  arcos: Record<DireccionAtaque, Arco>;
  bloqueo: Record<string, { az: number; el: number; alc: number; giro: number }>;
  /** Dirección de la hoja respecto a la del brazo en los golpes (las astas apuntan más abajo). */
  inclinacion: number;
}

function normal(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

const BLOQUEO_BASE = {
  arriba: { az: 0, el: 22, alc: 0.48, giro: 90 },
  derecha: { az: 38, el: 62, alc: 0.36, giro: 0 },
  izquierda: { az: -38, el: 62, alc: 0.36, giro: 0 },
  abajo: { az: 25, el: -55, alc: 0.36, giro: 0 },
};

const ESTILOS: Record<ClaseArma, Estilo> = {
  // Espada larga: guardia de "arado" (pflug), manos a la altura del vientre y la punta a la cara del rival.
  dos_manos: {
    hombro: { x: 0.05, y: 1.42, z: 0.05 }, brazo: 0.42, inclinacion: 0,
    guardia: { mango: { x: 0.08, y: 1.08, z: 0.3 }, dir: normal({ x: -0.04, y: 0.5, z: 0.86 }) },
    arcos: {
      arriba: { az0: 12, el0: 118, az1: 4, el1: -28 },
      derecha: { az0: 115, el0: 18, az1: -75, el1: -6 },
      izquierda: { az0: -115, el0: 18, az1: 75, el1: -6 },
      abajo: { az0: 95, el0: -38, az1: -65, el1: -40 },
      estocada: { az0: 6, el0: 2, az1: 2, el1: 4, alc0: 0.12, alc1: 0.62 },
    },
    bloqueo: BLOQUEO_BASE,
  },
  // Una mano: el brazo derecho solo, más extendido; el escudo o la mano libre a la izquierda.
  una_mano: {
    hombro: { x: 0.19, y: 1.42, z: 0.04 }, brazo: 0.5, inclinacion: 0,
    guardia: { mango: { x: 0.22, y: 1.12, z: 0.34 }, dir: normal({ x: -0.12, y: 0.62, z: 0.78 }) },
    arcos: {
      arriba: { az0: 20, el0: 112, az1: 0, el1: -30 },
      derecha: { az0: 118, el0: 22, az1: -62, el1: -8 },
      izquierda: { az0: -95, el0: 24, az1: 82, el1: -6 },
      abajo: { az0: 100, el0: -36, az1: -55, el1: -38 },
      estocada: { az0: 2, el0: 4, az1: -7, el1: 4, alc0: 0.16, alc1: 0.7 },
    },
    bloqueo: {
      arriba: { az: 0, el: 25, alc: 0.5, giro: 90 },
      derecha: { az: 45, el: 60, alc: 0.42, giro: 0 },
      izquierda: { az: -25, el: 60, alc: 0.4, giro: 0 },
      abajo: { az: 30, el: -55, alc: 0.4, giro: 0 },
    },
  },
  // Asta (lanza, alabarda, hacha de armas): la mano izquierda delante; golpes amplios desde el hombro.
  asta: {
    hombro: { x: 0.02, y: 1.38, z: 0.06 }, brazo: 0.36, inclinacion: -8,
    guardia: { mango: { x: 0.02, y: 1.08, z: 0.36 }, dir: normal({ x: -0.03, y: 0.2, z: 0.98 }) },
    arcos: {
      arriba: { az0: 18, el0: 84, az1: 2, el1: -24 },
      derecha: { az0: 105, el0: 26, az1: -55, el1: -4 },
      izquierda: { az0: -100, el0: 26, az1: 60, el1: -4 },
      abajo: { az0: 80, el0: -30, az1: -45, el1: -32 },
      estocada: { az0: 4, el0: 4, az1: 0, el1: 6, alc0: 0.05, alc1: 0.62 },
    },
    bloqueo: {
      arriba: { az: 0, el: 18, alc: 0.42, giro: 90 },
      derecha: { az: 40, el: 55, alc: 0.34, giro: 0 },
      izquierda: { az: -40, el: 55, alc: 0.34, giro: 0 },
      abajo: { az: 25, el: -45, alc: 0.34, giro: 0 },
    },
  },
  // Daga: golpes cortos y rápidos, sobre todo de punta.
  daga: {
    hombro: { x: 0.19, y: 1.42, z: 0.04 }, brazo: 0.46, inclinacion: 0,
    guardia: { mango: { x: 0.18, y: 1.16, z: 0.32 }, dir: normal({ x: -0.15, y: 0.3, z: 0.94 }) },
    arcos: {
      arriba: { az0: 22, el0: 90, az1: 2, el1: -20 },
      derecha: { az0: 95, el0: 18, az1: -40, el1: -6 },
      izquierda: { az0: -70, el0: 18, az1: 55, el1: -6 },
      abajo: { az0: 70, el0: -30, az1: -35, el1: -26 },
      estocada: { az0: 0, el0: 6, az1: -8, el1: 4, alc0: 0.12, alc1: 0.62 },
    },
    bloqueo: {
      arriba: { az: 0, el: 30, alc: 0.46, giro: 90 },
      derecha: { az: 40, el: 55, alc: 0.4, giro: 0 },
      izquierda: { az: -25, el: 55, alc: 0.38, giro: 0 },
      abajo: { az: 25, el: -45, alc: 0.38, giro: 0 },
    },
  },
};

function vecDir(az: number, el: number): Vec3 {
  const a = az * RAD, e = el * RAD;
  return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: Math.cos(a) * Math.cos(e) };
}
function pose(es: Estilo, az: number, el: number, alc: number): PoseArma {
  const d = vecDir(az, el);
  const dir = es.inclinacion ? vecDir(az, el + es.inclinacion) : d;
  return { mango: { x: es.hombro.x + d.x * alc, y: es.hombro.y + d.y * alc, z: es.hombro.z + d.z * alc }, dir };
}
function mezcla(a: { az: number; el: number; alc: number }, b: { az: number; el: number; alc: number }, t: number) {
  return { az: lerp(a.az, b.az, t), el: lerp(a.el, b.el, t), alc: lerp(a.alc, b.alc, t) };
}

export function poseGuardia(clase: ClaseArma = 'dos_manos'): PoseArma {
  return ESTILOS[clase].guardia;
}

export function poseBloqueo(dir: string, clase: ClaseArma = 'dos_manos'): PoseArma {
  const es = ESTILOS[clase];
  const b = es.bloqueo[dir] ?? es.bloqueo.derecha!;
  if (b.giro === 90) {
    // Bloqueo alto: hoja (o asta) horizontal por encima de la cabeza.
    return { mango: { x: es.hombro.x + 0.32, y: es.hombro.y + 0.38, z: es.hombro.z + 0.32 }, dir: { x: -0.97, y: 0.12, z: 0.2 } };
  }
  return pose(es, b.az, b.el, b.alc);
}

/** Pose de un remate: la daga o la punta hacia abajo, sobre el rival arrodillado. */
export function poseRemate(t: number, clase: ClaseArma = 'dos_manos'): PoseArma {
  const es = ESTILOS[clase];
  const alto = pose(es, 8, 95, 0.45);
  const bajo: PoseArma = { mango: { x: es.hombro.x, y: 1.0, z: 0.55 }, dir: normal({ x: 0, y: -0.85, z: 0.5 }) };
  return t < 0.6 ? mezclaPoses(es.guardia, alto, suave(t / 0.6)) : mezclaPoses(alto, bajo, suave(clamp((t - 0.6) / 0.12, 0, 1)));
}

/** Desvío de la estocada según dónde apunta (grados de azimut y elevación). */
const APUNTE: Record<Direccion, { az: number; el: number }> = {
  arriba: { az: 0, el: 11 },
  abajo: { az: 0, el: -23 },
  izquierda: { az: -10, el: -10 },
  derecha: { az: 10, el: -10 },
};

/** fase: 0 preparación, 1 golpe, 2 recuperación. t en [0,1] dentro de la fase. */
export function poseAtaque(direccion: DireccionAtaque, fase: 0 | 1 | 2, t: number, desde?: PoseArma, clase: ClaseArma = 'dos_manos', apunte?: Direccion): PoseArma {
  const es = ESTILOS[clase];
  let arco = es.arcos[direccion];
  if (direccion === 'estocada' && apunte) {
    const a = APUNTE[apunte];
    arco = { ...arco, az0: arco.az0 + a.az, az1: arco.az1 + a.az, el0: arco.el0 + a.el, el1: arco.el1 + a.el };
  }
  const ini = { az: arco.az0, el: arco.el0, alc: arco.alc0 ?? es.brazo };
  const fin = { az: arco.az1, el: arco.el1, alc: arco.alc1 ?? es.brazo };
  t = clamp(t, 0, 1);
  if (fase === 0) {
    // Desde la guardia o desde donde quedó el arma (encadenado): mezcla de mango y dirección.
    return mezclaPoses(desde ?? es.guardia, pose(es, ini.az, ini.el, ini.alc), suave(t));
  }
  if (fase === 1) {
    const k = t * t * (2 - t); // acelera de golpe y frena un poco al final
    const p = mezcla(ini, fin, k);
    return pose(es, p.az, p.el, p.alc);
  }
  return mezclaPoses(pose(es, fin.az, fin.el, fin.alc), es.guardia, suave(t));
}

export function mezclaPoses(a: PoseArma, b: PoseArma, t: number): PoseArma {
  const d = { x: lerp(a.dir.x, b.dir.x, t), y: lerp(a.dir.y, b.dir.y, t), z: lerp(a.dir.z, b.dir.z, t) };
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  return {
    mango: { x: lerp(a.mango.x, b.mango.x, t), y: lerp(a.mango.y, b.mango.y, t), z: lerp(a.mango.z, b.mango.z, t) },
    dir: { x: d.x / l, y: d.y / l, z: d.z / l },
  };
}
