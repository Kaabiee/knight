import * as THREE from 'three/webgpu';
import type { Caballero } from '../characters/caballero.ts';
import type { NombreHueso } from '../characters/cuerpo.ts';
import { apuntar } from './ik.ts';

/** Clip capturado en el Taller: por cuadro, la altura de la cadera y la dirección de cada hueso. */
export interface ClipCapturado {
  version: 1;
  fps: number;
  bucle: boolean;
  cuadros: { cadera: [number, number, number]; dirs: Record<string, [number, number, number]> }[];
}

const CADENA: [NombreHueso, NombreHueso][] = [
  ['columna1', 'cuello'],
  ['brazo_d', 'antebrazo_d'], ['antebrazo_d', 'mano_d'], ['brazo_i', 'antebrazo_i'], ['antebrazo_i', 'mano_i'],
  ['muslo_d', 'pierna_d'], ['pierna_d', 'pie_d'], ['pie_d', 'punta_d'],
  ['muslo_i', 'pierna_i'], ['pierna_i', 'pie_i'], ['pie_i', 'punta_i'],
];

/** Pone al caballero en la pose del clip en el instante `t` (segundos), interpolando entre cuadros. */
export function aplicarClip(c: Caballero, clip: ClipCapturado, t: number): void {
  const n = clip.cuadros.length;
  if (!n) return;
  let f = t * clip.fps;
  f = clip.bucle ? ((f % n) + n) % n : Math.min(n - 1, Math.max(0, f));
  const i0 = Math.floor(f), i1 = clip.bucle ? (i0 + 1) % n : Math.min(n - 1, i0 + 1), w = f - i0;
  const a = clip.cuadros[i0]!, b = clip.cuadros[i1]!;
  const h = c.huesos;
  for (const nb of Object.keys(h) as NombreHueso[]) h[nb].quaternion.identity();
  const alto = a.cadera[1] * (1 - w) + b.cadera[1] * w;
  if (alto > 0.3) h.cadera.position.y = alto;
  c.grupo.updateMatrixWorld(true);
  const qGrupo = c.grupo.getWorldQuaternion(new THREE.Quaternion());
  const dir = (nombre: string) => {
    const da = a.dirs[nombre], db = b.dirs[nombre];
    if (!da || !db) return null;
    return new THREE.Vector3(...da).lerp(new THREE.Vector3(...db), w).normalize().applyQuaternion(qGrupo);
  };
  for (const [hueso, hijo] of CADENA) {
    const d = dir(hueso);
    if (!d) continue;
    const pa = h[hueso].getWorldPosition(new THREE.Vector3());
    const pb = h[hijo].getWorldPosition(new THREE.Vector3());
    apuntar(h[hueso], pb, pa.clone().addScaledVector(d, pa.distanceTo(pb)));
  }
  const dc = dir('cabeza');
  if (dc) {
    const pc = h.cabeza.getWorldPosition(new THREE.Vector3());
    const delante = new THREE.Vector3(0, 0, -1).applyQuaternion(h.cabeza.getWorldQuaternion(new THREE.Quaternion()));
    apuntar(h.cabeza, pc.clone().add(delante), pc.clone().add(dc));
  }
  c.grupo.updateMatrixWorld(true);
}
