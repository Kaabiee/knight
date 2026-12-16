import * as THREE from 'three/webgpu';
import type { Vec3 } from '../core/eventos.ts';

export type ModoCamara = 'primera' | 'tercera' | 'libre' | 'espectador' | 'cine';

/**
 * Cámaras de primera y tercera persona (sección 10.10), libre (depuración) y de espectador.
 * Las mecánicas no cambian con la cámara: solo cambia el punto de vista.
 */
export class Camaras {
  readonly camara: THREE.PerspectiveCamera;
  modo: ModoCamara = 'tercera';
  hombro = 1;
  fovPrimera = 82;
  fovTercera = 62;
  sacudidas = true;
  /** Distancia de la tercera persona (más lejos en los modos por equipos, para ver a los aliados). */
  distancia = 2.7;
  private cineAng = 0;
  private sacudida = 0;
  private libre = { pos: new THREE.Vector3(0, 6, 12), yaw: 0, pitch: -0.4 };
  private suaveHombro = 1;
  private espectadorAng = 0;

  constructor(aspecto: number) {
    this.camara = new THREE.PerspectiveCamera(this.fovTercera, aspecto, 0.04, 400);
  }

  /** Empieza un plano de cine (remate). */
  empezarCine(): void {
    this.cineAng = 0;
    this.modo = 'cine';
  }

  sacudir(fuerza: number): void {
    if (this.sacudidas) this.sacudida = Math.min(1, this.sacudida + fuerza);
  }

  /** Mueve la cámara libre con WASD y el ratón (yaw/pitch de la entrada). */
  moverLibre(dt: number, eje: { x: number; z: number }, subir: number, yaw: number, pitch: number, rapido: boolean): void {
    this.libre.yaw = yaw;
    this.libre.pitch = pitch;
    const v = (rapido ? 14 : 5) * dt;
    const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.libre.pos.addScaledVector(f, eje.z * v).addScaledVector(r, eje.x * v);
    this.libre.pos.y += subir * v;
  }

  actualizar(dt: number, pos: Vec3, yaw: number, pitch: number, objetivo?: Vec3, ojos?: Vec3): void {
    const c = this.camara;
    this.suaveHombro += (this.hombro - this.suaveHombro) * (1 - Math.exp(-dt * 10));
    if (this.modo === 'primera') {
      c.fov = this.fovPrimera;
      // Cabeza estabilizada: sin balanceo, siguiendo la posición interpolada.
      const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      // Ojos del esqueleto animado (estabilizados en altura) o, si no hay, una altura fija.
      if (ojos) c.position.set(ojos.x, 1.62 + (ojos.y - 1.62) * 0.35, ojos.z);
      else c.position.set(pos.x + f.x * 0.12, 1.64, pos.z + f.z * 0.12);
      c.rotation.set(pitch, yaw, 0, 'YXZ');
    } else if (this.modo === 'tercera') {
      c.fov = this.fovTercera;
      const dist = this.distancia;
      const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const derecha = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const centro = new THREE.Vector3(pos.x, 1.7, pos.z);
      c.position.copy(centro).addScaledVector(dir, -dist).addScaledVector(derecha, 1.05 * this.suaveHombro);
      c.position.y = Math.max(0.35, c.position.y + 0.15);
      // Converge a unos 2 m por delante: el rival queda en el centro y tu caballero, a un lado.
      c.lookAt(centro.x + dir.x * 2.2, centro.y + dir.y * 2.2 - 0.15, centro.z + dir.z * 2.2);
    } else if (this.modo === 'cine') {
      // Remate (provisional): cámara baja que gira despacio alrededor de los dos, con teleobjetivo.
      c.fov = 34;
      this.cineAng += dt * 0.35;
      const o = objetivo ?? pos;
      const cx = (pos.x + o.x) / 2, cz = (pos.z + o.z) / 2;
      const base = Math.atan2(o.z - pos.z, o.x - pos.x) + Math.PI / 2;
      const r = 3.6;
      c.position.set(cx + Math.cos(base + this.cineAng) * r, 0.75, cz + Math.sin(base + this.cineAng) * r);
      c.lookAt(cx, 1.0, cz);
    } else if (this.modo === 'libre') {
      c.fov = 70;
      c.position.copy(this.libre.pos);
      c.rotation.set(this.libre.pitch, this.libre.yaw, 0, 'YXZ');
    } else {
      // Espectador: gira despacio alrededor de los dos luchadores.
      c.fov = 50;
      this.espectadorAng += dt * 0.12;
      const o = objetivo ?? pos;
      const cx = (pos.x + o.x) / 2, cz = (pos.z + o.z) / 2;
      const sep = Math.hypot(pos.x - o.x, pos.z - o.z);
      const r = 5 + sep * 0.9;
      c.position.set(cx + Math.cos(this.espectadorAng) * r, 2.4 + sep * 0.15, cz + Math.sin(this.espectadorAng) * r);
      c.lookAt(cx, 1.1, cz);
    }
    if (this.sacudida > 0) {
      const a = this.sacudida * this.sacudida * 0.035;
      c.rotation.x += (Math.random() - 0.5) * a;
      c.rotation.y += (Math.random() - 0.5) * a;
      c.rotation.z += (Math.random() - 0.5) * a * 0.6;
      this.sacudida = Math.max(0, this.sacudida - dt * 4);
    }
    c.updateProjectionMatrix();
  }
}
