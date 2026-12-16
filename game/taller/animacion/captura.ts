import * as THREE from 'three/webgpu';

/**
 * Captura de movimiento por video (F3): MediaPipe Pose saca 33 puntos del cuerpo en 3D por cuadro
 * (en metros, centrados en la cadera). Aquí se limpian y se convierten en un clip para el esqueleto
 * del caballero: una dirección por hueso y el desplazamiento de la cadera. El video nunca sale del Mac.
 */
export type Punto = [number, number, number];
export interface CuadroCrudo { t: number; puntos: Punto[] | null }

/** Índices de MediaPipe Pose. */
export const MP = {
  nariz: 0, orejaI: 7, orejaD: 8, hombroI: 11, hombroD: 12, codoI: 13, codoD: 14, munecaI: 15, munecaD: 16,
  caderaI: 23, caderaD: 24, rodillaI: 25, rodillaD: 26, tobilloI: 27, tobilloD: 28, puntaI: 31, puntaD: 32,
} as const;

/** Del espacio de MediaPipe (x a la derecha de la imagen, y hacia abajo) al del caballero (mira a −Z hacia la cámara). */
export function aCaballero(p: Punto): THREE.Vector3 {
  return new THREE.Vector3(-p[0], -p[1], p[2]);
}

export interface Clip {
  version: 1;
  fps: number;
  bucle: boolean;
  /** Por cuadro: desplazamiento de la cadera y dirección (unitaria) de cada hueso, en el marco del personaje. */
  cuadros: { cadera: Punto; dirs: Record<string, Punto> }[];
}

/** Qué par de puntos da la dirección de cada hueso. */
const HUESOS: Record<string, [number | [number, number], number | [number, number]]> = {
  columna1: [[MP.caderaI, MP.caderaD], [MP.hombroI, MP.hombroD]],
  cabeza: [[MP.orejaI, MP.orejaD], MP.nariz],
  brazo_d: [MP.hombroD, MP.codoD],
  antebrazo_d: [MP.codoD, MP.munecaD],
  brazo_i: [MP.hombroI, MP.codoI],
  antebrazo_i: [MP.codoI, MP.munecaI],
  muslo_d: [MP.caderaD, MP.rodillaD],
  pierna_d: [MP.rodillaD, MP.tobilloD],
  muslo_i: [MP.caderaI, MP.rodillaI],
  pierna_i: [MP.rodillaI, MP.tobilloI],
  pie_d: [MP.tobilloD, MP.puntaD],
  pie_i: [MP.tobilloI, MP.puntaI],
};

function punto(ps: Punto[], i: number | [number, number]): THREE.Vector3 {
  if (typeof i === 'number') return aCaballero(ps[i]!);
  return aCaballero(ps[i[0]]!).add(aCaballero(ps[i[1]]!)).multiplyScalar(0.5);
}

export interface Limpieza { suavizado: number; inicio: number; fin: number; bucle: boolean; pisarSuelo: boolean }

/** Suavizado (media móvil centrada), recorte, pies al suelo y bucle; devuelve el clip final. */
export function limpiar(crudo: CuadroCrudo[], fps: number, op: Limpieza): Clip {
  const validos = crudo.filter((c) => c.puntos) as { t: number; puntos: Punto[] }[];
  const i0 = Math.floor(op.inicio * validos.length), i1 = Math.max(i0 + 2, Math.ceil(op.fin * validos.length));
  const tramo = validos.slice(i0, i1);
  const n = tramo.length;
  const r = Math.max(0, Math.round(op.suavizado));
  // Suavizado de cada punto con ventana 2r+1.
  const suaves: Punto[][] = tramo.map((_, k) => {
    const res: Punto[] = [];
    for (let j = 0; j < 33; j++) {
      let x = 0, y = 0, z = 0, c = 0;
      for (let d = -r; d <= r; d++) {
        const q = tramo[Math.min(n - 1, Math.max(0, k + d))]!.puntos[j]!;
        x += q[0]; y += q[1]; z += q[2]; c++;
      }
      res.push([x / c, y / c, z / c]);
    }
    return res;
  });
  const cuadros = suaves.map((ps) => {
    const dirs: Record<string, Punto> = {};
    for (const [h, [a, b]] of Object.entries(HUESOS)) {
      const d = punto(ps, b).sub(punto(ps, a)).normalize();
      dirs[h] = [d.x, d.y, d.z];
    }
    // La cadera: altura respecto al pie más bajo (si se pisa el suelo).
    const cadera = punto(ps, [MP.caderaI, MP.caderaD]);
    let alto = 0;
    if (op.pisarSuelo) {
      const pieMin = Math.min(aCaballero(ps[MP.tobilloI]!).y, aCaballero(ps[MP.tobilloD]!).y, aCaballero(ps[MP.puntaI]!).y, aCaballero(ps[MP.puntaD]!).y);
      alto = cadera.y - pieMin;
    }
    return { cadera: [cadera.x, alto, cadera.z] as Punto, dirs };
  });
  // Bucle: los últimos cuadros se funden con los primeros.
  if (op.bucle && cuadros.length > 12) {
    const m = Math.min(Math.round(fps * 0.3), Math.floor(cuadros.length / 4));
    for (let k = 0; k < m; k++) {
      const w = (k + 1) / (m + 1);
      const a = cuadros[cuadros.length - m + k]!, b = cuadros[k]!;
      for (const h of Object.keys(a.dirs)) {
        const va = new THREE.Vector3(...a.dirs[h]!), vb = new THREE.Vector3(...b.dirs[h]!);
        const v = va.lerp(vb, w).normalize();
        a.dirs[h] = [v.x, v.y, v.z];
      }
      a.cadera = [a.cadera[0] * (1 - w) + b.cadera[0] * w, a.cadera[1] * (1 - w) + b.cadera[1] * w, a.cadera[2] * (1 - w) + b.cadera[2] * w];
    }
  }
  return { version: 1, fps, bucle: op.bucle, cuadros };
}
