import * as THREE from 'three/webgpu';
import { attribute, positionLocal, cameraPosition, time, uniform, vec3, float, abs, max, smoothstep, oneMinus, sin, fract, hash, instanceIndex } from 'three/tsl';

export interface OpcionesNube {
  cuantas: number;
  caja: [number, number, number];
  velocidad: [number, number, number];
  tamano: [number, number];
  color: THREE.Color;
  opacidad: number;
  aditiva?: boolean;
  /** Centro fijo de la caja (si no, sigue a la cámara). */
  centro?: THREE.Vector3;
  /** Remolino lateral (polvo y brasas). */
  remolino?: number;
}

/**
 * Nube de partículas en una caja que sigue a la cámara (lluvia, polvo, brasas). Cada partícula se
 * envuelve dentro de la caja en la GPU: están quietas en el mundo aunque la cámara se mueva, y no
 * hay nada que actualizar desde la CPU. Una llamada de dibujo por nube.
 */
export class NubeParticulas {
  readonly malla: THREE.Mesh;
  readonly intensidad = uniform(1);

  constructor(op: OpcionesNube) {
    // Dos cuadros cruzados: se ven desde cualquier ángulo horizontal sin orientar nada.
    const [w, h] = op.tamano;
    const base = new THREE.BufferGeometry();
    const v = [
      -w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0,
      0, -h / 2, -w / 2, 0, -h / 2, w / 2, 0, h / 2, w / 2, 0, h / 2, -w / 2,
    ];
    base.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    base.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setIndex(base.getIndex());
    const semillas = new Float32Array(op.cuantas * 3);
    for (let i = 0; i < semillas.length; i++) semillas[i] = Math.random();
    geo.setAttribute('semilla', new THREE.InstancedBufferAttribute(semillas, 3));
    geo.instanceCount = op.cuantas;

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
    if (op.aditiva) mat.blending = THREE.AdditiveBlending;
    const S = vec3(...op.caja);
    const vel = vec3(...op.velocidad);
    const semilla = attribute<'vec3'>('semilla', 'vec3');
    const centro = op.centro ? vec3(op.centro.x, op.centro.y, op.centro.z) : cameraPosition;
    const h1 = hash(instanceIndex);
    const rem = float(op.remolino ?? 0);
    const deriva = vec3(sin(time.mul(0.7).add(h1.mul(30))), sin(time.mul(0.5).add(h1.mul(17))).mul(0.5), sin(time.mul(0.6).add(h1.mul(11)))).mul(rem);
    const rel = fract(semilla.add(vel.mul(time).add(deriva).sub(centro).div(S)));
    const mundo = centro.add(rel.sub(0.5).mul(S));
    mat.positionNode = mundo.add(positionLocal);
    // Se desvanecen cerca de los bordes de la caja para que no aparezcan de golpe.
    const borde = max(max(abs(rel.x.sub(0.5)), abs(rel.y.sub(0.5))), abs(rel.z.sub(0.5)));
    mat.colorNode = vec3(op.color.r, op.color.g, op.color.b);
    mat.opacityNode = oneMinus(smoothstep(float(0.36), float(0.5), borde)).mul(op.opacidad).mul(this.intensidad);
    this.malla = new THREE.Mesh(geo, mat);
    this.malla.frustumCulled = false;
    this.malla.renderOrder = 10;
  }

  set visible(v: boolean) { this.malla.visible = v; }
}

/** Estrellas y luna para la noche (un cielo de fondo muy oscuro las necesita). */
export function crearCieloNocturno(direccionLuna: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const pos: number[] = [], col: number[] = [];
  const R = 360;
  for (let i = 0; i < 1600; i++) {
    const u = Math.random(), v = Math.random() * 0.95 + 0.05;
    const th = u * Math.PI * 2, y = v;
    const r = Math.sqrt(1 - y * y);
    const c = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(R);
    const s = 0.25 + Math.random() ** 4 * 1.1;
    const n = c.clone().normalize();
    const a = new THREE.Vector3(0, 1, 0).cross(n).normalize().multiplyScalar(s);
    const b = n.clone().cross(a).normalize().multiplyScalar(s);
    const q = [c.clone().sub(a).sub(b), c.clone().add(a).sub(b), c.clone().add(a).add(b), c.clone().sub(a).add(b)];
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(q[k]!.x, q[k]!.y, q[k]!.z);
    const brillo = 0.6 + Math.random() * 2.4;
    const tinte = Math.random();
    for (let k = 0; k < 6; k++) col.push(brillo * (tinte > 0.8 ? 1 : 0.85), brillo * 0.9, brillo * (tinte < 0.3 ? 1.1 : 0.95));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const estrellas = new THREE.Mesh(geo, new THREE.MeshBasicNodeMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  estrellas.frustumCulled = false;
  g.add(estrellas);
  const luna = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(3.2, 3.1, 2.8), fog: false }));
  luna.position.copy(direccionLuna.clone().normalize().multiplyScalar(R - 10));
  luna.lookAt(0, 0, 0);
  g.add(luna);
  return g;
}
