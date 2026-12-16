import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../src/core/rng.ts';

/**
 * Biblioteca de geometría procedural del Taller. Cada pieza de armadura es una "receta" que
 * combina estas funciones con parámetros y una semilla: el mismo código + los mismos
 * parámetros dan siempre la misma pieza.
 */

export type FnSuperficie = (u: number, v: number) => THREE.Vector3;

export interface OpcionesSuperficie {
  /** La superficie da la vuelta en u (revolución): la costura se suaviza. */
  cerradaU?: boolean;
  /** Devuelve false para quitar el cuadro (u, v): sirve para recortar aberturas. */
  conservar?: (u: number, v: number) => boolean;
}

/** Superficie paramétrica (u, v) ∈ [0,1]² → malla con UV y normales suaves. */
export function superficie(fn: FnSuperficie, nu: number, nv: number, op: OpcionesSuperficie = {}): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const p = fn(op.cerradaU && i === nu ? 0 : u, v);
      pos.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }
  const fila = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (op.conservar && !op.conservar((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = j * fila + i, b = a + 1, c = a + fila, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (op.cerradaU) suavizarCostura(g, nu, nv);
  return g;
}

/** Promedia las normales de la primera y la última columna (misma posición, distinta UV). */
function suavizarCostura(g: THREE.BufferGeometry, nu: number, nv: number): void {
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const fila = nu + 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    const i0 = j * fila, i1 = j * fila + nu;
    a.fromBufferAttribute(n, i0);
    b.fromBufferAttribute(n, i1);
    a.add(b).normalize();
    n.setXYZ(i0, a.x, a.y, a.z);
    n.setXYZ(i1, a.x, a.y, a.z);
  }
  n.needsUpdate = true;
}

/** Normal de la superficie en (u, v) por diferencias finitas. */
export function normalEn(fn: FnSuperficie, u: number, v: number, e = 1e-3): THREE.Vector3 {
  const p = fn(u, v);
  const du = fn(Math.min(1, u + e), v).sub(fn(Math.max(0, u - e), v));
  const dv = fn(u, Math.min(1, v + e)).sub(fn(u, Math.max(0, v - e)));
  void p;
  return new THREE.Vector3().crossVectors(dv, du).normalize();
}

/** Engrosa una lámina: añade una cara interior desplazada y la invierte (chapa con espesor). */
export function engrosar(g: THREE.BufferGeometry, espesor: number): THREE.BufferGeometry {
  const interior = g.clone();
  const p = interior.getAttribute('position') as THREE.BufferAttribute;
  const n = interior.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) - n.getX(i) * espesor, p.getY(i) - n.getY(i) * espesor, p.getZ(i) - n.getZ(i) * espesor);
    n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  const ix = interior.getIndex()!;
  const arr = ix.array as Uint32Array | Uint16Array;
  for (let i = 0; i < arr.length; i += 3) {
    const t = arr[i + 1]!;
    arr[i + 1] = arr[i + 2]!;
    arr[i + 2] = t;
  }
  return mergeGeometries([g, interior])!;
}

/** Tubo a lo largo de una curva: rebordes enrollados, alambres, astas. */
export function tubo(puntos: THREE.Vector3[], radio: number, segmentos = 120, radiales = 10, cerrado = false): THREE.BufferGeometry {
  const curva = new THREE.CatmullRomCurve3(puntos, cerrado, 'centripetal');
  return new THREE.TubeGeometry(curva, segmentos, radio, radiales, cerrado);
}

/** Puntos y normales a lo largo de una curva de la superficie (u de 0 a 1, v = vDe(u)). */
export function borde(fn: FnSuperficie, vDe: (u: number) => number, n: number, desde = 0, hasta = 1): { p: THREE.Vector3; n: THREE.Vector3 }[] {
  const r: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  for (let i = 0; i <= n; i++) {
    const u = desde + ((hasta - desde) * i) / n;
    const v = vDe(u);
    r.push({ p: fn(u, v), n: normalEn(fn, u, v) });
  }
  return r;
}

