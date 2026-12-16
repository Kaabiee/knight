import * as THREE from 'three/webgpu';
import type { Caballero } from '../characters/caballero.ts';
import type { NombreHueso } from '../characters/cuerpo.ts';
import { dosHuesos, apuntar, Muelle } from './ik.ts';

/** Lo que el animador necesita saber del luchador en este cuadro (ya interpolado). */
export interface EstadoAnimacion {
  pos: THREE.Vector3; // pies, mundo
  yaw: number;
  /** Velocidad en el marco del luchador (x derecha, z adelante), m/s. */
  velLocal: { x: number; z: number };
  estado: string;
  t: number;
  /** Arma en el mundo: cruz y punta. */
  cruz: THREE.Vector3;
  punta: THREE.Vector3;
  patada: number; // 0–1
  mirar: THREE.Vector3 | null; // cabeza del rival
  caida: number; // 0–1
  primeraPersona: boolean;
  /** Clase del arma en la mano (una_mano, dos_manos, asta, daga, punos): decide dónde van las manos. */
  clase?: string;
  agarre?: string;
  /** Lleva escudo embrazado en el brazo izquierdo. */
  escudo?: boolean;
  bloqueando?: boolean;
  /** Rendido: hinca la rodilla y baja el arma. */
  rendido?: boolean;
}

const tmp = new THREE.Vector3();

/**
 * Animación procedural (F3), sin clips: locomoción en 8 direcciones por fases de paso con IK de pies,
 * las dos manos en la empuñadura con IK de brazos, torso que acompaña al golpe, cabeza que sigue al
 * rival, respiración y reacciones a los golpes con muelles. Todo se calcula a partir del estado de la
 * simulación, así que nunca se desincroniza con los tiempos del combate de F1.
 */
export class Animador {
  private fase = 0;
  private velSuave = new THREE.Vector2();
  private respiracion = Math.random() * 10;
  private reaccionX = new Muelle(90, 12);
  private reaccionZ = new Muelle(90, 12);
  private giroTorso = new Muelle(60, 15);
  private inclinacion = new Muelle(70, 16);
  private agacharse = new Muelle(50, 14);

  constructor(private readonly c: Caballero) {}

  /** Empujón visual al recibir un golpe: `dirLocal` x derecha, z adelante (hacia donde se empuja). */
  golpear(dirLocal: { x: number; z: number }, fuerza: number): void {
    this.reaccionX.impulso(dirLocal.x * fuerza * 6);
    this.reaccionZ.impulso(-dirLocal.z * fuerza * 6);
  }

