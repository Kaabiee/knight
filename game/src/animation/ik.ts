import * as THREE from 'three/webgpu';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _t = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _qw = new THREE.Quaternion();

/**
 * Gira `hueso` (en el mundo) para que el punto `desde` pase a apuntar hacia `hacia`, ambos vistos
 * desde el origen del hueso. Respeta la jerarquía: escribe la rotación local.
 */
export function apuntar(hueso: THREE.Object3D, desde: THREE.Vector3, hacia: THREE.Vector3, peso = 1): void {
  hueso.getWorldPosition(_a);
  const v1 = _b.subVectors(desde, _a).normalize();
  const v2 = _c.subVectors(hacia, _a).normalize();
  if (v1.lengthSq() < 1e-10 || v2.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(v1, v2);
  if (peso < 1) _q.slerp(new THREE.Quaternion(), 1 - peso);
  hueso.getWorldQuaternion(_qw);
  _qw.premultiply(_q);
  // local = inversa(mundo del padre) · mundo deseado
  if (hueso.parent) hueso.parent.getWorldQuaternion(_qp).invert();
  else _qp.identity();
  hueso.quaternion.copy(_qp.multiply(_qw));
  hueso.updateMatrixWorld(true);
}

/**
 * IK analítica de dos huesos (brazo o pierna): coloca la punta (mano o pie) en `objetivo`, con el
 * codo o la rodilla hacia `polo`. Las longitudes salen de la pose actual de los huesos.
 */
export function dosHuesos(raiz: THREE.Object3D, medio: THREE.Object3D, punta: THREE.Object3D, objetivo: THREE.Vector3, polo: THREE.Vector3, peso = 1): void {
  const pA = raiz.getWorldPosition(new THREE.Vector3());
  const pB = medio.getWorldPosition(new THREE.Vector3());
  const pC = punta.getWorldPosition(new THREE.Vector3());
  const l1 = pA.distanceTo(pB), l2 = pB.distanceTo(pC);
  const obj = _t.copy(pC).lerp(objetivo, peso);
  const dir = _d.subVectors(obj, pA);
  let dist = dir.length();
  const max = (l1 + l2) * 0.999, min = Math.abs(l1 - l2) * 1.001 + 1e-4;
  dist = THREE.MathUtils.clamp(dist, min, max);
  dir.normalize();
  // Ley de los cosenos: distancia del codo a lo largo del eje y su separación.
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const haciaPolo = new THREE.Vector3().subVectors(polo, pA);
  haciaPolo.addScaledVector(dir, -haciaPolo.dot(dir));
  if (haciaPolo.lengthSq() < 1e-8) haciaPolo.set(0, 0, 1).addScaledVector(dir, -dir.z);
  haciaPolo.normalize();
  const codo = pA.clone().addScaledVector(dir, x).addScaledVector(haciaPolo, h);
  const fin = pA.clone().addScaledVector(dir, dist);
  apuntar(raiz, pB, codo);
  medio.getWorldPosition(pB);
  punta.getWorldPosition(pC);
  apuntar(medio, pC, fin);
}

/** Muelle crítico amortiguado (para reacciones y suavizados sin oscilar). */
export class Muelle {
  valor = 0;
  velocidad = 0;
  constructor(public rigidez = 120, public amortiguacion = 2 * Math.sqrt(120)) {}
  actualizar(objetivo: number, dt: number): number {
    const a = this.rigidez * (objetivo - this.valor) - this.amortiguacion * this.velocidad;
    this.velocidad += a * dt;
    this.valor += this.velocidad * dt;
    return this.valor;
  }
  impulso(v: number): void {
    this.velocidad += v;
  }
}
