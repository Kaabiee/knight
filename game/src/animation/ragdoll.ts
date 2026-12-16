import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Caballero } from '../characters/caballero.ts';
import type { NombreHueso } from '../characters/cuerpo.ts';

/**
 * Ragdoll parcial (F3): al caer, el cuerpo pasa a ser un muñeco de física con articulaciones.
 * Vive en un mundo de Rapier SOLO VISUAL, aparte de la simulación del duelo, así que no afecta al
 * determinismo de las repeticiones.
 */
interface Segmento { hueso: NombreHueso; hasta: NombreHueso; radio: number; padre: NombreHueso | null }
const SEGMENTOS: Segmento[] = [
  { hueso: 'cadera', hasta: 'columna1', radio: 0.14, padre: null },
  { hueso: 'columna1', hasta: 'cuello', radio: 0.15, padre: 'cadera' },
  { hueso: 'cuello', hasta: 'cabeza', radio: 0.1, padre: 'columna1' },
  { hueso: 'brazo_d', hasta: 'antebrazo_d', radio: 0.05, padre: 'columna1' },
  { hueso: 'antebrazo_d', hasta: 'mano_d', radio: 0.045, padre: 'brazo_d' },
  { hueso: 'brazo_i', hasta: 'antebrazo_i', radio: 0.05, padre: 'columna1' },
  { hueso: 'antebrazo_i', hasta: 'mano_i', radio: 0.045, padre: 'brazo_i' },
  { hueso: 'muslo_d', hasta: 'pierna_d', radio: 0.07, padre: 'cadera' },
  { hueso: 'pierna_d', hasta: 'pie_d', radio: 0.055, padre: 'muslo_d' },
  { hueso: 'muslo_i', hasta: 'pierna_i', radio: 0.07, padre: 'cadera' },
  { hueso: 'pierna_i', hasta: 'pie_i', radio: 0.055, padre: 'muslo_i' },
];
// Orden de escritura: de la raíz a las puntas (los padres antes que los hijos).
const HUESOS_INTERMEDIOS: NombreHueso[] = ['columna2', 'pecho'];

interface Cuerpo { seg: Segmento; cuerpo: RAPIER.RigidBody; q0: THREE.Quaternion; b0: THREE.Quaternion; offset: THREE.Vector3 }

export class Ragdoll {
  private mundo: RAPIER.World | null = null;
  private cuerpos: Cuerpo[] = [];
  activo = false;

  constructor(private readonly c: Caballero) {}

  activar(impulso: THREE.Vector3): void {
    this.desactivar();
    const c = this.c;
    c.grupo.updateMatrixWorld(true);
    const mundo = (this.mundo = new RAPIER.World({ x: 0, y: -9.81, z: 0 }));
    mundo.timestep = 1 / 60;
    mundo.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.1, 30).setTranslation(0, -0.1, 0).setFriction(0.9));
    const porNombre = new Map<NombreHueso, Cuerpo>();
    for (const seg of SEGMENTOS) {
      const a = c.huesos[seg.hueso].getWorldPosition(new THREE.Vector3());
      const b = c.huesos[seg.hasta].getWorldPosition(new THREE.Vector3());
      const eje = b.clone().sub(a);
      const largo = Math.max(0.05, eje.length());
      const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), eje.normalize());
      const centro = a.clone().add(b).multiplyScalar(0.5);
      const rb = mundo.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(centro.x, centro.y, centro.z).setRotation(q0).setLinearDamping(0.4).setAngularDamping(1.2).setCcdEnabled(true),
      );
      // Grupo 2: no chocan entre ellas; sí con el suelo (grupo 1).
      mundo.createCollider(
        RAPIER.ColliderDesc.capsule(Math.max(0.01, largo / 2 - seg.radio * 0.5), seg.radio).setDensity(seg.hueso === 'cadera' || seg.hueso === 'columna1' ? 1100 : 900).setFriction(0.8).setCollisionGroups(0x00020001),
        rb,
      );
      const b0 = c.huesos[seg.hueso].getWorldQuaternion(new THREE.Quaternion());
      // Desde el centro del cuerpo físico hasta el origen del hueso, en el marco del cuerpo.
      const offset = a.clone().sub(centro).applyQuaternion(q0.clone().invert());
      const cuerpo: Cuerpo = { seg, cuerpo: rb, q0, b0, offset };
      this.cuerpos.push(cuerpo);
      porNombre.set(seg.hueso, cuerpo);
      rb.applyImpulse({ x: impulso.x * (seg.hueso.startsWith('columna') ? 1.4 : 0.5), y: impulso.y, z: impulso.z * (seg.hueso.startsWith('columna') ? 1.4 : 0.5) }, true);
    }
    // Articulaciones esféricas en el origen de cada hueso hijo.
    for (const cu of this.cuerpos) {
      if (!cu.seg.padre) continue;
      const padre = porNombre.get(cu.seg.padre)!;
      const ancla = c.huesos[cu.seg.hueso].getWorldPosition(new THREE.Vector3());
      const enHijo = this.aLocal(cu.cuerpo, ancla);
      const enPadre = this.aLocal(padre.cuerpo, ancla);
      mundo.createImpulseJoint(RAPIER.JointData.spherical(enPadre, enHijo), padre.cuerpo, cu.cuerpo, true);
    }
    this.activo = true;
  }

  private aLocal(rb: RAPIER.RigidBody, p: THREE.Vector3): RAPIER.Vector {
    const t = rb.translation(), r = rb.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w).invert();
    const v = p.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(q);
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Avanza la física y escribe la pose en los huesos. */
  actualizar(dt: number): void {
    if (!this.mundo || !this.activo) return;
    this.mundo.timestep = Math.min(1 / 30, dt);
    this.mundo.step();
    const c = this.c;
    const qp = new THREE.Quaternion();
    for (const cu of this.cuerpos) {
      const r = cu.cuerpo.rotation();
      const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      // Rotación del hueso = rotación acumulada del cuerpo físico aplicada a su rotación inicial.
      const mundoHueso = q.clone().multiply(cu.q0.clone().invert()).multiply(cu.b0);
      const hueso = c.huesos[cu.seg.hueso];
      if (hueso.parent) hueso.parent.getWorldQuaternion(qp).invert();
      else qp.identity();
      hueso.quaternion.copy(qp.multiply(mundoHueso));
      if (cu.seg.hueso === 'cadera') {
        const t = cu.cuerpo.translation();
        const origen = new THREE.Vector3(t.x, t.y, t.z).add(cu.offset.clone().applyQuaternion(q));
        hueso.parent!.worldToLocal(origen);
        hueso.position.copy(origen);
      }
      hueso.updateMatrixWorld(true);
      // Los huesos intermedios de la columna siguen rectos: antes de escribir los hijos del pecho.
      if (cu.seg.hueso === 'columna1') {
        for (const n of HUESOS_INTERMEDIOS) c.huesos[n].quaternion.identity();
        hueso.updateMatrixWorld(true);
      }
    }
    c.grupo.updateMatrixWorld(true);
  }

  desactivar(): void {
    this.mundo?.free();
    this.mundo = null;
    this.cuerpos = [];
    this.activo = false;
  }
}