  actualizar(e: EstadoAnimacion, dt: number): void {
    const c = this.c, h = c.huesos, r = c.reposo;
    const s = c.proporciones.altura / 1.78;
    // 1. Pose de reposo.
    for (const n of Object.keys(h) as NombreHueso[]) {
      h[n].quaternion.identity();
      h[n].scale.setScalar(1);
    }
    h.cadera.position.copy(r.cadera).sub(r.raiz);
    c.grupo.position.copy(e.pos);
    c.grupo.rotation.set(0, e.yaw, 0, 'YXZ');

    // 2. Locomoción: fase del paso según la velocidad.
    this.velSuave.lerp(new THREE.Vector2(e.velLocal.x, e.velLocal.z), 1 - Math.exp(-dt * 10));
    const v = this.velSuave.length();
    const zancada = v > 3.6 ? 1.5 : 1.05;
    this.fase = (this.fase + (v / zancada) * dt * Math.PI * 2) % (Math.PI * 2);
    const mov = v > 0.08 ? this.velSuave.clone().normalize() : new THREE.Vector2(0, 0);
    const amp = Math.min(1, v / 1.2);

    // 3. Postura de combate: rodillas un poco flexionadas, peso bajo.
    const guardia = e.estado === 'caido' ? 0 : 1;
    const bajar = this.agacharse.actualizar(0.045 * guardia + (e.estado === 'golpe' ? 0.03 : 0) + (v > 3.6 ? 0.02 : 0) + (e.rendido ? 0.36 : 0), dt);
    const bote = Math.abs(Math.sin(this.fase)) * 0.022 * amp;
    h.cadera.position.y -= (bajar + bote) * s;

    // 4. Torso: gira con el arma, se inclina al golpear, se echa atrás al tambalearse.
    const cruzLocal = c.grupo.worldToLocal(tmp.copy(e.cruz));
    const az = Math.atan2(cruzLocal.x, -cruzLocal.z);
    const giro = this.giroTorso.actualizar(THREE.MathUtils.clamp(-az * 0.45, -0.7, 0.7), dt);
    let incl = 0.06;
    if (e.estado === 'golpe') incl = 0.2;
    if (e.estado === 'preparacion') incl = -0.02;
    if (e.estado === 'tambaleo' || e.estado === 'aturdido') incl = -0.25;
    if (v > 3.6) incl += 0.12;
    if (e.rendido) incl = 0.45;
    const inclinacion = this.inclinacion.actualizar(incl, dt);
    const rx = this.reaccionX.actualizar(0, dt), rz = this.reaccionZ.actualizar(0, dt);
    this.respiracion += dt;
    const resp = Math.sin(this.respiracion * Math.PI * 2 * 0.28) * 0.018;
    const eul = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    h.columna1.quaternion.copy(eul(-inclinacion * 0.5 + rz * 0.5, giro * 0.3, rx * 0.4));
    h.columna2.quaternion.copy(eul(-inclinacion * 0.3 + rz * 0.3, giro * 0.35, rx * 0.3));
    h.pecho.quaternion.copy(eul(-inclinacion * 0.2 - resp, giro * 0.35, rx * 0.3));
    // Balanceo de cadera al andar.
    h.cadera.quaternion.copy(eul(0, Math.sin(this.fase) * 0.12 * amp * mov.y, Math.sin(this.fase) * 0.04 * amp));
    c.grupo.updateMatrixWorld(true);

    // 5. Cabeza hacia el rival (con límites).
    if (e.mirar && e.estado !== 'caido') {
      const cabezaPos = h.cabeza.getWorldPosition(new THREE.Vector3());
      const delante = cabezaPos.clone().add(new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)));
      const objetivo = e.mirar.clone();
      apuntar(h.cuello, delante, objetivo, 0.35);
      apuntar(h.cabeza, h.cabeza.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw))), objetivo, 0.5);
    }

    // 6. Brazos según la clase del arma: las dos manos en el puño (dos manos), a lo largo del asta,
    // o la derecha en el arma y la izquierda con el escudo (una mano y daga).
    const dir = tmp.subVectors(e.punta, e.cruz).normalize().clone();
    const mano = e.cruz.clone().addScaledVector(dir, -0.06);
    const manoD = mano.clone().addScaledVector(dir, 0.015);
    let manoI = e.cruz.clone().addScaledVector(dir, -0.15);
    const clase = e.clase ?? 'dos_manos';
    const local = (x: number, y: number, z: number) => c.grupo.localToWorld(new THREE.Vector3(x * s, y * s, z * s));
    if (clase === 'dos_manos') {
      if (e.agarre === 'media') manoI = mano.clone().addScaledVector(dir, 0.34);
      else if (e.agarre === 'pomo') manoI = mano.clone().addScaledVector(dir, -0.16);
    } else if (clase === 'asta') {
      manoI = mano.clone().addScaledVector(dir, -0.48);
    } else if (e.escudo) {
      // Escudo en guardia delante del costado izquierdo; al bloquear, alto y de frente.
      manoI = e.bloqueando ? local(-0.12, 1.38, -0.42) : local(-0.26, 1.12, -0.3);
    } else if (clase === 'punos') {
      manoI = local(-0.18, 1.3, -0.32);
    } else {
      // Sin escudo, la izquierda queda delante del pecho, lista para agarrar o protegerse.
      manoI = local(-0.22, 1.08, -0.2);
    }
    const lado = new THREE.Vector3(Math.cos(e.yaw), 0, -Math.sin(e.yaw));
    const atras = new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    for (const [l, mano, sg] of [['d', manoD, 1], ['i', manoI, -1]] as const) {
      const hombro = h[`brazo_${l}`].getWorldPosition(new THREE.Vector3());
      const polo = hombro.clone().addScaledVector(lado, sg * 0.35).add(new THREE.Vector3(0, -0.5, 0)).addScaledVector(atras, 0.25);
      // El objetivo es la muñeca: la mano llega al punto de agarre.
      const munneca = mano.clone().addScaledVector(mano.clone().sub(hombro).normalize(), -0.07 * s);
      dosHuesos(h[`brazo_${l}`], h[`antebrazo_${l}`], h[`mano_${l}`], munneca, polo);
      apuntar(h[`mano_${l}`], h[`mano_${l}`].getWorldPosition(new THREE.Vector3()).add(h[`mano_${l}`].getWorldPosition(new THREE.Vector3()).sub(h[`antebrazo_${l}`].getWorldPosition(new THREE.Vector3()))), mano, 1);
    }

    // 7. Piernas: postura de esgrima (izquierda delante) que se abre en pasos al moverse.
    for (const [l, sg, desfase] of [['d', 1, 0], ['i', -1, Math.PI]] as const) {
      const f = this.fase + desfase;
      const base = new THREE.Vector3(sg * (0.13 - 0.03 * amp), 0, sg * 0.15 * (1 - amp));
      const avance = Math.sin(f) * zancada * 0.32 * amp;
      const alzado = Math.max(0, Math.cos(f)) * 0.11 * amp;
      let pie = new THREE.Vector3(base.x + mov.x * avance, alzado, base.z - mov.y * avance);
      // Al moverse de lado los pies no se cruzan: cada uno se queda en su mitad.
      pie.x = sg > 0 ? Math.max(0.05, pie.x) : Math.min(-0.05, pie.x);
      if (l === 'd' && e.patada > 0) {
        pie = pie.lerp(new THREE.Vector3(0.1, 0.62, -0.62), e.patada);
      }
      const tobillo = c.grupo.localToWorld(pie.clone().add(new THREE.Vector3(0, r[`pie_${l}`].y, 0)));
      const rodillaPolo = c.grupo.localToWorld(new THREE.Vector3(sg * 0.12, 0.5, -0.6));
      dosHuesos(h[`muslo_${l}`], h[`pierna_${l}`], h[`pie_${l}`], tobillo, rodillaPolo);
      // El pie queda plano mirando hacia delante.
      const pieH = h[`pie_${l}`];
      const pw = pieH.getWorldPosition(new THREE.Vector3());
      const puntaActual = h[`punta_${l}`].getWorldPosition(new THREE.Vector3());
      const puntaDeseada = c.grupo.localToWorld(pie.clone().add(new THREE.Vector3(0, r[`punta_${l}`].y, -0.16)));
      void pw;
      apuntar(pieH, puntaActual, l === 'd' && e.patada > 0.3 ? puntaActual : puntaDeseada, 1);
    }

    // 8. Caída: hasta que llegue el ragdoll, se tumba hacia atrás con las rodillas dobladas.
    if (e.caida > 0) {
      c.grupo.rotation.set(e.caida * (Math.PI / 2 - 0.12), e.yaw, 0, 'YXZ');
      c.grupo.position.y += e.caida * 0.12;
    }
    h.cabeza.scale.setScalar(e.primeraPersona ? 0.001 : 1);
    c.grupo.updateMatrixWorld(true);
  }
}