/** Remaches de cabeza redonda en las posiciones dadas, orientados según la normal. */
export function remaches(puntos: { p: THREE.Vector3; n: THREE.Vector3 }[], radio: number): THREE.BufferGeometry {
  const base = new THREE.SphereGeometry(radio, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  base.scale(1, 0.55, 1);
  const piezas = puntos.map(({ p, n }) => {
    const g = base.clone();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
    g.translate(p.x, p.y, p.z);
    return g;
  });
  return mergeGeometries(piezas)!;
}

/** Correa plana con grosor que sigue una curva sobre una superficie. */
export function correa(puntos: { p: THREE.Vector3; n: THREE.Vector3 }[], ancho: number, grosor: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3(), lado = new THREE.Vector3();
  puntos.forEach(({ p, n }, i) => {
    const sig = puntos[Math.min(puntos.length - 1, i + 1)]!.p;
    const ant = puntos[Math.max(0, i - 1)]!.p;
    t.subVectors(sig, ant).normalize();
    lado.crossVectors(t, n).normalize().multiplyScalar(ancho / 2);
    const arriba = n.clone().multiplyScalar(grosor);
    for (const s of [-1, 1]) pos.push(p.x + lado.x * s + arriba.x, p.y + lado.y * s + arriba.y, p.z + lado.z * s + arriba.z);
  });
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Bisagra: pasador cilíndrico con dos placas. `eje` es la dirección del pasador. */
export function bisagra(centro: THREE.Vector3, eje: THREE.Vector3, radio: number, largo: number): THREE.BufferGeometry {
  const pasador = new THREE.CylinderGeometry(radio, radio, largo, 16);
  const cabeza1 = new THREE.CylinderGeometry(radio * 1.9, radio * 1.9, radio * 0.9, 20);
  cabeza1.translate(0, largo / 2, 0);
  const cabeza2 = cabeza1.clone();
  cabeza2.translate(0, -largo, 0);
  const g = mergeGeometries([pasador, cabeza1, cabeza2])!;
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), eje.clone().normalize()));
  g.translate(centro.x, centro.y, centro.z);
  return g;
}

/**
 * Variación controlada por semilla: abolladuras (hundimientos gaussianos en dirección de la normal)
 * y una ligera asimetría, como en una pieza forjada a mano.
 */
export function variar(g: THREE.BufferGeometry, semilla: number, op: { abolladuras: number; profundidad: number; radio: number; asimetria: number }): void {
  const rng = new Rng(semilla);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const golpes = Array.from({ length: op.abolladuras }, () => ({
    c: new THREE.Vector3(rng.rango(bb.min.x, bb.max.x), rng.rango(bb.min.y, bb.max.y), rng.rango(bb.min.z, bb.max.z)),
    r: op.radio * rng.rango(0.5, 1.5),
    d: op.profundidad * rng.rango(0.3, 1),
  }));
  const asim = new THREE.Vector3(rng.rango(-1, 1), rng.rango(-1, 1), rng.rango(-1, 1)).multiplyScalar(op.asimetria);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let d = 0;
    for (const gp of golpes) {
      const q = v.distanceToSquared(gp.c) / (gp.r * gp.r);
      if (q < 9) d += gp.d * Math.exp(-q);
    }
    // Asimetría suave: una deformación lineal muy pequeña según la altura.
    const ax = asim.x * v.y, az = asim.z * v.y;
    p.setXYZ(i, v.x - n.getX(i) * d + ax, v.y - n.getY(i) * d, v.z - n.getZ(i) * d + az);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
}

/** Une geometrías y suelda vértices coincidentes (para hornear y exportar). */
export function unir(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const limpias = gs.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    for (const nombre of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(nombre)) c.deleteAttribute(nombre);
    if (!c.getAttribute('uv')) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.getAttribute('position').count * 2), 2));
    return c;
  });
  return mergeVertices(mergeGeometries(limpias)!, 1e-5);
}
