import * as THREE from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../src/core/rng.ts';

/**
 * Horneado por vértice para el material maestro:
 * - `oclusion`: cuánta luz del cielo llega a cada vértice (rayos con three-mesh-bvh). Todas las
 *   piezas se ocultan entre sí: el interior de la visera queda oscuro, los remaches hacen sombra.
 * - `curvatura`: positiva en aristas convexas (donde el uso pule) y negativa en huecos.
 *
 * Es la versión por vértice del "horneado de alta a baja" del plan: como las piezas se generan con
 * mucha resolución, no hace falta una textura aparte.
 */
export interface OpcionesHorneado { rayos: number; distancia: number; semilla: number }

export function hornearGrupo(raiz: THREE.Object3D, op: OpcionesHorneado = { rayos: 48, distancia: 0.09, semilla: 1 }): { vertices: number; ms: number } {
  const t0 = performance.now();
  raiz.updateMatrixWorld(true);
  const mallas: THREE.Mesh[] = [];
  raiz.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && !(o as THREE.InstancedMesh).isInstancedMesh) mallas.push(o as THREE.Mesh); });

  // Escena de oclusión en coordenadas del mundo.
  const enMundo = mallas.map((m) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', m.geometry.getAttribute('position').clone());
    if (m.geometry.index) g.setIndex(m.geometry.index.clone());
    g.applyMatrix4(m.matrixWorld);
    return g.index ? g : g;
  });
  const todo = mergeGeometries(enMundo.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  const bvh = new MeshBVH(todo as never);

  const rng = new Rng(op.semilla);
  const direcciones: THREE.Vector3[] = [];
  for (let i = 0; i < op.rayos; i++) {
    // Hemisferio con distribución coseno (en el espacio local de la normal +Z).
    const r1 = rng.siguiente(), r2 = rng.siguiente();
    const phi = 2 * Math.PI * r1, r = Math.sqrt(r2);
    direcciones.push(new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r2)));
  }
  const rayo = new THREE.Ray();
  const q = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let vertices = 0;

  for (const m of mallas) {
    const g = m.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    nm.getNormalMatrix(m.matrixWorld);
    const ocl = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      q.setFromUnitVectors(Z, n);
      let libres = 0;
      for (const dir of direcciones) {
        d.copy(dir).applyQuaternion(q);
        rayo.origin.copy(p).addScaledVector(n, 0.0006);
        rayo.direction.copy(d);
        const hit = bvh.raycastFirst(rayo as never, THREE.DoubleSide as never);
        if (!hit || hit.distance > op.distancia) libres++;
      }
      ocl[i] = libres / direcciones.length;
    }
    g.setAttribute('oclusion', new THREE.BufferAttribute(ocl, 1));
    g.setAttribute('curvatura', new THREE.BufferAttribute(curvatura(g), 1));
    vertices += pos.count;
  }
  todo.dispose();
  return { vertices, ms: performance.now() - t0 };
}

/** Curvatura media aproximada por vértice: cuánto se separan las normales a lo largo de cada arista. */
export function curvatura(g: THREE.BufferGeometry): Float32Array {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const suma = new Float32Array(pos.count);
  const cuenta = new Uint16Array(pos.count);
  const idx = g.index ? (g.index.array as ArrayLike<number>) : Array.from({ length: pos.count }, (_, i) => i);
  const pi = new THREE.Vector3(), pj = new THREE.Vector3(), ni = new THREE.Vector3(), nj = new THREE.Vector3();
  const arista = (i: number, j: number) => {
    pi.fromBufferAttribute(pos, i); pj.fromBufferAttribute(pos, j);
    ni.fromBufferAttribute(nor, i); nj.fromBufferAttribute(nor, j);
    const dp = pi.clone().sub(pj);
    const l2 = dp.lengthSq();
    if (l2 < 1e-12) return;
    const k = ni.clone().sub(nj).dot(dp) / Math.sqrt(l2);
    suma[i]! += k; suma[j]! += k;
    cuenta[i]!++; cuenta[j]!++;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]!, b = idx[t + 1]!, c = idx[t + 2]!;
    arista(a, b); arista(b, c); arista(c, a);
  }
  for (let i = 0; i < suma.length; i++) suma[i] = cuenta[i] ? suma[i]! / cuenta[i]! : 0;
  return suma;
}
