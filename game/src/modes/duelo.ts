import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Comando, DireccionAtaque, Zona } from '../core/comandos.ts';
import { BusEventos, type EventoJuego, type Vec3 } from '../core/eventos.ts';
import { adelante, clamp, derechaDe, difAngulo, distSegmentos, lerp, lerpV, localAMundo, v3, yawHacia } from '../core/matematica.ts';
import { Rng } from '../core/rng.ts';
import { ARMADURAS, ARMAS, ASISTENCIA, REGLAS, type Armadura, type ModoAsistencia, type Reglas } from '../combat/datos.ts';
import type { DefinicionCaballero } from '../characters/equipo.ts';
import { calcularDanio } from '../combat/danio.ts';
import { costeAccion, regenPorTick } from '../combat/estamina.ts';
import { crearLuchador, ESPEJO, hojaMundo, zonasMundo, type AtaqueEnCurso, type Luchador } from '../combat/luchador.ts';
import { mezclaPoses, poseAtaque, poseBloqueo, poseGuardia, type PoseArma } from '../combat/poses.ts';

let rapierListo: Promise<void> | null = null;
/** Rapier se carga una sola vez (WebAssembly). */
export function iniciarFisica(): Promise<void> {
  return (rapierListo ??= RAPIER.init());
}

export interface ConfigLuchador {
  nombre: string;
  arma: string;
  armadura: string;
  asistencia: ModoAsistencia;
  /** Equipo hecho en la Armería (F5): su armadura calculada sustituye a la del catálogo. */
  armaduraDatos?: Armadura;
  definicion?: DefinicionCaballero;
}
export interface ConfigDuelo {
  semilla: number;
  luchadores: [ConfigLuchador, ConfigLuchador];
}

export const LIZA = { semiEjeX: 12, semiEjeZ: 8, postes: 56, alto: 1.15 };
const RADIO_CAPSULA = 0.34;
const MEDIA_ALTURA = 0.56;
const ALTURA_CENTRO = RADIO_CAPSULA + MEDIA_ALTURA;

export type FaseCombate = 'combate' | 'entreAsaltos' | 'fin';

/** Lo que otro luchador puede "ver" de ti en un paso: la IA lo lee con retraso. */
export interface Apariencia {
  estado: Luchador['estado'];
  t: number;
  dir: DireccionAtaque | null;
  preparacion: number;
  bloqueando: boolean;
  pos: Vec3;
}

/**
 * La simulación del duelo: 60 pasos fijos por segundo, determinista (misma semilla + mismos comandos
 * → mismo combate). No sabe nada de dibujo, sonido ni de quién da las órdenes.
 */
export class Duelo {
  readonly reglas: Reglas = REGLAS;
  readonly bus = new BusEventos();
  readonly rng: Rng;
  readonly luchadores: [Luchador, Luchador];
  readonly eventosPaso: EventoJuego[] = [];
  tick = 0;
  pausaImpacto = 0;
  fase: FaseCombate = 'combate';
  asalto = 1;
  victorias: [number, number] = [0, 0];
  ganador = -1;
  private cuentaAsalto = 0;
  private mundo: RAPIER.World;
  private cuerpos: RAPIER.RigidBody[] = [];
  private colisionadores: RAPIER.Collider[] = [];
  private controladores: RAPIER.KinematicCharacterController[] = [];
  private historial: Apariencia[][] = [[], []];
  static readonly LARGO_HISTORIAL = 90;

