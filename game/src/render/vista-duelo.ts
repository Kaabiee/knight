import * as THREE from 'three/webgpu';
import type { Vec3 } from '../core/eventos.ts';
import { difAngulo, lerp, lerpV, localAMundo } from '../core/matematica.ts';
import { zonasMundo, type Luchador } from '../combat/luchador.ts';
import { LIZA, type Duelo } from '../modes/duelo.ts';
import { Caballero } from '../characters/caballero.ts';
import { definicionDeClave } from '../characters/equipo.ts';
import { Animador } from '../animation/animador.ts';
import { Ragdoll } from '../animation/ragdoll.ts';
import type { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import type { PiezaCargada } from '../characters/cargar-armadura.ts';
import { asegurarAtributosHorneado, crearMaterialArena } from './materiales.ts';

const ARRIBA = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

function aV(v: Vec3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(v.x, v.y, v.z);
}

/** Coloca un cilindro de altura 1 (eje Y) entre dos puntos. */
function _entre(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, grosor = 1): void {
  tmpA.subVectors(b, a);
  const largo = tmpA.length();
  m.position.copy(a).addScaledVector(tmpA, 0.5);
  m.quaternion.setFromUnitVectors(ARRIBA, tmpA.normalize());
  m.scale.set(grosor, largo, grosor);
}

interface Maniqui {
  caballero: Caballero;
  animador: Animador;
  ragdoll: Ragdoll;
  ultimoGolpe: THREE.Vector3;
  espada: THREE.Group;
  destello: number;
  caida: number;
}

export interface RecursosVista { mats: MaterialesArmadura; bacinete: PiezaCargada | null }

/**
 * Dibujo del duelo en gris: maniquíes, espadas y la liza. Lee la simulación y la interpola
 * entre el paso anterior y el actual; nunca la modifica.
 */
export class VistaDuelo {
  readonly grupo = new THREE.Group();
  private maniquis: Maniqui[] = [];
  private depuracion = new THREE.Group();
  private hitboxes: THREE.Mesh[][] = [[], []];
  private estelas: { linea: THREE.Line; puntos: Vec3[]; atr: THREE.BufferAttribute }[] = [];
  private matGolpe = new THREE.MeshBasicMaterial({ color: 0xff3b30, wireframe: true });
  private matZona = new THREE.MeshBasicMaterial({ color: 0x55ff88, wireframe: true, transparent: true, opacity: 0.45 });
  verDepuracion = false;
  ocultarCabezaDe = -1;

  constructor(escena: THREE.Scene, private duelo: Duelo, private readonly recursos: RecursosVista) {
    escena.add(this.grupo);
    this.construirLiza();
    this.maniquis = duelo.luchadores.map((l, i) => this.construirManiqui(l, i === 0 ? 0x24457a : 0x7a2424));
    this.construirDepuracion();
    escena.add(this.depuracion);
    this.depuracion.visible = false;
  }

  cambiarDuelo(d: Duelo): void {
    this.duelo = d;
    // Se rehacen los caballeros: la armadura puede haber cambiado en el menú.
    for (const m of this.maniquis) {
      this.grupo.remove(m.caballero.grupo, m.espada);
      m.ragdoll.desactivar();
      m.caballero.malla.geometry.dispose();
    }
    this.maniquis = d.luchadores.map((l, i) => this.construirManiqui(l, i === 0 ? 0x24457a : 0x7a2424));
  }

  private construirLiza(): void {
    // El ruedo lo pone la Gran Liza (F4); aquí, la arena algo más clara dentro de la liza para leer los límites.
    const geoInterior = new THREE.CircleGeometry(1, 96);
    geoInterior.scale(LIZA.semiEjeX, LIZA.semiEjeZ, 1);
    const interior = new THREE.Mesh(asegurarAtributosHorneado(geoInterior), crearMaterialArena(new THREE.Color(0.52, 0.42, 0.29)));
    interior.material.transparent = true;
    interior.material.opacity = 0.55;
    interior.material.depthWrite = false;
    interior.rotation.x = -Math.PI / 2;
    interior.position.y = 0.005;
    interior.receiveShadow = true;
    this.grupo.add(interior);

    const madera = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.8 });
    const n = LIZA.postes;
    const postes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, LIZA.alto + 0.15, 0.12), madera, n);
    const travesanos = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.06), madera, n * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2, t1 = ((i + 1) / n) * Math.PI * 2;
      const x0 = LIZA.semiEjeX * Math.cos(t0), z0 = LIZA.semiEjeZ * Math.sin(t0);
      const x1 = LIZA.semiEjeX * Math.cos(t1), z1 = LIZA.semiEjeZ * Math.sin(t1);
      m.makeTranslation(x0, (LIZA.alto + 0.15) / 2, z0);
      postes.setMatrixAt(i, m);
      const largo = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(z1 - z0, x1 - x0);
      for (let k = 0; k < 2; k++) {
        const q = new THREE.Quaternion().setFromAxisAngle(ARRIBA, -ang);
        m.compose(new THREE.Vector3((x0 + x1) / 2, k === 0 ? 0.55 : LIZA.alto, (z0 + z1) / 2), q, new THREE.Vector3(largo, 1, 1));
        travesanos.setMatrixAt(i * 2 + k, m);
      }
    }
    postes.castShadow = travesanos.castShadow = true;
    postes.receiveShadow = travesanos.receiveShadow = true;
    this.grupo.add(postes, travesanos);
  }

  private construirManiqui(l: Luchador, color: number): Maniqui {
    // (el color de equipo queda para los modos por equipos de F7; ahora distingue la heráldica)
    void color;
    const cfg = this.duelo.config.luchadores[l.id]!;
    const caballero = new Caballero({ definicion: cfg.definicion ?? definicionDeClave(cfg.armadura), bacinete: this.recursos.bacinete });
    this.grupo.add(caballero.grupo);
    const oscuro = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.7, metalness: 0.2 });
    const sombra = (o: THREE.Mesh) => ((o.castShadow = true), (o.receiveShadow = true), o);
    // Espada: la hoja va a lo largo de +Y desde el mango.
    const espada = new THREE.Group();
    const acero = this.recursos.mats.obtener('acero');
    const L = l.arma.largoHoja;
    const geoHoja = new THREE.CylinderGeometry(0.004, 0.022, L, 4, 1);
    geoHoja.scale(1, 1, 0.22);
    geoHoja.rotateY(Math.PI / 4);
    const hoja = sombra(new THREE.Mesh(asegurarAtributosHorneado(geoHoja), acero));
    hoja.position.y = 0.06 + L / 2;
    const cruz = sombra(new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(0.24, 0.018, 0.02)), acero));
    cruz.position.y = 0.05;
    const empunadura = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, l.arma.largoMango, 8), oscuro));
    empunadura.position.y = 0.05 - l.arma.largoMango / 2;
    const pomo = sombra(new THREE.Mesh(asegurarAtributosHorneado(new THREE.SphereGeometry(0.028, 12, 8)), acero));
    pomo.position.y = 0.05 - l.arma.largoMango;
    espada.add(hoja, cruz, empunadura, pomo);
    this.grupo.add(espada);
    return { caballero, animador: new Animador(caballero), ragdoll: new Ragdoll(caballero), ultimoGolpe: new THREE.Vector3(0, 0, 1), espada, destello: 0, caida: 0 };
  }

  /** Empujón visual al recibir un golpe, desde la posición del atacante. */
  reaccionar(id: number, desde: Vec3, fuerte: boolean): void {
    const m = this.maniquis[id], l = this.duelo.luchadores[id];
    if (!m || !l) return;
    const dx = l.pos.x - desde.x, dz = l.pos.z - desde.z;
    const n = Math.hypot(dx, dz) || 1;
    // Al marco del luchador: x derecha, z adelante.
    const x = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / n;
    const z = (-dx * Math.sin(l.yaw) - dz * Math.cos(l.yaw)) / n;
    m.animador.golpear({ x, z }, fuerte ? 1 : 0.5);
    m.ultimoGolpe.set(dx / n, 0, dz / n);
  }

  /** Posición de los ojos del luchador (para la cámara en primera persona). */
  ojos(id: number): Vec3 {
    const m = this.maniquis[id]!;
    const p = m.caballero.huesos.cabeza.getWorldPosition(new THREE.Vector3());
    const yaw = this.duelo.luchadores[id]!.yaw;
    return { x: p.x - Math.sin(yaw) * 0.09, y: p.y + 0.07, z: p.z - Math.cos(yaw) * 0.09 };
  }

  private construirDepuracion(): void {
    const geoCaps = new THREE.CapsuleGeometry(1, 1, 3, 8);
    for (let i = 0; i < 2; i++) {
      const n = zonasMundo({ x: 0, y: 0, z: 0 }, 0, this.duelo.luchadores[i]!.pose).length;
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(geoCaps, this.matZona);
        this.hitboxes[i]!.push(m);
        this.depuracion.add(m);
      }
      const N = 48;
      const atr = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', atr);
      const linea = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: i === 0 ? 0x66b3ff : 0xff6666 }));
      linea.frustumCulled = false;
      this.estelas.push({ linea, puntos: [], atr });
      this.depuracion.add(linea);
    }
  }

  destellar(id: number): void {
    const m = this.maniquis[id];
    if (m) m.destello = 1;
  }

  /** Posición interpolada (para cámaras y sonido). */
  posicion(id: number, alfa: number): Vec3 {
    const l = this.duelo.luchadores[id]!;
    return lerpV(l.prevPos, l.pos, alfa);
  }
  yaw(id: number, alfa: number): number {
    const l = this.duelo.luchadores[id]!;
    return l.prevYaw + difAngulo(l.prevYaw, l.yaw) * alfa;
  }

  actualizar(alfa: number, dt: number): void {
    this.duelo.luchadores.forEach((l, i) => this.actualizarManiqui(l, this.maniquis[i]!, alfa, dt, i));
    this.depuracion.visible = this.verDepuracion;
    if (this.verDepuracion) this.actualizarDepuracion(alfa);
  }

  private actualizarManiqui(l: Luchador, m: Maniqui, alfa: number, dt: number, i: number): void {
    const pos = lerpV(l.prevPos, l.pos, alfa);
    const yaw = l.prevYaw + difAngulo(l.prevYaw, l.yaw) * alfa;
    m.caida = lerp(m.caida, l.estado === 'caido' ? 1 : 0, 1 - Math.exp(-dt * 4));

    // Espada en el mundo, interpolada; al caer se suelta al suelo.
    const mango = lerpV(l.hojaPrev.mango, l.hoja.mango, alfa);
    const punta = lerpV(l.hojaPrev.punta, l.hoja.punta, alfa);
    if (m.caida > 0.01) {
      const suelo = localAMundo(pos, yaw, { x: 0.5, y: 0.02, z: 0.4 });
      const sueloPunta = localAMundo(pos, yaw, { x: 0.6, y: 0.02, z: 1.4 });
      const k = Math.min(1, m.caida * 1.4);
      mango.x = lerp(mango.x, suelo.x, k); mango.y = lerp(mango.y, suelo.y, k); mango.z = lerp(mango.z, suelo.z, k);
      punta.x = lerp(punta.x, sueloPunta.x, k); punta.y = lerp(punta.y, sueloPunta.y, k); punta.z = lerp(punta.z, sueloPunta.z, k);
    }
    aV(mango, tmpA);
    aV(punta, tmpB);
    const dir = tmpB.clone().sub(tmpA).normalize();
    m.espada.position.copy(tmpA).addScaledVector(dir, -0.06);
    m.espada.quaternion.copy(tmpQ.setFromUnitVectors(ARRIBA, dir));

    // Velocidad en el marco del luchador, para la locomoción.
    const vx = (l.pos.x - l.prevPos.x) * 60, vz = (l.pos.z - l.prevPos.z) * 60;
    const velLocal = { x: vx * Math.cos(yaw) - vz * Math.sin(yaw), z: -vx * Math.sin(yaw) - vz * Math.cos(yaw) };
    const rival = this.duelo.luchadores[1 - i]!;
    const rp = lerpV(rival.prevPos, rival.pos, alfa);
    // Al caer manda la física (ragdoll); al empezar otro asalto vuelve la animación.
    if (l.estado === 'caido') {
      if (!m.ragdoll.activo) m.ragdoll.activar(m.ultimoGolpe.clone().multiplyScalar(45).add(new THREE.Vector3(0, 8, 0)));
      m.ragdoll.actualizar(dt);
      m.destello = Math.max(0, m.destello - dt * 6);
      m.caballero.destellar(m.destello);
      return;
    }
    if (m.ragdoll.activo) m.ragdoll.desactivar();
    m.animador.actualizar({
      pos: new THREE.Vector3(pos.x, 0, pos.z), yaw, velLocal, estado: l.estado, t: l.t,
      cruz: tmpA.clone(), punta: tmpB.clone(), patada: this.duelo.extensionPatadaRender(l),
      mirar: new THREE.Vector3(rp.x, 1.66, rp.z), caida: 0, primeraPersona: this.ocultarCabezaDe === i,
    }, dt);

    m.destello = Math.max(0, m.destello - dt * 6);
    m.caballero.destellar(m.destello);
  }

  private actualizarDepuracion(alfa: number): void {
    this.duelo.luchadores.forEach((l, i) => {
      const pos = lerpV(l.prevPos, l.pos, alfa);
      const yaw = l.prevYaw + difAngulo(l.prevYaw, l.yaw) * alfa;
      const zonas = zonasMundo(pos, yaw, l.pose, this.duelo.extensionPatadaRender(l));
      zonas.forEach((z, k) => {
        const m = this.hitboxes[i]![k]!;
        aV(z.a, tmpA);
        aV(z.b, tmpB);
        const largo = tmpA.distanceTo(tmpB);
        m.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(ARRIBA, tmpB.clone().sub(tmpA).normalize());
        // CapsuleGeometry(1, 1) mide 3 de alto (tramo 1 + dos tapas de radio 1).
        m.scale.set(z.r, (largo + 2 * z.r) / 3, z.r);
        m.material = l.estado === 'tambaleo' || l.estado === 'aturdido' ? this.matGolpe : this.matZona;
      });
      const e = this.estelas[i]!;
      e.puntos.push(lerpV(l.hojaPrev.punta, l.hoja.punta, alfa));
      const N = e.atr.count;
      if (e.puntos.length > N) e.puntos.shift();
      for (let k = 0; k < N; k++) {
        const p = e.puntos[Math.min(k, e.puntos.length - 1)] ?? { x: 0, y: 0, z: 0 };
        e.atr.setXYZ(k, p.x, p.y, p.z);
      }
      e.atr.needsUpdate = true;
      (e.linea.material as THREE.LineBasicMaterial).color.set(l.estado === 'golpe' ? 0xffee55 : i === 0 ? 0x66b3ff : 0xff6666);
    });
  }
}
