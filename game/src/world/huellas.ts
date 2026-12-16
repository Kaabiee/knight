import * as THREE from 'three/webgpu';
import { uv, vec2, float, smoothstep, oneMinus, mix, vec3, attribute } from 'three/tsl';
import type { Vec3 } from '../core/eventos.ts';

/**
 * Huellas en la arena (F4): cada luchador deja pisadas al andar, alternando pie izquierdo y derecho.
 * Un anillo de huellas instanciadas (una llamada de dibujo); las más viejas se borran solas.
 * Son solo visuales: no afectan a la simulación ni a las repeticiones.
 */
export class Huellas {
  readonly malla: THREE.InstancedMesh;
  private siguiente = 0;
  private edad: Float32Array;
  private recorrido = new Map<number, { ultima: { x: number; z: number }; pie: number }>();

  constructor(private readonly max = 360) {
    const geo = new THREE.PlaneGeometry(0.13, 0.3);
    geo.rotateX(-Math.PI / 2);
    this.edad = new Float32Array(max).fill(1);
    geo.setAttribute('edad', new THREE.InstancedBufferAttribute(this.edad, 1));
    const mat = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.98, metalness: 0 });
    // Hueco con forma de suela: más oscuro en el talón y la punta, borde levantado más claro.
    const p = uv().sub(0.5).mul(vec2(1, 1));
    const suela = oneMinus(smoothstep(float(0.36), float(0.5), vec2(p.x.mul(1.25), p.y.mul(0.95)).length()));
    const borde = smoothstep(float(0.3), float(0.42), vec2(p.x.mul(1.25), p.y.mul(0.95)).length()).mul(suela);
    const edad = attribute<'float'>('edad', 'float');
    mat.colorNode = mix(vec3(0.17, 0.12, 0.075), vec3(0.42, 0.33, 0.22), borde);
    mat.opacityNode = suela.mul(0.55).mul(oneMinus(edad));
    this.malla = new THREE.InstancedMesh(geo, mat, max);
    this.malla.receiveShadow = true;
    this.malla.frustumCulled = false;
    const cero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.malla.setMatrixAt(i, cero);
    this.malla.renderOrder = 1;
  }

  /** Llamar cada cuadro con la posición de cada luchador (id) y hacia dónde mira. */
  pisar(id: number, pos: Vec3, yaw: number, caido: boolean): void {
    let r = this.recorrido.get(id);
    if (!r) this.recorrido.set(id, (r = { ultima: { x: pos.x, z: pos.z }, pie: 0 }));
    const d = Math.hypot(pos.x - r.ultima.x, pos.z - r.ultima.z);
    if (caido) { r.ultima = { x: pos.x, z: pos.z }; return; }
    if (d < 0.62) return;
    // Dirección del paso (si retrocede, la huella sigue mirando hacia donde mira el luchador).
    const lado = r.pie ? 1 : -1;
    r.pie ^= 1;
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const x = pos.x + dx * lado * 0.13, z = pos.z + dz * lado * 0.13;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.012 + this.siguiente * 1e-6, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
    this.malla.setMatrixAt(this.siguiente, m);
    this.malla.instanceMatrix.needsUpdate = true;
    this.edad[this.siguiente] = 0;
    this.siguiente = (this.siguiente + 1) % this.max;
    r.ultima = { x: pos.x, z: pos.z };
  }

  /** Las huellas se van borrando (el viento y otras pisadas) en unos minutos. */
  actualizar(dt: number): void {
    for (let i = 0; i < this.max; i++) this.edad[i] = Math.min(1, this.edad[i]! + dt / 240);
    (this.malla.geometry.getAttribute('edad') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  limpiar(): void {
    this.edad.fill(1);
    (this.malla.geometry.getAttribute('edad') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }
}