  constructor(readonly config: ConfigDuelo) {
    this.rng = new Rng(config.semilla);
    const r = this.reglas;
    this.luchadores = config.luchadores.map((c, i) => {
      const arma = ARMAS[c.arma];
      const armadura = c.armaduraDatos ?? ARMADURAS[c.armadura];
      if (!arma) throw new Error(`Arma desconocida: ${c.arma}`);
      if (!armadura) throw new Error(`Armadura desconocida: ${c.armadura}`);
      return crearLuchador(i, c.nombre, arma, armadura, c.asistencia, r.vidaMax, r.estaminaMax);
    }) as [Luchador, Luchador];

    this.mundo = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.mundo.timestep = 1 / r.ticksPorSegundo;
    this.crearVallas();
    for (const l of this.luchadores) {
      const cuerpo = this.mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, ALTURA_CENTRO, 0));
      const col = this.mundo.createCollider(RAPIER.ColliderDesc.capsule(MEDIA_ALTURA, RADIO_CAPSULA), cuerpo);
      const ctrl = this.mundo.createCharacterController(0.02);
      ctrl.setSlideEnabled(true);
      ctrl.setUp({ x: 0, y: 1, z: 0 });
      this.cuerpos.push(cuerpo);
      this.colisionadores.push(col);
      this.controladores.push(ctrl);
      void l;
    }
    this.colocarParaAsalto();
    this.mundo.step();
  }

  private crearVallas(): void {
    const { semiEjeX: a, semiEjeZ: b, postes: n, alto } = LIZA;
    const suelo = this.mundo.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2, t1 = ((i + 1) / n) * Math.PI * 2;
      const p0 = { x: a * Math.cos(t0), z: b * Math.sin(t0) }, p1 = { x: a * Math.cos(t1), z: b * Math.sin(t1) };
      const cx = (p0.x + p1.x) / 2, cz = (p0.z + p1.z) / 2;
      const largo = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      const ang = Math.atan2(p1.z - p0.z, p1.x - p0.x);
      const q = { x: 0, y: Math.sin(-ang / 2), z: 0, w: Math.cos(-ang / 2) };
      this.mundo.createCollider(
        RAPIER.ColliderDesc.cuboid(largo / 2 + 0.05, alto / 2, 0.08).setTranslation(cx, alto / 2, cz).setRotation(q),
        suelo,
      );
    }
  }

  private colocarParaAsalto(): void {
    const r = this.reglas;
    const posiciones: Vec3[] = [v3(-3, 0, 0), v3(3, 0, 0)];
    this.luchadores.forEach((l, i) => {
      const p = posiciones[i]!;
      const otro = posiciones[1 - i]!;
      l.pos = { ...p };
      l.prevPos = { ...p };
      l.yaw = l.prevYaw = yawHacia(otro.x - p.x, otro.z - p.z);
      l.vel = v3();
      l.empuje = v3();
      l.vida = r.vidaMax;
      l.estamina = r.estaminaMax;
      l.ticksDesdeGasto = 999;
      this.cambiarEstado(l, 'libre');
      l.ataque = null;
      l.encadenarPedido = null;
      l.bloqueando = false;
      l.contraHasta = -1;
      l.pose = l.posePrev = poseGuardia();
      l.hoja = hojaMundo(l.pos, l.yaw, l.pose, l.arma);
      l.hojaPrev = { ...l.hoja };
      this.cuerpos[i]?.setTranslation({ x: p.x, y: ALTURA_CENTRO, z: p.z }, true);
      this.cuerpos[i]?.setNextKinematicTranslation({ x: p.x, y: ALTURA_CENTRO, z: p.z });
    });
  }

  /** Lo que el luchador `id` veía de sí mismo hace `ticksAtras` pasos (para la percepción con retraso de la IA). */
  apariencia(id: number, ticksAtras: number): Apariencia | undefined {
    const h = this.historial[id]!;
    return h[Math.max(0, h.length - 1 - ticksAtras)];
  }

  private emitir(e: EventoJuego): void {
    this.eventosPaso.push(e);
    this.bus.emitir(e);
  }

  private cambiarEstado(l: Luchador, estado: Luchador['estado'], dur = 0): void {
    l.estado = estado;
    l.t = 0;
    l.dur = dur;
    if (estado !== 'libre') l.bloqueando = false;
  }

  private gastar(l: Luchador, cantidad: number): void {
    l.estamina = Math.max(0, l.estamina - cantidad);
    l.ticksDesdeGasto = 0;
  }

  /** Avanza un paso fijo. `comandos[i]` es la orden del luchador i. */
  paso(comandos: readonly [Comando, Comando]): void {
    this.eventosPaso.length = 0;
    this.tick++;
    for (const l of this.luchadores) {
      l.prevPos = { ...l.pos };
      l.prevYaw = l.yaw;
      l.posePrev = l.pose;
      l.hojaPrev = l.hoja;
    }
    if (this.pausaImpacto > 0) {
      this.pausaImpacto--;
      this.guardarHistorial();
      return;
    }
    if (this.fase === 'entreAsaltos') {
      if (--this.cuentaAsalto <= 0) {
        this.asalto++;
        this.fase = 'combate';
        this.colocarParaAsalto();
        this.emitir({ tipo: 'asaltoInicio', asalto: this.asalto });
      }
    }
    const activos = this.fase === 'combate';
    this.luchadores.forEach((l, i) => this.actualizarLuchador(l, activos ? comandos[i]! : null));
    this.mover();
    for (const l of this.luchadores) this.actualizarPose(l);
    if (activos) {
      // Se detectan los dos contactos antes de aplicarlos: si los dos golpean a la vez, es un intercambio justo.
      const [a, b] = this.luchadores;
      const c0 = this.detectarContacto(a, b);
      const c1 = this.detectarContacto(b, a);
      if (c0) this.aplicarContacto(a, b, c0.zona, c0.punto, c0.ataque);
      if (c1) this.aplicarContacto(b, a, c1.zona, c1.punto, c1.ataque);
      this.resolverPatada(this.luchadores[0], this.luchadores[1]);
      this.resolverPatada(this.luchadores[1], this.luchadores[0]);
    }
    for (const l of this.luchadores) {
      l.ticksDesdeGasto++;
      if (l.estado !== 'caido') l.estamina = Math.min(this.reglas.estaminaMax, l.estamina + regenPorTick(l.armadura.peso, l.ticksDesdeGasto, l.bloqueando));
    }
    this.comprobarCaidas();
    this.guardarHistorial();
  }

  private guardarHistorial(): void {
    this.luchadores.forEach((l, i) => {
      const h = this.historial[i]!;
      h.push({
        estado: l.estado, t: l.t, dir: l.ataque?.dir ?? null,
        preparacion: l.ataque?.tiempos.preparacion ?? 0, bloqueando: l.bloqueando, pos: { ...l.pos },
      });
      if (h.length > Duelo.LARGO_HISTORIAL) h.shift();
    });
  }

  private iniciarAtaque(l: Luchador, dir: DireccionAtaque, encadenado: number, desde?: PoseArma): void {
    const r = this.reglas;
    const tipo = dir === 'estocada' ? 'estocada' : 'corte';
    const base = l.arma.tiempos[tipo];
    const coste = costeAccion(l.arma.estamina[tipo], l.armadura.peso, encadenado);
    const cansado = l.estamina < coste;
    let prep = base.preparacion;
    if (encadenado > 0) prep *= r.combate.encadenadoPreparacion;
    if (this.tick <= l.contraHasta) prep *= r.combate.contraataquePreparacion;
    if (cansado) prep *= r.estamina.lentitudSinEstamina;
    const tiempos = {
      preparacion: Math.max(4, Math.round(prep)),
      golpe: base.golpe,
      recuperacion: Math.round(base.recuperacion * (cansado ? r.estamina.lentitudSinEstamina : 1)),
    };
    this.gastar(l, coste);
    l.ataque = { dir, tipo, tiempos, encadenado, acerto: false, ...(desde ? { desde } : {}) };
    l.encadenarPedido = null;
    this.cambiarEstado(l, 'preparacion');
    this.emitir({ tipo: 'ataqueInicio', luchador: l.id, direccion: dir, encadenado });
  }

  private actualizarLuchador(l: Luchador, c: Comando | null): void {
    const r = this.reglas;
    const rc = r.combate;
    l.t++;
    if (c) l.dirComando = c.dir;
    const pedidoAtaque: DireccionAtaque | null = c ? (c.estocada ? 'estocada' : c.atacar ? c.dir : null) : null;

    switch (l.estado) {
      case 'libre': {
        if (!c) break;
        const bloqueaba = l.bloqueando;
        l.bloqueando = c.bloquear;
        if (l.bloqueando && !bloqueaba) l.bloqueoInicio = this.tick;
        if (l.bloqueando) l.dirBloqueo = c.dir;
        if (c.esquivar && l.estamina > 1) {
          const dx = c.mx, dz = c.mz;
          const f = adelante(c.yaw), d = derechaDe(c.yaw);
          let dir = dx === 0 && dz === 0 ? { x: -f.x, y: 0, z: -f.z } : { x: d.x * dx + f.x * dz, y: 0, z: d.z * dx + f.z * dz };
          const n = Math.hypot(dir.x, dir.z) || 1;
          dir = { x: dir.x / n, y: 0, z: dir.z / n };
          l.esquivaDir = dir;
          this.gastar(l, costeAccion(r.estamina.esquiva, l.armadura.peso));
          this.cambiarEstado(l, 'esquiva', r.movimiento.esquivaTicks);
          this.emitir({ tipo: 'esquiva', luchador: l.id });
        } else if (c.patada) {
          this.gastar(l, costeAccion(r.estamina.patada, l.armadura.peso));
          l.patadaAcerto = false;
          const p = rc.patada;
          this.cambiarEstado(l, 'patada', p.preparacion + p.golpe + p.recuperacion);
        } else if (pedidoAtaque) {
          this.iniciarAtaque(l, pedidoAtaque, 0);
        }
        break;
      }
      case 'preparacion': {
        const a = l.ataque!;
        if (c?.finta) {
          this.gastar(l, costeAccion(r.estamina.finta, l.armadura.peso));
          l.stats.fintas++;
          l.ataque = null;
          this.cambiarEstado(l, 'libre');
          this.emitir({ tipo: 'finta', luchador: l.id });
        } else if (l.t >= a.tiempos.preparacion) {
          this.cambiarEstado(l, 'golpe');
          this.emitir({ tipo: 'silbido', luchador: l.id, punto: l.hoja.punta });
        }
        break;
      }
      case 'golpe': {
        if (pedidoAtaque) l.encadenarPedido = pedidoAtaque;
        if (l.t > l.ataque!.tiempos.golpe) this.cambiarEstado(l, 'recuperacion');
        break;
      }
      case 'recuperacion': {
        if (pedidoAtaque) l.encadenarPedido = pedidoAtaque;
        const a = l.ataque!;
        if (l.encadenarPedido && l.t >= rc.encadenarDesdeTick && l.estamina > 1) {
          this.iniciarAtaque(l, l.encadenarPedido, a.encadenado + 1, l.pose);
        } else if (l.t >= a.tiempos.recuperacion) {
          l.ataque = null;
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'rebote': case 'aturdido': case 'tambaleo': case 'esquiva': case 'patada': {
        if (l.t >= l.dur) {
          l.ataque = null;
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'caido':
        break;
    }

    // Giro: limitado durante el golpe para que no se pueda "barrer" girando.
    if (c && l.estado !== 'caido' && l.estado !== 'aturdido' && l.estado !== 'tambaleo') {
      const m = r.movimiento;
      const maxGiro = ((l.estado === 'golpe' ? m.giroGolpeGradosSeg : m.giroLibreGradosSeg) * Math.PI) / 180 / r.ticksPorSegundo;
      l.yaw += clamp(difAngulo(l.yaw, c.yaw), -maxGiro, maxGiro);
    }

    // Velocidad deseada.
    const m = r.movimiento;
    let deseada = v3();
    if (l.estado === 'esquiva') {
      const k = 1 - l.t / Math.max(1, l.dur);
      const vmax = (m.esquivaDistancia / (m.esquivaTicks / r.ticksPorSegundo)) * 2;
      deseada = { x: l.esquivaDir.x * vmax * k, y: 0, z: l.esquivaDir.z * vmax * k };
      l.vel = deseada;
    } else {
      if (c && l.estado !== 'caido') {
        let mx = c.mx, mz = c.mz;
        const n = Math.hypot(mx, mz);
        if (n > 1) { mx /= n; mz /= n; }
        const corre = c.correr && mz > 0.3 && l.estado === 'libre' && !l.bloqueando && l.estamina > 1;
        let v = corre ? m.correr : m.caminar;
        if (corre) { l.estamina = Math.max(0, l.estamina - r.estamina.correrPorSeg / r.ticksPorSegundo); l.ticksDesdeGasto = 0; }
        if (mz < 0) mz *= m.atras;
        const mult: Partial<Record<Luchador['estado'], number>> = {
          preparacion: m.preparando, golpe: m.golpeando, recuperacion: m.recuperando,
          rebote: 0.3, aturdido: 0.15, tambaleo: 0.25, patada: 0.2,
        };
        v *= mult[l.estado] ?? 1;
        if (l.bloqueando) v *= m.bloqueando;
        const f = adelante(l.yaw), d = derechaDe(l.yaw);
        deseada = { x: (d.x * mx + f.x * mz) * v, y: 0, z: (d.z * mx + f.z * mz) * v };
      }
      const k = 1 - Math.exp(-m.aceleracion / r.ticksPorSegundo);
      l.vel = { x: lerp(l.vel.x, deseada.x, k), y: 0, z: lerp(l.vel.z, deseada.z, k) };
    }
  }

  private mover(): void {
    const dt = 1 / this.reglas.ticksPorSegundo;
    this.luchadores.forEach((l, i) => {
      const dx = (l.vel.x + l.empuje.x) * dt, dz = (l.vel.z + l.empuje.z) * dt;
      l.empuje = { x: l.empuje.x * 0.85, y: 0, z: l.empuje.z * 0.85 };
      const ctrl = this.controladores[i]!;
      ctrl.computeColliderMovement(this.colisionadores[i]!, { x: dx, y: 0, z: dz });
      const mv = ctrl.computedMovement();
      const t = this.cuerpos[i]!.translation();
      this.cuerpos[i]!.setNextKinematicTranslation({ x: t.x + mv.x, y: ALTURA_CENTRO, z: t.z + mv.z });
    });
    this.mundo.step();
    this.luchadores.forEach((l, i) => {
      const t = this.cuerpos[i]!.translation();
      l.pos = { x: t.x, y: 0, z: t.z };
    });
  }

  /** Pose del arma en un instante fraccionario del paso actual (fr en [0,1]: 0 = paso anterior, 1 = este paso). */
  poseEn(l: Luchador, fr = 1): PoseArma {
    const t = l.t - 1 + fr;
    const a = l.ataque;
    switch (l.estado) {
      case 'preparacion':
        return poseAtaque(a!.dir, 0, t / a!.tiempos.preparacion, a!.desde);
      case 'golpe':
        return poseAtaque(a!.dir, 1, t / a!.tiempos.golpe);
      case 'recuperacion':
        return poseAtaque(a!.dir, 2, t / a!.tiempos.recuperacion);
      case 'rebote': case 'aturdido': {
        const desde = l.posePrev;
        return mezclaPoses(desde, poseGuardia(), Math.min(1, t / 10));
      }
      case 'libre':
        if (l.bloqueando) {
          const dir = ASISTENCIA[l.asistencia].direccionBloqueo === 'auto' ? this.direccionBloqueoAuto(l) : l.dirBloqueo;
          return mezclaPoses(l.posePrev, poseBloqueo(dir), 0.45);
        }
        return mezclaPoses(l.posePrev, poseGuardia(), 0.25);
      default:
        return mezclaPoses(l.posePrev, poseGuardia(), 0.2);
    }
  }

  /** En Asistido y Clásico el bloqueo se orienta solo hacia el ataque del rival. */
  direccionBloqueoAuto(l: Luchador): string {
    const otro = this.luchadores[1 - l.id]!;
    const d = otro.ataque?.dir;
    if (!d || d === 'estocada') return 'derecha';
    return ESPEJO[d];
  }

  private actualizarPose(l: Luchador): void {
    l.pose = this.poseEn(l, 1);
    l.hoja = hojaMundo(l.pos, l.yaw, l.pose, l.arma);
  }

  private extensionPatada(l: Luchador, t = l.t): number {
    if (l.estado !== 'patada') return 0;
    const p = this.reglas.combate.patada;
    if (t < p.preparacion) return t / p.preparacion;
    if (t < p.preparacion + p.golpe) return 1;
    return Math.max(0, 1 - (t - p.preparacion - p.golpe) / p.recuperacion);
  }
  extensionPatadaRender(l: Luchador): number {
    return this.extensionPatada(l);
  }

  private detectarContacto(at: Luchador, de: Luchador): { zona: Zona; punto: Vec3; ataque: AtaqueEnCurso } | null {
    if (at.estado !== 'golpe' || !at.ataque || at.ataque.acerto || de.estado === 'caido') return null;
    const S = this.reglas.subpasosImpacto;
    const FR = [0.25, 0.5, 0.75, 1.0];
    let prevPuntos: Vec3[] | null = null;
    for (let s = 0; s <= S; s++) {
      const fr = s / S;
      const posA = lerpV(at.prevPos, at.pos, fr);
      const yawA = at.prevYaw + difAngulo(at.prevYaw, at.yaw) * fr;
      const h = hojaMundo(posA, yawA, this.poseEn(at, fr), at.arma);
      const puntos = FR.map((k) => lerpV(h.mango, h.punta, k));
      if (prevPuntos && s > 0) {
        const posD = lerpV(de.prevPos, de.pos, fr);
        const yawD = de.prevYaw + difAngulo(de.prevYaw, de.yaw) * fr;
        const zonas = zonasMundo(posD, yawD, de.pose, this.extensionPatada(de));
        let mejor: { zona: Zona; holgura: number; punto: Vec3 } | null = null;
        for (const z of zonas) {
          const segs: [Vec3, Vec3][] = puntos.map((p, i) => [prevPuntos![i]!, p]);
          segs.push([h.mango, h.punta]);
          for (const [p, q] of segs) {
            const d = distSegmentos(p, q, z.a, z.b) - (z.r + 0.02);
            if (d <= 0 && (!mejor || d < mejor.holgura)) mejor = { zona: z.zona, holgura: d, punto: q };
          }
        }
        if (mejor) return { zona: mejor.zona, punto: mejor.punto, ataque: at.ataque };
      }
      prevPuntos = puntos;
    }
    return null;
  }

  private aplicarContacto(at: Luchador, de: Luchador, zona: Zona, punto: Vec3, a: AtaqueEnCurso): void {
    const r = this.reglas, rc = r.combate;
    a.acerto = true;
    const asist = ASISTENCIA[de.asistencia];
    // ¿Está de frente para bloquear?
    const haciaAt = yawHacia(at.pos.x - de.pos.x, at.pos.z - de.pos.z);
    const deFrente = Math.abs(difAngulo(de.yaw, haciaAt)) <= ((rc.anguloBloqueoGrados / 2) * Math.PI) / 180;
    const dirOk = asist.direccionBloqueo === 'auto' || a.dir === 'estocada' || de.dirBloqueo === ESPEJO[a.dir];
    if (de.estado === 'libre' && de.bloqueando && deFrente && dirOk) {
      if (this.tick - de.bloqueoInicio <= asist.ventanaParadaTicks) {
        de.stats.paradas++;
        de.contraHasta = this.tick + rc.ventanaContraataqueTicks;
        at.ataque = null;
        this.cambiarEstado(at, 'aturdido', rc.aturdimientoParadaTicks);
        at.empuje = this.empujeDesde(de, at, 2.2);
        this.pausaImpacto = rc.pausaImpactoTicks;
        this.emitir({ tipo: 'parada', atacante: at.id, defensor: de.id, punto });
        return;
      }
      const coste = a.tipo === 'estocada' ? at.arma.danio.estocada : at.arma.danio.corte;
      const gasto = coste * r.estamina.bloqueoPorDanio;
      if (de.estamina < gasto) {
        this.gastar(de, de.estamina);
        this.cambiarEstado(de, 'tambaleo', rc.guardiaRotaTicks);
        de.empuje = this.empujeDesde(at, de, 2.5);
        this.emitir({ tipo: 'guardiaRota', luchador: de.id, motivo: 'estamina' });
      } else {
        this.gastar(de, gasto);
        de.empuje = this.empujeDesde(at, de, at.arma.empujeBloqueo * 2);
      }
      de.stats.bloqueos++;
      const restante = Math.max(0, a.tiempos.golpe - at.t) + a.tiempos.recuperacion * 0.6;
      this.cambiarEstado(at, 'rebote', Math.round(restante + rc.rebotePorBloqueoTicks));
      this.emitir({ tipo: 'bloqueo', atacante: at.id, defensor: de.id, punto });
      return;
    }
    const base = at.arma.danio[a.tipo];
    const { danio, material } = calcularDanio(base, a.tipo, zona, de.armadura, r);
    de.vida = Math.max(0, de.vida - danio);
    at.stats.golpes++;
    de.stats.recibidos++;
    const fuerte = danio >= rc.danioFuerte;
    if (fuerte) {
      this.pausaImpacto = rc.pausaImpactoTicks;
      if (de.estado === 'preparacion' || de.estado === 'libre' || de.estado === 'recuperacion') {
        de.ataque = null;
        this.cambiarEstado(de, 'tambaleo', 16);
      }
    }
    de.empuje = this.empujeDesde(at, de, fuerte ? 1.6 : 0.6);
    this.emitir({ tipo: 'golpe', atacante: at.id, defensor: de.id, zona, danio, tipoDanio: a.tipo, fuerte, punto, material });
  }

  private empujeDesde(de: Luchador, a: Luchador, fuerza: number): Vec3 {
    const dx = a.pos.x - de.pos.x, dz = a.pos.z - de.pos.z;
    const n = Math.hypot(dx, dz) || 1;
    return { x: (dx / n) * fuerza, y: 0, z: (dz / n) * fuerza };
  }

  private resolverPatada(at: Luchador, de: Luchador): void {
    if (at.estado !== 'patada' || at.patadaAcerto) return;
    const p = this.reglas.combate.patada;
    if (at.t < p.preparacion || at.t >= p.preparacion + p.golpe) return;
    const dx = de.pos.x - at.pos.x, dz = de.pos.z - at.pos.z;
    const dist = Math.hypot(dx, dz);
    const enAngulo = Math.abs(difAngulo(at.yaw, yawHacia(dx, dz))) <= ((p.anguloGrados / 2) * Math.PI) / 180;
    const punto = localAMundo(at.pos, at.yaw, { x: 0.11, y: 0.7, z: 0.8 });
    if (dist > p.alcance || !enAngulo || de.estado === 'esquiva' || de.estado === 'caido') {
      if (at.t === p.preparacion + p.golpe - 1) this.emitir({ tipo: 'patada', atacante: at.id, defensor: de.id, acierto: false, punto });
      return;
    }
    at.patadaAcerto = true;
    at.stats.patadas++;
    const { danio } = calcularDanio(p.danio, 'contundente', 'torso', de.armadura, this.reglas);
    de.vida = Math.max(0, de.vida - danio);
    de.estamina = Math.max(0, de.estamina - p.estaminaRival);
    de.ticksDesdeGasto = 0;
    de.ataque = null;
    this.cambiarEstado(de, 'tambaleo', this.reglas.combate.guardiaRotaTicks);
    de.empuje = this.empujeDesde(at, de, 3.2);
    this.emitir({ tipo: 'patada', atacante: at.id, defensor: de.id, acierto: true, punto });
    this.emitir({ tipo: 'guardiaRota', luchador: de.id, motivo: 'patada' });
  }

  private comprobarCaidas(): void {
    if (this.fase !== 'combate') return;
    const caidos = this.luchadores.filter((l) => l.vida <= 0 && l.estado !== 'caido');
    if (!caidos.length) return;
    for (const l of caidos) {
      l.ataque = null;
      this.cambiarEstado(l, 'caido');
      this.emitir({ tipo: 'caida', luchador: l.id });
    }
    const vivos = this.luchadores.filter((l) => l.vida > 0);
    // Si caen los dos en el mismo paso, gana quien tenga más vida antes del golpe: aquí, el de menor id pierde por desempate determinista.
    const ganador = vivos.length === 1 ? vivos[0]!.id : this.luchadores[1]!.id;
    this.victorias[ganador]!++;
    this.emitir({ tipo: 'asaltoFin', ganador, asalto: this.asalto });
    if (this.victorias[ganador]! >= this.reglas.asaltosParaGanar) {
      this.fase = 'fin';
      this.ganador = ganador;
      this.emitir({ tipo: 'combateFin', ganador });
    } else {
      this.fase = 'entreAsaltos';
      this.cuentaAsalto = this.reglas.pausaEntreAsaltosTicks;
    }
  }

  /** Huella del estado completo: si dos simulaciones dan la misma huella, son idénticas. */
  huella(): string {
    const partes: (string | number)[] = [this.tick, this.rng.estado, this.fase, this.asalto, ...this.victorias, this.pausaImpacto];
    for (const l of this.luchadores) {
      partes.push(l.pos.x, l.pos.z, l.yaw, l.vel.x, l.vel.z, l.vida, l.estamina, l.estado, l.t, l.ataque?.dir ?? '-', l.bloqueando ? 1 : 0);
    }
    const s = partes.join('|');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  liberar(): void {
    this.mundo.free();
  }
}
