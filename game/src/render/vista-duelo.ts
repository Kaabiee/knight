import * as THREE from 'three/webgpu';
import type { Vec3 } from '../core/eventos.ts';
import { difAngulo, lerp, lerpV, localAMundo } from '../core/matematica.ts';
import { zonasMundo, type Luchador } from '../combat/luchador.ts';
import { HOMBRO } from '../combat/poses.ts';
import { LIZA, type Duelo } from '../modes/duelo.ts';

const ARRIBA = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

function aV(v: Vec3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(v.x, v.y, v.z);
}

/** Coloca un cilindro de altura 1 (eje Y) entre dos puntos. */
function entre(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, grosor = 1): void {
  tmpA.subVectors(b, a);
  const largo = tmpA.length();
  m.position.copy(a).addScaledVector(tmpA, 0.5);
  m.quaternion.setFromUnitVectors(ARRIBA, tmpA.normalize());
  m.scale.set(grosor, largo, grosor);
}

interface Maniqui {
  grupo: THREE.Group;
  cuerpo: THREE.Group;
  cabeza: THREE.Mesh;
  piernaDer: THREE.Group;
  brazos: [THREE.Mesh, THREE.Mesh];
  espada: THREE.Group;
  materialTabardo: THREE.MeshStandardMaterial;
  colorBase: THREE.Color;
  destello: number;
  caida: number;
}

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

  constructor(escena: THREE.Scene, private duelo: Duelo) {
    escena.add(this.grupo);
    this.construirLiza();
    this.maniquis = duelo.luchadores.map((l, i) => this.construirManiqui(l, i === 0 ? 0x2f5f9e : 0x9e2f2f));
    this.construirDepuracion();
    escena.add(this.depuracion);
    this.depuracion.visible = false;
  }

  cambiarDuelo(d: Duelo): void {
    this.duelo = d;
    for (const m of this.maniquis) m.caida = 0;
  }

  private construirLiza(): void {
    const arena = new THREE.Mesh(new THREE.CircleGeometry(40, 96), new THREE.MeshStandardMaterial({ color: 0x9a8a6e, roughness: 0.95 }));
    arena.rotation.x = -Math.PI / 2;
    arena.receiveShadow = true;
    this.grupo.add(arena);
    // Arena más clara dentro de la liza para leer bien los límites.
    const interior = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ color: 0xb3a283, roughness: 0.97 }));
    interior.scale.set(LIZA.semiEjeX, LIZA.semiEjeZ, 1);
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
    const gris = new THREE.MeshStandardMaterial({ color: 0x8d9096, roughness: 0.55, metalness: 0.35 });
    const oscuro = new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.7, metalness: 0.2 });
    const tabardo = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    const grupo = new THREE.Group();
    grupo.rotation.order = 'YXZ';
    const cuerpo = new THREE.Group();
    grupo.add(cuerpo);
    const sombra = (o: THREE.Mesh) => ((o.castShadow = true), (o.receiveShadow = true), o);

    const torso = sombra(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 16), gris));
    torso.position.y = 1.16;
    torso.scale.set(1.08, 1, 0.78);
    const tab = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.26, 0.62, 16, 1, true), tabardo));
    tab.position.y = 1.0;
    tab.scale.z = 0.8;
    (tabardo as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const pelvis = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), oscuro));
    pelvis.position.y = 0.88;
    const cabeza = sombra(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.06, 6, 16), gris));
    cabeza.position.y = 1.69;
    const visera = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.018, 0.04), oscuro);
    visera.position.set(0, 0.02, -0.105);
    cabeza.add(visera);
    const hombros = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.2), gris));
    hombros.position.y = 1.4;
    cuerpo.add(torso, tab, pelvis, cabeza, hombros);

    const pierna = () => {
      const g = new THREE.Group();
      const muslo = sombra(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.68, 4, 10), oscuro));
      muslo.position.y = -0.42;
      g.add(muslo);
      g.position.y = 0.86;
      return g;
    };
    const izq = pierna();
    izq.position.x = -0.11;
    const der = pierna();
    der.position.x = 0.11;
    cuerpo.add(izq, der);

    const geoBrazo = new THREE.CylinderGeometry(0.055, 0.045, 1, 10);
    geoBrazo.translate(0, 0, 0);
    const brazos: [THREE.Mesh, THREE.Mesh] = [sombra(new THREE.Mesh(geoBrazo, gris)), sombra(new THREE.Mesh(geoBrazo, gris))];
    this.grupo.add(...brazos);

    // Espada: la hoja va a lo largo de +Y desde el mango.
    const espada = new THREE.Group();
    const acero = new THREE.MeshStandardMaterial({ color: 0xd9dce2, roughness: 0.25, metalness: 1 });
    const L = l.arma.largoHoja;
    const hoja = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.045, L, 0.008), acero));
    hoja.position.y = 0.06 + L / 2;
    const cruz = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.025), oscuro));
    cruz.position.y = 0.05;
    const empunadura = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, l.arma.largoMango, 8), oscuro));
    empunadura.position.y = 0.05 - l.arma.largoMango / 2;
    const pomo = sombra(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), oscuro));
    pomo.position.y = 0.05 - l.arma.largoMango;
    espada.add(hoja, cruz, empunadura, pomo);
    this.grupo.add(espada, grupo);

    return { grupo, cuerpo, cabeza, piernaDer: der, brazos, espada, materialTabardo: tabardo, colorBase: new THREE.Color(color), destello: 0, caida: 0 };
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
    m.grupo.position.set(pos.x, 0, pos.z);
    m.grupo.rotation.y = yaw;
    m.cabeza.visible = this.ocultarCabezaDe !== i;

    // Postura según el estado: inclinarse al tambalearse, caer al perder.
    const objetivoCaida = l.estado === 'caido' ? 1 : 0;
    m.caida = lerp(m.caida, objetivoCaida, 1 - Math.exp(-dt * 4));
    let inclinacion = 0;
    if (l.estado === 'tambaleo' || l.estado === 'aturdido') inclinacion = -0.18 * Math.sin(Math.min(1, l.t / 12) * Math.PI);
    if (l.estado === 'golpe' || l.estado === 'preparacion') inclinacion = l.estado === 'golpe' ? 0.12 : -0.05;
    m.cuerpo.rotation.x = lerp(m.cuerpo.rotation.x, inclinacion, 1 - Math.exp(-dt * 14));
    m.grupo.rotation.x = m.caida * (Math.PI / 2 - 0.1);
    m.grupo.position.y = m.caida * 0.2;

    // Patada: la pierna derecha se extiende hacia delante.
    const ext = this.duelo.extensionPatadaRender(l);
    m.piernaDer.rotation.x = lerp(m.piernaDer.rotation.x, ext * 1.35, 1 - Math.exp(-dt * 30));

    // Espada en coordenadas del mundo, interpolada.
    const mango = lerpV(l.hojaPrev.mango, l.hoja.mango, alfa);
    const punta = lerpV(l.hojaPrev.punta, l.hoja.punta, alfa);
    if (m.caida > 0.01) {
      // Al caer, el arma cae con el cuerpo (simplificado: se suelta al suelo).
      const suelo = localAMundo(pos, yaw, { x: 0.5, y: 0.02, z: 0.4 });
      const sueloPunta = localAMundo(pos, yaw, { x: 0.6, y: 0.02, z: 1.4 });
      mango.x = lerp(mango.x, suelo.x, m.caida); mango.y = lerp(mango.y, suelo.y, m.caida); mango.z = lerp(mango.z, suelo.z, m.caida);
      punta.x = lerp(punta.x, sueloPunta.x, m.caida); punta.y = lerp(punta.y, sueloPunta.y, m.caida); punta.z = lerp(punta.z, sueloPunta.z, m.caida);
    }
    aV(mango, tmpA);
    aV(punta, tmpB);
    const dir = tmpB.clone().sub(tmpA).normalize();
    // La cruz está 0.06 por delante del mango.
    m.espada.position.copy(tmpA).addScaledVector(dir, -0.06);
    m.espada.quaternion.copy(tmpQ.setFromUnitVectors(ARRIBA, dir));

    // Brazos: de cada hombro al mango (los dos sujetan la espada larga).
    const manoA = tmpA.clone().addScaledVector(dir, -0.04);
    const manoB = tmpA.clone().addScaledVector(dir, -0.15);
    const hombroD = aV(localAMundo(pos, yaw, { x: 0.22, y: HOMBRO.y - 0.02, z: 0 }));
    const hombroI = aV(localAMundo(pos, yaw, { x: -0.22, y: HOMBRO.y - 0.02, z: 0 }));
    if (m.caida > 0.01) {
      m.brazos[0].visible = m.brazos[1].visible = m.caida < 0.3;
    } else {
      m.brazos[0].visible = m.brazos[1].visible = true;
    }
    entre(m.brazos[0], hombroD, manoA);
    entre(m.brazos[1], hombroI, manoB);

    // Destello al recibir un golpe.
    m.destello = Math.max(0, m.destello - dt * 6);
    m.materialTabardo.emissive.setRGB(m.destello, m.destello * 0.9, m.destello * 0.8);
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
