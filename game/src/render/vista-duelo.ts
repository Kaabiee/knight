import * as THREE from 'three/webgpu';
import type { Vec3 } from '../core/eventos.ts';
import { difAngulo, lerp, lerpV, localAMundo } from '../core/matematica.ts';
import { huecosMundo, usaEscudo, zonasMundo, type Luchador } from '../combat/luchador.ts';
import { ARMAS } from '../combat/datos.ts';
import type { Duelo } from '../modes/duelo.ts';
import { Caballero } from '../characters/caballero.ts';
import { definicionDeClave, type DefinicionCaballero } from '../characters/equipo.ts';
import { Animador } from '../animation/animador.ts';
import { Ragdoll } from '../animation/ragdoll.ts';
import type { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import type { PiezaCargada } from '../characters/cargar-armadura.ts';
import { METALES, asegurarAtributosHorneado, crearMaterialArena, crearMaterialMetal } from './materiales.ts';
import { fundirPorMaterial, generarArma, type MaterialArma, type RecetaArma } from '../armas/generador.ts';
import { geometriaEscudo, geometriaVaina } from '../armas/escudo-mano.ts';

const ARRIBA = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();

function aV(v: Vec3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(v.x, v.y, v.z);
}

/** Colores de equipo (modos por equipos): azur y gules. */
export const COLORES_EQUIPO = [new THREE.Color(0.1, 0.2, 0.5), new THREE.Color(0.55, 0.08, 0.07)];

interface Maniqui {
  caballero: Caballero;
  animador: Animador;
  ragdoll: Ragdoll;
  ultimoGolpe: THREE.Vector3;
  /** Arma en la mano (se rehace al cambiar de arma) y su clave. */
  arma: THREE.Group | null;
  claveArma: string;
  escudo: THREE.Group | null;
  vaina: THREE.Group | null;
  /** Daga de rondel en su funda (la secundaria, cuando no está en la mano). */
  dagaFunda: THREE.Group | null;
  destello: number;
  caida: number;
}

interface Particula { vivo: number; pos: THREE.Vector3; vel: THREE.Vector3; vida: number; tam: number }

export interface RecursosVista { mats: MaterialesArmadura; bacinete: PiezaCargada | null }

/**
 * Dibujo del combate: caballeros, armas, escudos, la liza o el campo de la arena, armas en el suelo,
 * chispas y sangre. Lee la simulación y la interpola entre el paso anterior y el actual; nunca la
 * modifica.
 */
export class VistaDuelo {
  readonly grupo = new THREE.Group();
  private maniquis: Maniqui[] = [];
  private campo = new THREE.Group();
  private depuracion = new THREE.Group();
  private hitboxes: THREE.Mesh[][] = [];
  private estelas: { linea: THREE.Line; puntos: Vec3[]; atr: THREE.BufferAttribute }[] = [];
  private sueltas = new Map<number, THREE.Group>();
  private matGolpe = new THREE.MeshBasicMaterial({ color: 0xff3b30, wireframe: true });
  private matZona = new THREE.MeshBasicMaterial({ color: 0x55ff88, wireframe: true, transparent: true, opacity: 0.45 });
  private matHueco = new THREE.MeshBasicMaterial({ color: 0xffd84a, wireframe: true });
  private geoCaps = new THREE.CapsuleGeometry(1, 1, 3, 8);
  private matsArma: Record<MaterialArma, THREE.Material>;
  private geoArmas = new Map<string, Map<MaterialArma, THREE.BufferGeometry>>();
  private chispas: { malla: THREE.InstancedMesh; p: Particula[] };
  private sangre: { malla: THREE.InstancedMesh; p: Particula[] };
  verDepuracion = false;
  ocultarCabezaDe = -1;
  sangreVisible = true;

  constructor(escena: THREE.Scene, private duelo: Duelo, private readonly recursos: RecursosVista) {
    escena.add(this.grupo, this.depuracion);
    const madera = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.75 });
    // Acero de las armas: algo menos pulido que el de la armadura (una hoja fina al sol deslumbra).
    const aceroArma = crearMaterialMetal({ ...METALES.acero, color: METALES.acero.color.clone(), pulido: 0.3, rayado: 0.75 }).material;
    this.matsArma = { acero: aceroArma, laton: recursos.mats.obtener('laton'), cuero: recursos.mats.obtener('cuero'), madera };
    this.chispas = this.crearParticulas(96, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 0.9), toneMapped: false }), new THREE.BoxGeometry(0.006, 0.006, 0.06));
    this.sangre = this.crearParticulas(96, new THREE.MeshStandardMaterial({ color: 0x4a0503, roughness: 0.3 }), new THREE.SphereGeometry(0.012, 6, 4));
    this.grupo.add(this.campo);
    this.montar(duelo);
    this.depuracion.visible = false;
  }

  cambiarDuelo(d: Duelo): void {
    for (const m of this.maniquis) {
      m.ragdoll.desactivar();
      m.caballero.liberar();
      for (const o of [m.arma, m.escudo, m.vaina, m.dagaFunda]) o?.removeFromParent();
    }
    for (const g of this.sueltas.values()) g.removeFromParent();
    this.sueltas.clear();
    this.duelo = d;
    this.montar(d);
  }

  private montar(d: Duelo): void {
    this.construirCampo();
    const porEquipos = d.numEquipos === 2 && d.luchadores.length > 2;
    this.maniquis = d.luchadores.map((l) => this.construirManiqui(l, porEquipos ? COLORES_EQUIPO[l.equipo % 2] : undefined));
    this.construirDepuracion();
  }

  private construirCampo(): void {
    this.campo.clear();
    const dim = this.duelo.dimCampo;
    // El ruedo lo pone la Gran Liza (F4); aquí, la arena algo más clara para leer los límites.
    const geoInterior = new THREE.CircleGeometry(1, 96);
    geoInterior.scale(dim.semiEjeX, dim.semiEjeZ, 1);
    const interior = new THREE.Mesh(asegurarAtributosHorneado(geoInterior), crearMaterialArena(new THREE.Color(0.52, 0.42, 0.29)));
    interior.material.transparent = true;
    interior.material.opacity = 0.55;
    interior.material.depthWrite = false;
    interior.rotation.x = -Math.PI / 2;
    interior.position.y = 0.005;
    interior.receiveShadow = true;
    this.campo.add(interior);

    const madera = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.8 });
    const n = dim.postes;
    // En la liza, valla de dos travesaños; en el campo de la arena (equipos), estacas con cuerda.
    const liza = this.duelo.campo === 'liza';
    const postes = new THREE.InstancedMesh(new THREE.BoxGeometry(liza ? 0.12 : 0.07, dim.alto + 0.15, liza ? 0.12 : 0.07), madera, n);
    const travesanos = new THREE.InstancedMesh(liza ? new THREE.BoxGeometry(1, 0.08, 0.06) : new THREE.CylinderGeometry(0.012, 0.012, 1, 5).rotateZ(Math.PI / 2), liza ? madera : new THREE.MeshStandardMaterial({ color: 0xb9a57a, roughness: 0.9 }), n * 2);
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2, t1 = ((i + 1) / n) * Math.PI * 2;
      const x0 = dim.semiEjeX * Math.cos(t0), z0 = dim.semiEjeZ * Math.sin(t0);
      const x1 = dim.semiEjeX * Math.cos(t1), z1 = dim.semiEjeZ * Math.sin(t1);
      tmpM.makeTranslation(x0, (dim.alto + 0.15) / 2, z0);
      postes.setMatrixAt(i, tmpM);
      const largo = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(z1 - z0, x1 - x0);
      for (let k = 0; k < 2; k++) {
        const q = new THREE.Quaternion().setFromAxisAngle(ARRIBA, -ang);
        const y = liza ? (k === 0 ? 0.55 : dim.alto) : k === 0 ? dim.alto : -5;
        tmpM.compose(new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), q, new THREE.Vector3(largo, 1, 1));
        travesanos.setMatrixAt(i * 2 + k, tmpM);
      }
    }
    postes.castShadow = travesanos.castShadow = true;
    postes.receiveShadow = travesanos.receiveShadow = true;
    this.campo.add(postes, travesanos);
  }

  private crearParticulas(n: number, mat: THREE.Material, geo: THREE.BufferGeometry): { malla: THREE.InstancedMesh; p: Particula[] } {
    const malla = new THREE.InstancedMesh(geo, mat, n);
    malla.frustumCulled = false;
    malla.count = 0;
    this.grupo.add(malla);
    return { malla, p: [] };
  }

  /** Malla de un arma (geometría compartida entre caballeros con la misma receta). */
  private mallaArma(id: string, receta: RecetaArma): THREE.Group {
    const clave = `${id}:${JSON.stringify(receta)}`;
    let geos = this.geoArmas.get(clave);
    if (!geos) {
      geos = fundirPorMaterial(generarArma(id, receta).partes);
      for (const g of geos.values()) asegurarAtributosHorneado(g);
      this.geoArmas.set(clave, geos);
    }
    const g = new THREE.Group();
    for (const [mat, geo] of geos) {
      const m = new THREE.Mesh(geo, this.matsArma[mat]);
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }

  private recetaDe(l: Luchador): RecetaArma {
    const def = this.duelo.config.luchadores[l.id]?.definicion as (DefinicionCaballero & { arma?: RecetaArma & { principal?: string } }) | undefined;
    const r: RecetaArma = { variante: l.varianteArma };
    if (def?.arma && l.activa === 'principal') Object.assign(r, { hoja: def.arma.hoja, guarda: def.arma.guarda, pomo: def.arma.pomo, adornosLaton: def.arma.adornosLaton });
    return r;
  }

  private construirManiqui(l: Luchador, colorEquipo?: THREE.Color): Maniqui {
    const cfg = this.duelo.config.luchadores[l.id]!;
    const base = cfg.definicion ?? definicionDeClave(cfg.armadura);
    // Con un arma de una mano el escudo va embrazado (malla aparte); si no, colgado a la espalda.
    const embrazado = usaEscudo(l);
    const definicion: DefinicionCaballero = { ...base, escudo: embrazado ? 'ninguno' : base.escudo };
    const caballero = new Caballero({ definicion, bacinete: this.recursos.bacinete, colorEquipo });
    this.grupo.add(caballero.grupo);
    const m: Maniqui = {
      caballero, animador: new Animador(caballero), ragdoll: new Ragdoll(caballero), ultimoGolpe: new THREE.Vector3(0, 0, 1),
      arma: null, claveArma: '', escudo: null, vaina: null, dagaFunda: null, destello: 0, caida: 0,
    };
    if (embrazado && l.escudoId) {
      const geo = geometriaEscudo(l.escudoId);
      if (geo) {
        const g = new THREE.Group();
        const mats = caballero.materiales;
        const frente = new THREE.Mesh(geo.frente, l.escudoId === 'broquel' ? mats.metal.acero.material : mats.lista[mats.idx('escudo')]);
        const dorso = new THREE.Mesh(geo.dorso, l.escudoId === 'broquel' ? this.matsArma.cuero : mats.lista[mats.idx('madera')]);
        frente.castShadow = dorso.castShadow = true;
        g.add(frente, dorso);
        this.grupo.add(g);
        m.escudo = g;
      }
    }
    // Vaina a la cadera izquierda para las espadas; la daga de rondel, en su funda a la derecha.
    const principal = ARMAS[cfg.arma];
    if (principal && (principal.clase === 'una_mano' || principal.clase === 'dos_manos') && principal.receta?.hoja) {
      const v = geometriaVaina(principal.largoHoja + 0.02, principal.clase === 'dos_manos' ? 0.055 : 0.065);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(v.cuero, this.matsArma.cuero), new THREE.Mesh(v.acero, this.matsArma.acero));
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      this.grupo.add(g);
      m.vaina = g;
    }
    if (cfg.secundaria) {
      const g = this.mallaArma(cfg.secundaria, {});
      g.scale.setScalar(1);
      this.grupo.add(g);
      m.dagaFunda = g;
    }
    return m;
  }

  /** Empujón visual al recibir un golpe, desde la posición del atacante. */
  reaccionar(id: number, desde: Vec3, fuerte: boolean): void {
    const m = this.maniquis[id], l = this.duelo.luchadores[id];
    if (!m || !l) return;
    const dx = l.pos.x - desde.x, dz = l.pos.z - desde.z;
    const n = Math.hypot(dx, dz) || 1;
    const x = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / n;
    const z = (-dx * Math.sin(l.yaw) - dz * Math.cos(l.yaw)) / n;
    m.animador.golpear({ x, z }, fuerte ? 1 : 0.5);
    m.ultimoGolpe.set(dx / n, 0, dz / n);
  }

  /** Chispas del acero contra el acero (golpe en placas, bloqueo, parada, choque de hojas). */
  chispear(p: Vec3, cantidad = 14, fuerza = 1): void {
    for (let i = 0; i < cantidad; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize();
      this.emitir(this.chispas, p, dir.multiplyScalar((2 + Math.random() * 4) * fuerza), 0.25 + Math.random() * 0.35, 1);
    }
  }

  /** Gotas de sangre (si las reglas y las opciones lo permiten). */
  sangrar(p: Vec3, desde: Vec3, cantidad = 10): void {
    if (!this.sangreVisible) return;
    const dx = p.x - desde.x, dz = p.z - desde.z, n = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < cantidad; i++) {
      const v = new THREE.Vector3(dx / n * (0.8 + Math.random() * 1.5) + (Math.random() - 0.5), Math.random() * 1.6, dz / n * (0.8 + Math.random() * 1.5) + (Math.random() - 0.5));
      this.emitir(this.sangre, p, v, 1.2, 0.6 + Math.random() * 0.8);
    }
  }

  private emitir(s: { malla: THREE.InstancedMesh; p: Particula[] }, p: Vec3, vel: THREE.Vector3, vida: number, tam: number): void {
    if (s.p.length >= s.malla.instanceMatrix.count) s.p.shift();
    s.p.push({ vivo: 0, pos: new THREE.Vector3(p.x, p.y, p.z), vel, vida, tam });
  }

  private actualizarParticulas(s: { malla: THREE.InstancedMesh; p: Particula[] }, dt: number, gravedad: number, estirar: boolean): void {
    s.p = s.p.filter((q) => (q.vivo += dt) < q.vida);
    s.p.forEach((q, i) => {
      q.vel.y -= gravedad * dt;
      q.pos.addScaledVector(q.vel, dt);
      if (q.pos.y < 0.01) { q.pos.y = 0.01; q.vel.set(0, 0, 0); }
      const k = 1 - q.vivo / q.vida;
      const largo = estirar ? Math.max(0.2, Math.min(3, q.vel.length() * 0.4)) : 1;
      tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmpA.copy(q.vel).normalize().lengthSq() > 0 ? tmpA : new THREE.Vector3(0, 0, 1));
      tmpM.compose(q.pos, tmpQ, tmpB.set(q.tam * k + 0.2, q.tam * k + 0.2, largo * (q.tam * k + 0.2)));
      s.malla.setMatrixAt(i, tmpM);
    });
    s.malla.count = s.p.length;
    s.malla.instanceMatrix.needsUpdate = true;
  }

  /** Posición de los ojos del luchador (para la cámara en primera persona). */
  ojos(id: number): Vec3 {
    const m = this.maniquis[id]!;
    const p = m.caballero.huesos.cabeza.getWorldPosition(new THREE.Vector3());
    const yaw = this.duelo.luchadores[id]!.yaw;
    return { x: p.x - Math.sin(yaw) * 0.09, y: p.y + 0.07, z: p.z - Math.cos(yaw) * 0.09 };
  }

  private construirDepuracion(): void {
    this.depuracion.clear();
    this.hitboxes = [];
    this.estelas = [];
    this.duelo.luchadores.forEach((l, i) => {
      const n = zonasMundo({ x: 0, y: 0, z: 0 }, 0, l.pose).length + huecosMundo({ x: 0, y: 0, z: 0 }, 0).length;
      const lista: THREE.Mesh[] = [];
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(this.geoCaps, this.matZona);
        lista.push(m);
        this.depuracion.add(m);
      }
      this.hitboxes.push(lista);
      const N = 48;
      const atr = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', atr);
      const linea = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: i === 0 ? 0x66b3ff : 0xff6666 }));
      linea.frustumCulled = false;
      this.estelas.push({ linea, puntos: [], atr });
      this.depuracion.add(linea);
    });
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
    this.actualizarSueltas(alfa);
    this.actualizarParticulas(this.chispas, dt, 9.8, true);
    this.actualizarParticulas(this.sangre, dt, 9.8, false);
    this.depuracion.visible = this.verDepuracion;
    if (this.verDepuracion) this.actualizarDepuracion(alfa);
  }

  private actualizarSueltas(alfa: number): void {
    const vivas = new Set<number>();
    for (const a of this.duelo.armasSueltas) {
      vivas.add(a.id);
      let g = this.sueltas.get(a.id);
      if (!g) {
        g = new THREE.Group();
        const malla = this.mallaArma(a.arma, { variante: a.variante });
        const arma = ARMAS[a.arma]!;
        // Centrada en su punto medio: así gira y cae sobre su centro.
        malla.position.y = -(arma.largoHoja - arma.largoMango) / 2;
        g.add(malla);
        this.grupo.add(g);
        this.sueltas.set(a.id, g);
      }
      const p = lerpV(a.prevPos, a.pos, alfa);
      const yaw = a.prevYaw + difAngulo(a.prevYaw, a.yaw) * alfa;
      g.position.set(p.x, p.y, p.z);
      // Tumbada a lo largo de su rumbo; mientras vuela, la inclinación la hace girar.
      g.rotation.set(0, yaw, -Math.PI / 2 + a.inclinacion, 'YXZ');
    }
    for (const [id, g] of this.sueltas) if (!vivas.has(id)) { g.removeFromParent(); this.sueltas.delete(id); }
  }

  private actualizarManiqui(l: Luchador, m: Maniqui, alfa: number, dt: number, i: number): void {
    const pos = lerpV(l.prevPos, l.pos, alfa);
    const yaw = l.prevYaw + difAngulo(l.prevYaw, l.yaw) * alfa;
    const caido = l.estado === 'caido' || l.estado === 'rematado';
    m.caida = lerp(m.caida, caido ? 1 : 0, 1 - Math.exp(-dt * 4));

    // Arma en la mano: se rehace al cambiar de arma (secundaria, recoger del suelo, desarme).
    const clave = `${l.armaId}:${l.varianteArma ?? ''}:${l.activa}`;
    if (clave !== m.claveArma) {
      m.arma?.removeFromParent();
      m.arma = l.armaId === 'punos' ? null : this.mallaArma(l.armaId, this.recetaDe(l));
      if (m.arma) this.grupo.add(m.arma);
      m.claveArma = clave;
    }

    // Arma en el mundo, interpolada; al caer se suelta al suelo.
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
    const mano = tmpA.clone().addScaledVector(dir, -0.06);
    const agarre = l.arma.agarres[l.agarre];
    const alcance = Math.min(0, agarre?.alcance ?? 0);
    const invertida = l.agarre === 'pomo';
    if (m.arma) {
      if (invertida) {
        // Golpe de pomo (Mordhau): se agarra por la hoja y se golpea con la guarda y el pomo.
        m.arma.position.copy(mano).addScaledVector(dir, l.arma.largoHoja + 0.06 + alcance + 0.05);
        m.arma.quaternion.setFromUnitVectors(ARRIBA, dir.clone().negate());
      } else {
        // A media espada la mano izquierda agarra la hoja: la empuñadura queda detrás.
        m.arma.position.copy(mano).addScaledVector(dir, alcance);
        m.arma.quaternion.setFromUnitVectors(ARRIBA, dir);
      }
    }

    // Velocidad en el marco del luchador, para la locomoción.
    const vx = (l.pos.x - l.prevPos.x) * 60, vz = (l.pos.z - l.prevPos.z) * 60;
    const velLocal = { x: vx * Math.cos(yaw) - vz * Math.sin(yaw), z: -vx * Math.sin(yaw) - vz * Math.cos(yaw) };
    const rival = this.duelo.luchadores[l.rival >= 0 ? l.rival : (i + 1) % this.duelo.luchadores.length]!;
    const rp = lerpV(rival.prevPos, rival.pos, alfa);
    if (caido) {
      if (!m.ragdoll.activo) m.ragdoll.activar(m.ultimoGolpe.clone().multiplyScalar(45).add(new THREE.Vector3(0, 8, 0)));
      m.ragdoll.actualizar(dt);
    } else {
      if (m.ragdoll.activo) m.ragdoll.desactivar();
      m.animador.actualizar({
        pos: new THREE.Vector3(pos.x, 0, pos.z), yaw, velLocal, estado: l.estado, t: l.t,
        cruz: tmpA.clone(), punta: tmpB.clone(), patada: this.duelo.extensionPatadaRender(l),
        mirar: new THREE.Vector3(rp.x, 1.66, rp.z), caida: 0, primeraPersona: this.ocultarCabezaDe === i,
        clase: l.armaId === 'punos' ? 'punos' : l.arma.clase, agarre: l.agarre, escudo: !!m.escudo && usaEscudo(l),
        bloqueando: l.bloqueando, rendido: l.estado === 'rendido',
      }, dt);
    }
    this.colocarAccesorios(l, m, yaw);
    m.destello = Math.max(0, m.destello - dt * 6);
    m.caballero.destellar(m.destello);
  }

  /** Escudo en la mano izquierda, vaina a la cadera y daga en su funda. */
  private colocarAccesorios(l: Luchador, m: Maniqui, yaw: number): void {
    const h = m.caballero.huesos;
    if (m.escudo) {
      const visible = usaEscudo(l) && l.estado !== 'caido' && l.estado !== 'rematado';
      m.escudo.visible = visible;
      if (visible) {
        const p = h.mano_i.getWorldPosition(tmpA);
        const delante = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        m.escudo.position.copy(p).addScaledVector(delante, 0.05);
        // Al bloquear se cuadra de frente; en guardia queda algo sesgado hacia la izquierda.
        const sesgo = l.bloqueando ? 0.1 : 0.45;
        m.escudo.rotation.set(l.bloqueando ? -0.05 : 0.12, yaw + sesgo, 0, 'YXZ');
      }
    }
    const cadera = h.cadera;
    if (m.vaina) {
      cadera.updateWorldMatrix(true, false);
      const p = cadera.localToWorld(tmpA.set(0.17, 0.02, 0.02).multiplyScalar(1 / (cadera.getWorldScale(tmpB).x || 1)));
      m.vaina.position.copy(p);
      m.vaina.rotation.set(0.5, yaw, -0.12, 'YXZ');
      m.vaina.visible = m.caida < 0.5;
    }
    if (m.dagaFunda) {
      const enMano = l.activa === 'secundaria';
      m.dagaFunda.visible = !enMano && m.caida < 0.5;
      if (m.dagaFunda.visible) {
        const p = cadera.localToWorld(tmpA.set(-0.17, 0.05, 0.04));
        m.dagaFunda.position.copy(p);
        m.dagaFunda.rotation.set(Math.PI - 0.3, yaw, 0.1, 'YXZ');
      }
    }
  }

  private actualizarDepuracion(alfa: number): void {
    this.duelo.luchadores.forEach((l, i) => {
      const pos = lerpV(l.prevPos, l.pos, alfa);
      const yaw = l.prevYaw + difAngulo(l.prevYaw, l.yaw) * alfa;
      const zonas = zonasMundo(pos, yaw, l.pose, this.duelo.extensionPatadaRender(l));
      // Huecos de la armadura que tiene (en amarillo).
      const huecos = huecosMundo(pos, yaw).filter((z) => z.hueco && l.armadura.huecos.includes(z.hueco));
      const lista = this.hitboxes[i]!;
      [...zonas, ...huecos].forEach((z, k) => {
        const m = lista[k];
        if (!m) return;
        m.visible = true;
        aV(z.a, tmpA);
        aV(z.b, tmpB);
        const largo = tmpA.distanceTo(tmpB);
        m.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(ARRIBA, largo > 1e-6 ? tmpB.clone().sub(tmpA).normalize() : ARRIBA);
        // CapsuleGeometry(1, 1) mide 3 de alto (tramo 1 + dos tapas de radio 1).
        m.scale.set(z.r, (largo + 2 * z.r) / 3, z.r);
        m.material = z.hueco ? this.matHueco : l.estado === 'tambaleo' || l.estado === 'aturdido' ? this.matGolpe : this.matZona;
      });
      for (let k = zonas.length + huecos.length; k < lista.length; k++) lista[k]!.visible = false;
      const e = this.estelas[i]!;
      e.puntos.push(lerpV(l.hojaPrev.punta, l.hoja.punta, alfa));
      const N = e.atr.count;
      if (e.puntos.length > N) e.puntos.shift();
      for (let k = 0; k < N; k++) {
        const p = e.puntos[Math.min(k, e.puntos.length - 1)] ?? { x: 0, y: 0, z: 0 };
        e.atr.setXYZ(k, p.x, p.y, p.z);
      }
      e.atr.needsUpdate = true;
      (e.linea.material as THREE.LineBasicMaterial).color.set(l.estado === 'golpe' ? 0xffee55 : l.equipo === 0 ? 0x66b3ff : 0xff6666);
    });
  }
}
