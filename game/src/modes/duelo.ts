import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Comando, DireccionAtaque, Zona } from '../core/comandos.ts';
import { BusEventos, type EventoJuego, type Vec3 } from '../core/eventos.ts';
import { adelante, clamp, derechaDe, difAngulo, distSegmentos, lerp, lerpV, localAMundo, punto as pprod, resta, v3, yawHacia } from '../core/matematica.ts';
import { Rng } from '../core/rng.ts';
import {
  ARMADURAS, ARMAS, ASISTENCIA, ESCUDOS, REGLAS, REGLAS_PARTIDA_BASE, armaConVariante, golpeDe,
  type Armadura, type Hueco, type ModoAsistencia, type Reglas, type ReglasPartida,
} from '../combat/datos.ts';
import type { DefinicionCaballero } from '../characters/equipo.ts';
import { BUSCA_HUECOS, calcularDanio, puedeResbalar } from '../combat/danio.ts';
import { costeAccion, regenPorTick } from '../combat/estamina.ts';
import {
  crearLuchador, ESPEJO, FUERA_DE_COMBATE, hojaMundo, huecosMundo, pesoCargado, usaEscudo, zonasMundo,
  type AtaqueEnCurso, type Luchador,
} from '../combat/luchador.ts';
import { mezclaPoses, poseAtaque, poseBloqueo, poseGuardia, poseRemate, type PoseArma } from '../combat/poses.ts';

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
  /** Equipo (bando). Por defecto, cada luchador va solo (todos contra todos / duelo). */
  equipo?: number;
  secundaria?: string | null;
  /** Escudo en el brazo; si no se indica, el de la definición de la Armería. null: sin escudo. */
  escudo?: string | null;
  /** Variante de cabeza (por ejemplo, hoja de hacha en el hacha de armas). */
  varianteArma?: string;
  /** Poste de práctica: no muere. */
  inmortal?: boolean;
}
export type Campo = 'liza' | 'arena';
export interface ConfigDuelo {
  semilla: number;
  luchadores: ConfigLuchador[];
  /** Reglas configurables (sección 12); lo que falte, de `reglas.json`. */
  reglas?: Partial<ReglasPartida>;
  campo?: Campo;
}

/** Medidas de la liza cercada del duelo (para quien dibuja la valla). */
export const LIZA = REGLAS.campos.liza;
const RADIO_CAPSULA = 0.34;
const MEDIA_ALTURA = 0.56;
const ALTURA_CENTRO = RADIO_CAPSULA + MEDIA_ALTURA;
const FR_HOJA = [0.25, 0.5, 0.75, 0.88, 1.0];

export type FaseCombate = 'combate' | 'entreAsaltos' | 'fin';

/** Lo que otro luchador puede "ver" de ti en un paso: la IA lo lee con retraso. */
export interface Apariencia {
  estado: Luchador['estado'];
  t: number;
  dir: DireccionAtaque | null;
  preparacion: number;
  bloqueando: boolean;
  pos: Vec3;
  /** A quién encara (para saber si el ataque va contra uno). */
  rival: number;
}

/** Arma en el suelo tras un desarme: cae con física sencilla y se puede recoger. */
export interface ArmaSuelta {
  id: number;
  arma: string;
  variante?: string;
  dueno: number;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  yaw: number;
  prevYaw: number;
  giro: number;
  inclinacion: number;
  enSuelo: boolean;
}

interface Contacto { zona: Zona; punto: Vec3; hueco: Hueco | null; coseno: number; fraccion: number; ataque: AtaqueEnCurso }

/**
 * La simulación del combate: 60 pasos fijos por segundo, determinista (misma semilla + mismos
 * comandos → mismo combate), para 2 a 6 caballeros en equipos o todos contra todos. No sabe nada
 * de dibujo, sonido ni de quién da las órdenes.
 */
export class Duelo {
  readonly reglas: Reglas = REGLAS;
  readonly partida: ReglasPartida;
  readonly bus = new BusEventos();
  readonly rng: Rng;
  readonly luchadores: Luchador[];
  readonly eventosPaso: EventoJuego[] = [];
  readonly numEquipos: number;
  readonly asaltosParaGanar: number;
  readonly campo: Campo;
  readonly dimCampo: { semiEjeX: number; semiEjeZ: number; postes: number; alto: number };
  armasSueltas: ArmaSuelta[] = [];
  tick = 0;
  pausaImpacto = 0;
  fase: FaseCombate = 'combate';
  asalto = 1;
  /** Asaltos ganados por cada equipo. */
  victorias: number[];
  ganador = -1;
  /** Pasos jugados en el asalto actual. */
  tickAsalto = 0;
  private cuentaAsalto = 0;
  private esperaRemate = -1;
  private perdonados = new Set<number>();
  private sigArma = 1;
  private mundo: RAPIER.World;
  private cuerpos: RAPIER.RigidBody[] = [];
  private colisionadores: RAPIER.Collider[] = [];
  private controladores: RAPIER.KinematicCharacterController[] = [];
  private historial: Apariencia[][];
  private ultimoGolpeRecibido: number[];
  static readonly LARGO_HISTORIAL = 90;

  constructor(readonly config: ConfigDuelo) {
    this.rng = new Rng(config.semilla);
    const r = this.reglas;
    this.partida = { ...REGLAS_PARTIDA_BASE, ...(config.reglas ?? {}) };
    this.asaltosParaGanar = Math.max(1, Math.ceil(this.partida.asaltos / 2));
    this.campo = config.campo ?? 'liza';
    this.dimCampo = r.campos[this.campo];
    this.luchadores = config.luchadores.map((c, i) => {
      const arma = armaConVariante(c.arma, c.varianteArma);
      const armadura = c.armaduraDatos ?? ARMADURAS[c.armadura];
      if (!armadura) throw new Error(`Armadura desconocida: ${c.armadura}`);
      if (c.secundaria && !ARMAS[c.secundaria]) throw new Error(`Arma desconocida: ${c.secundaria}`);
      const escudoId = c.escudo === undefined ? (c.definicion && c.definicion.escudo !== 'ninguno' ? c.definicion.escudo : null) : c.escudo;
      const escudo = escudoId ? ESCUDOS[escudoId] ?? null : null;
      return crearLuchador({
        id: i, equipo: c.equipo ?? i, nombre: c.nombre, arma, armaId: c.arma, secundaria: c.secundaria ?? null,
        ...(c.varianteArma ? { varianteArma: c.varianteArma } : {}),
        escudo, escudoId: escudo ? escudoId : null, armadura, asistencia: c.asistencia, inmortal: !!c.inmortal,
      }, r.vidaMax, r.estaminaMax);
    });
    this.numEquipos = Math.max(...this.luchadores.map((l) => l.equipo)) + 1;
    this.victorias = new Array(this.numEquipos).fill(0);
    this.historial = this.luchadores.map(() => []);
    this.ultimoGolpeRecibido = this.luchadores.map(() => -999);

    this.mundo = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.mundo.timestep = 1 / r.ticksPorSegundo;
    this.crearVallas();
    for (let i = 0; i < this.luchadores.length; i++) {
      const cuerpo = this.mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, ALTURA_CENTRO, 0));
      const col = this.mundo.createCollider(RAPIER.ColliderDesc.capsule(MEDIA_ALTURA, RADIO_CAPSULA), cuerpo);
      const ctrl = this.mundo.createCharacterController(0.02);
      ctrl.setSlideEnabled(true);
      ctrl.setUp({ x: 0, y: 1, z: 0 });
      this.cuerpos.push(cuerpo);
      this.colisionadores.push(col);
      this.controladores.push(ctrl);
    }
    this.colocarParaAsalto();
    this.mundo.step();
  }

  /** Miembros de un equipo. */
  delEquipo(e: number): Luchador[] {
    return this.luchadores.filter((l) => l.equipo === e);
  }
  enemigos(l: Luchador): Luchador[] {
    return this.luchadores.filter((o) => o.equipo !== l.equipo);
  }
  activo(l: Luchador): boolean {
    return !FUERA_DE_COMBATE.includes(l.estado);
  }

  private crearVallas(): void {
    const { semiEjeX: a, semiEjeZ: b, postes: n, alto } = this.dimCampo;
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

  /** Posiciones de salida: el duelo, de frente; los equipos, en dos filas; todos contra todos, en corro. */
  private posicionesSalida(): Vec3[] {
    const n = this.luchadores.length;
    const amplio = this.campo === 'arena';
    if (n === 2 && this.numEquipos === 2) return [v3(-3, 0, 0), v3(3, 0, 0)];
    const porEquipo = new Map<number, number[]>();
    this.luchadores.forEach((l) => porEquipo.set(l.equipo, [...(porEquipo.get(l.equipo) ?? []), l.id]));
    const pos: Vec3[] = new Array(n);
    if (this.numEquipos === 2) {
      const sep = amplio ? 6 : 3.6;
      for (const [e, ids] of porEquipo) {
        ids.forEach((id, k) => (pos[id] = v3(e === 0 ? -sep : sep, 0, (k - (ids.length - 1) / 2) * 2.4)));
      }
      return pos;
    }
    // Corro: cada equipo en su sector.
    const R = amplio ? 7 : 4.2;
    const equipos = [...porEquipo.keys()].sort((a, b) => a - b);
    equipos.forEach((e, k) => {
      const ids = porEquipo.get(e)!;
      const ang0 = (k / equipos.length) * Math.PI * 2;
      ids.forEach((id, j) => {
        const ang = ang0 + (j - (ids.length - 1) / 2) * 0.35;
        pos[id] = v3(Math.cos(ang) * R, 0, Math.sin(ang) * R * 0.75);
      });
    });
    return pos;
  }

  private colocarParaAsalto(): void {
    const r = this.reglas;
    const posiciones = this.posicionesSalida();
    this.armasSueltas = [];
    this.perdonados.clear();
    this.esperaRemate = -1;
    this.tickAsalto = 0;
    this.luchadores.forEach((l, i) => {
      const p = posiciones[i]!;
      // Mira al enemigo más cercano.
      let mejor: Vec3 | null = null, dmin = Infinity;
      this.luchadores.forEach((o, j) => {
        if (o.equipo === l.equipo) return;
        const q = posiciones[j]!;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < dmin) { dmin = d; mejor = q; }
      });
      const objetivo: Vec3 = mejor ?? v3();
      l.pos = { ...p };
      l.prevPos = { ...p };
      l.yaw = l.prevYaw = yawHacia(objetivo.x - p.x, objetivo.z - p.z);
      l.vel = v3();
      l.empuje = v3();
      l.vida = r.vidaMax;
      l.estamina = r.estaminaMax;
      l.ticksDesdeGasto = 999;
      // Cada asalto empieza con las armas propias en la mano.
      const c = this.config.luchadores[i]!;
      l.principal = c.arma;
      l.secundaria = c.secundaria ?? null;
      this.equipar(l, 'principal');
      this.cambiarEstado(l, 'libre');
      l.ataque = null;
      l.encadenarPedido = null;
      l.bloqueando = false;
      l.contraHasta = -1;
      l.pareja = -1;
      l.rival = -1;
      l.pose = l.posePrev = poseGuardia(l.arma.clase);
      l.hoja = hojaMundo(l.pos, l.yaw, l.pose, l.arma);
      l.hojaPrev = { ...l.hoja };
      this.cuerpos[i]?.setTranslation({ x: p.x, y: ALTURA_CENTRO, z: p.z }, true);
      this.cuerpos[i]?.setNextKinematicTranslation({ x: p.x, y: ALTURA_CENTRO, z: p.z });
    });
  }

  /** Pone en la mano la principal, la secundaria o los puños. */
  private equipar(l: Luchador, cual: Luchador['activa']): void {
    const c = this.config.luchadores[l.id]!;
    const id = cual === 'principal' ? l.principal : cual === 'secundaria' ? l.secundaria : 'punos';
    const real = id ?? 'punos';
    l.activa = id ? cual : 'punos';
    l.armaId = real;
    l.arma = real === c.arma ? armaConVariante(real, c.varianteArma) : ARMAS[real]!;
    l.agarre = 'normal';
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

  private distancia(a: Luchador, b: Luchador): number {
    return Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
  }

  /** El rival que encara cada uno: el enemigo activo más cercano, con preferencia por el que le ataca. */
  private elegirRivales(): void {
    for (const l of this.luchadores) {
      let mejor = -1, mejorP = Infinity;
      for (const o of this.luchadores) {
        if (o.equipo === l.equipo || !this.activo(o)) continue;
        let p = this.distancia(l, o);
        if (o.rival === l.id && (o.estado === 'preparacion' || o.estado === 'golpe')) p -= 1.5;
        if (p < mejorP) { mejorP = p; mejor = o.id; }
      }
      l.rival = mejor;
    }
  }

  /** Avanza un paso fijo. `comandos[i]` es la orden del luchador i. */
  paso(comandos: readonly Comando[]): void {
    this.eventosPaso.length = 0;
    this.tick++;
    for (const l of this.luchadores) {
      l.prevPos = { ...l.pos };
      l.prevYaw = l.yaw;
      l.posePrev = l.pose;
      l.hojaPrev = l.hoja;
    }
    for (const a of this.armasSueltas) {
      a.prevPos = { ...a.pos };
      a.prevYaw = a.yaw;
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
    if (activos) this.tickAsalto++;
    this.elegirRivales();
    this.luchadores.forEach((l, i) => this.actualizarLuchador(l, activos ? comandos[i] ?? null : null));
    this.mover();
    this.moverArmasSueltas();
    for (const l of this.luchadores) this.actualizarPose(l);
    if (activos) {
      this.resolverChoques();
      // Se detectan todos los contactos antes de aplicarlos: si dos golpean a la vez, es un intercambio justo.
      const contactos: [Luchador, Luchador, Contacto][] = [];
      for (const at of this.luchadores) {
        let mejor: [Luchador, Contacto] | null = null;
        let dmin = Infinity;
        for (const de of this.luchadores) {
          if (de.equipo === at.equipo || !this.golpeable(de)) continue;
          const c = this.detectarContacto(at, de);
          if (!c) continue;
          const d = this.distancia(at, de);
          if (d < dmin) { dmin = d; mejor = [de, c]; }
        }
        if (mejor) contactos.push([at, mejor[0], mejor[1]]);
      }
      for (const [at, de, c] of contactos) this.aplicarContacto(at, de, c);
      for (const l of this.luchadores) this.resolverPatada(l);
    }
    for (const l of this.luchadores) {
      l.ticksDesdeGasto++;
      if (this.activo(l)) l.estamina = Math.min(this.reglas.estaminaMax, l.estamina + regenPorTick(pesoCargado(l), l.ticksDesdeGasto, l.bloqueando));
      // El poste de práctica se recupera si nadie le golpea un rato.
      if (l.inmortal && this.tick - this.ultimoGolpeRecibido[l.id]! > 150) l.vida = this.reglas.vidaMax;
    }
    this.comprobarCaidas();
    if (activos) this.comprobarFinAsalto();
    this.guardarHistorial();
  }

  private golpeable(l: Luchador): boolean {
    return this.activo(l) && l.estado !== 'remate';
  }

  private guardarHistorial(): void {
    this.luchadores.forEach((l, i) => {
      const h = this.historial[i]!;
      h.push({
        estado: l.estado, t: l.t, dir: l.ataque?.dir ?? null,
        preparacion: l.ataque?.tiempos.preparacion ?? 0, bloqueando: l.bloqueando, pos: { ...l.pos }, rival: l.rival,
      });
      if (h.length > Duelo.LARGO_HISTORIAL) h.shift();
    });
  }

  private iniciarAtaque(l: Luchador, dir: DireccionAtaque, encadenado: number, desde?: PoseArma): void {
    const r = this.reglas;
    const clave = dir === 'estocada' ? 'estocada' : 'corte';
    const base = l.arma.tiempos[clave];
    const ag = l.arma.agarres[l.agarre] ?? l.arma.agarres.normal!;
    const golpe = golpeDe(l.arma, l.agarre, clave);
    const coste = costeAccion(l.arma.estamina[clave], pesoCargado(l), encadenado);
    const cansado = l.estamina < coste;
    let prep = base.preparacion * (ag.tiempo ?? 1);
    if (encadenado > 0) prep *= r.combate.encadenadoPreparacion;
    if (this.tick <= l.contraHasta) prep *= r.combate.contraataquePreparacion;
    if (cansado) prep *= r.estamina.lentitudSinEstamina;
    const tiempos = {
      preparacion: Math.max(4, Math.round(prep)),
      golpe: base.golpe,
      recuperacion: Math.round(base.recuperacion * (cansado ? r.estamina.lentitudSinEstamina : 1)),
    };
    this.gastar(l, coste);
    l.ataque = {
      dir, apunte: l.dirComando, tipo: golpe.tipo, danio: golpe.danio, tiempos, encadenado, acerto: false,
      aturde: !!ag.aturde && golpe.tipo === 'contundente', gancho: !!ag.gancho && clave === 'corte',
      ...(desde ? { desde } : {}),
    };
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
        const rendido = this.rendidoCerca(l);
        if (rendido && (c.atacar || c.estocada) && this.partida.remates) {
          this.empezarRemate(l, rendido);
        } else if (rendido && c.gesto) {
          this.perdonados.add(rendido.id);
          this.emitir({ tipo: 'perdon', atacante: l.id, defensor: rendido.id });
        } else if (c.esquivar && l.estamina > 1) {
          const dx = c.mx, dz = c.mz;
          const f = adelante(c.yaw), d = derechaDe(c.yaw);
          let dir = dx === 0 && dz === 0 ? { x: -f.x, y: 0, z: -f.z } : { x: d.x * dx + f.x * dz, y: 0, z: d.z * dx + f.z * dz };
          const n = Math.hypot(dir.x, dir.z) || 1;
          dir = { x: dir.x / n, y: 0, z: dir.z / n };
          l.esquivaDir = dir;
          this.gastar(l, costeAccion(r.estamina.esquiva, pesoCargado(l)));
          this.cambiarEstado(l, 'esquiva', r.movimiento.esquivaTicks);
          this.emitir({ tipo: 'esquiva', luchador: l.id });
        } else if (c.patada) {
          this.gastar(l, costeAccion(r.estamina.patada, pesoCargado(l)));
          l.patadaAcerto = false;
          const p = rc.patada;
          this.cambiarEstado(l, 'patada', p.preparacion + p.golpe + p.recuperacion);
        } else if (c.agarre) {
          this.pedirAgarre(l);
        } else if (c.secundaria) {
          this.pedirCambioArma(l);
        } else if (pedidoAtaque) {
          this.iniciarAtaque(l, pedidoAtaque, 0);
        }
        break;
      }
      case 'preparacion': {
        const a = l.ataque!;
        if (c?.finta) {
          this.gastar(l, costeAccion(r.estamina.finta, pesoCargado(l)));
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
      case 'cambioArma': {
        if (l.t >= l.dur) {
          const destino: Luchador['activa'] = l.activa === 'principal' ? 'secundaria' : l.activa === 'secundaria' ? (l.principal ? 'principal' : 'punos') : l.secundaria ? 'secundaria' : 'principal';
          this.equipar(l, destino);
          this.emitir({ tipo: 'cambioArma', luchador: l.id, arma: l.armaId });
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'recogiendo': {
        if (l.t >= l.dur) {
          const a = this.armaCerca(l);
          if (a) {
            this.armasSueltas = this.armasSueltas.filter((x) => x !== a);
            if (!l.principal) { l.principal = a.arma; this.equipar(l, 'principal'); }
            else { l.secundaria = a.arma; this.equipar(l, 'secundaria'); }
            this.emitir({ tipo: 'recoger', luchador: l.id, arma: a.arma });
          }
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'remate': {
        const v = this.luchadores[l.pareja];
        if (l.t >= l.dur || !v) {
          if (v) {
            v.vida = 0;
            v.pareja = -1;
            this.cambiarEstado(v, 'caido');
            this.emitir({ tipo: 'caida', luchador: v.id });
          }
          l.pareja = -1;
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'rebote': case 'aturdido': case 'tambaleo': case 'esquiva': case 'patada': case 'agarre': {
        if (l.t >= l.dur) {
          l.ataque = null;
          this.cambiarEstado(l, 'libre');
        }
        break;
      }
      case 'caido': case 'rendido': case 'rematado':
        break;
    }

    // Giro: limitado durante el golpe para que no se pueda "barrer" girando.
    const quieto: Luchador['estado'][] = ['caido', 'aturdido', 'tambaleo', 'rendido', 'rematado', 'remate'];
    if (c && !quieto.includes(l.estado)) {
      const m = r.movimiento;
      const maxGiro = ((l.estado === 'golpe' ? m.giroGolpeGradosSeg : m.giroLibreGradosSeg) * Math.PI) / 180 / r.ticksPorSegundo;
      l.yaw += clamp(difAngulo(l.yaw, c.yaw), -maxGiro, maxGiro);
    }
    if (l.estado === 'remate') {
      const v = this.luchadores[l.pareja];
      if (v) l.yaw += difAngulo(l.yaw, yawHacia(v.pos.x - l.pos.x, v.pos.z - l.pos.z)) * 0.2;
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
      if (c && !['caido', 'rendido', 'rematado', 'remate'].includes(l.estado)) {
        let mx = c.mx, mz = c.mz;
        const n = Math.hypot(mx, mz);
        if (n > 1) { mx /= n; mz /= n; }
        const corre = c.correr && mz > 0.3 && l.estado === 'libre' && !l.bloqueando && l.estamina > 1;
        let v = corre ? m.correr : m.caminar;
        if (corre) { l.estamina = Math.max(0, l.estamina - r.estamina.correrPorSeg / r.ticksPorSegundo); l.ticksDesdeGasto = 0; }
        if (mz < 0) mz *= m.atras;
        const mult: Partial<Record<Luchador['estado'], number>> = {
          preparacion: m.preparando, golpe: m.golpeando, recuperacion: m.recuperando,
          rebote: 0.3, aturdido: 0.15, tambaleo: 0.25, patada: 0.2, agarre: 0.6, cambioArma: 0.5, recogiendo: 0.1,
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

  private pedirAgarre(l: Luchador): void {
    const rc = this.reglas.combate;
    // Sin arma en la mano, R recoge la que haya cerca.
    if (l.activa === 'punos' || !l.principal) {
      if (this.armaCerca(l)) { this.cambiarEstado(l, 'recogiendo', rc.recogerTicks); return; }
    }
    const claves = Object.keys(l.arma.agarres);
    if (claves.length < 2) return;
    l.agarre = claves[(claves.indexOf(l.agarre) + 1) % claves.length]!;
    this.cambiarEstado(l, 'agarre', rc.cambioAgarreTicks);
    this.emitir({ tipo: 'agarre', luchador: l.id, agarre: l.agarre, nombre: l.arma.agarres[l.agarre]!.nombre });
  }

  private pedirCambioArma(l: Luchador): void {
    const puede = (l.activa === 'principal' && l.secundaria) || (l.activa === 'secundaria' && l.principal) || (l.activa === 'punos' && (l.secundaria || l.principal));
    if (puede) this.cambiarEstado(l, 'cambioArma', this.reglas.combate.cambioArmaTicks);
  }

  /** Arma en el suelo al alcance de la mano. */
  armaCerca(l: Luchador): ArmaSuelta | null {
    let mejor: ArmaSuelta | null = null, dmin = this.reglas.combate.alcanceRecoger;
    for (const a of this.armasSueltas) {
      if (!a.enSuelo) continue;
      const d = Math.hypot(a.pos.x - l.pos.x, a.pos.z - l.pos.z);
      if (d <= dmin) { dmin = d; mejor = a; }
    }
    return mejor;
  }

  /** Enemigo rendido al alcance y de frente (para rematarlo o perdonarlo). */
  rendidoCerca(l: Luchador): Luchador | null {
    for (const o of this.luchadores) {
      if (o.equipo === l.equipo || o.estado !== 'rendido' || o.pareja >= 0 || this.perdonados.has(o.id)) continue;
      const d = this.distancia(l, o);
      const ang = Math.abs(difAngulo(l.yaw, yawHacia(o.pos.x - l.pos.x, o.pos.z - l.pos.z)));
      if (d <= this.reglas.partida.alcanceRemate && ang < 1.3) return o;
    }
    return null;
  }

  /** ¿Lo ha perdonado alguien? */
  perdonado(id: number): boolean {
    return this.perdonados.has(id);
  }

  private empezarRemate(l: Luchador, v: Luchador): void {
    const dur = this.reglas.partida.remateTicks;
    l.pareja = v.id;
    v.pareja = l.id;
    l.ataque = null;
    this.cambiarEstado(l, 'remate', dur);
    this.cambiarEstado(v, 'rematado', dur);
    this.emitir({ tipo: 'remate', atacante: l.id, defensor: v.id });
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

  /** Física sencilla y determinista de las armas caídas: vuelo, rebote, rozamiento y valla. */
  private moverArmasSueltas(): void {
    const dt = 1 / this.reglas.ticksPorSegundo;
    const { semiEjeX: A, semiEjeZ: B } = this.dimCampo;
    for (const a of this.armasSueltas) {
      if (!a.enSuelo) {
        a.vel.y -= 9.8 * dt;
        a.yaw += a.giro * dt;
        a.inclinacion = Math.min(1, a.inclinacion + dt * 2.5);
      } else {
        a.vel.x *= 0.82;
        a.vel.z *= 0.82;
      }
      a.pos = { x: a.pos.x + a.vel.x * dt, y: a.pos.y + a.vel.y * dt, z: a.pos.z + a.vel.z * dt };
      if (a.pos.y <= 0.03) {
        a.pos.y = 0.03;
        if (Math.abs(a.vel.y) > 1.2) { a.vel.y = -a.vel.y * 0.3; a.giro *= 0.5; }
        else { a.vel.y = 0; a.enSuelo = true; a.inclinacion = 1; }
      }
      const e = (a.pos.x / (A - 0.4)) ** 2 + (a.pos.z / (B - 0.4)) ** 2;
      if (e > 1) {
        const k = 1 / Math.sqrt(e);
        a.pos.x *= k;
        a.pos.z *= k;
        a.vel.x *= -0.3;
        a.vel.z *= -0.3;
      }
    }
  }

  private desarmar(l: Luchador, por: Luchador, punto: Vec3): void {
    if (l.activa === 'punos' || l.inmortal) return;
    const id = l.armaId;
    const c = this.config.luchadores[l.id]!;
    const sale = { x: l.pos.x - por.pos.x, z: l.pos.z - por.pos.z };
    const n = Math.hypot(sale.x, sale.z) || 1;
    const fuerza = this.rng.rango(1.6, 3.2);
    const lateral = this.rng.rango(-1.2, 1.2);
    this.armasSueltas.push({
      id: this.sigArma++, arma: id, ...(id === c.arma && c.varianteArma ? { variante: c.varianteArma } : {}), dueno: l.id,
      pos: { x: l.hoja.mango.x, y: Math.max(0.6, l.hoja.mango.y), z: l.hoja.mango.z }, prevPos: { ...l.hoja.mango },
      vel: { x: (sale.x / n) * fuerza - (sale.z / n) * lateral, y: this.rng.rango(1.5, 3), z: (sale.z / n) * fuerza + (sale.x / n) * lateral },
      yaw: l.yaw, prevYaw: l.yaw, giro: this.rng.rango(-9, 9), inclinacion: 0, enSuelo: false,
    });
    if (l.activa === 'principal') l.principal = null;
    else l.secundaria = null;
    this.equipar(l, 'punos');
    l.ataque = null;
    por.stats.desarmes++;
    this.cambiarEstado(l, 'tambaleo', 28);
    this.emitir({ tipo: 'desarme', luchador: l.id, por: por.id, arma: id, punto });
  }

  /** Pose del arma en un instante fraccionario del paso actual (fr en [0,1]: 0 = paso anterior, 1 = este paso). */
  poseEn(l: Luchador, fr = 1): PoseArma {
    const t = l.t - 1 + fr;
    const a = l.ataque;
    const clase = l.arma.clase;
    switch (l.estado) {
      case 'preparacion':
        return poseAtaque(a!.dir, 0, t / a!.tiempos.preparacion, a!.desde, clase, a!.apunte);
      case 'golpe':
        return poseAtaque(a!.dir, 1, t / a!.tiempos.golpe, undefined, clase, a!.apunte);
      case 'recuperacion':
        return poseAtaque(a!.dir, 2, t / a!.tiempos.recuperacion, undefined, clase, a!.apunte);
      case 'rebote': case 'aturdido': {
        return mezclaPoses(l.posePrev, poseGuardia(clase), Math.min(1, t / 10));
      }
      case 'remate':
        return poseRemate(t / Math.max(1, l.dur), clase);
      case 'rendido': case 'rematado': case 'recogiendo': case 'cambioArma':
        return mezclaPoses(l.posePrev, poseBloqueo('abajo', clase), 0.15);
      case 'libre':
        if (l.bloqueando) {
          const dir = ASISTENCIA[l.asistencia].direccionBloqueo === 'auto' ? this.direccionBloqueoAuto(l) : l.dirBloqueo;
          return mezclaPoses(l.posePrev, poseBloqueo(dir, clase), 0.45);
        }
        return mezclaPoses(l.posePrev, poseGuardia(clase), 0.25);
      default:
        return mezclaPoses(l.posePrev, poseGuardia(clase), 0.2);
    }
  }

  /** En Asistido y Clásico el bloqueo se orienta solo hacia el ataque del rival que le amenaza. */
  direccionBloqueoAuto(l: Luchador): string {
    const amenaza = this.atacanteDe(l);
    const d = amenaza?.ataque?.dir;
    if (!d || d === 'estocada') return 'derecha';
    return ESPEJO[d];
  }

  /** El enemigo que está atacando a `l` (el más cercano), si lo hay. */
  atacanteDe(l: Luchador): Luchador | null {
    let mejor: Luchador | null = null, dmin = Infinity;
    for (const o of this.luchadores) {
      if (o.equipo === l.equipo || !o.ataque || (o.estado !== 'preparacion' && o.estado !== 'golpe')) continue;
      const d = this.distancia(l, o) - (o.rival === l.id ? 1 : 0);
      if (d < dmin) { dmin = d; mejor = o; }
    }
    return mejor;
  }

  private actualizarPose(l: Luchador): void {
    l.pose = this.poseEn(l, 1);
    l.hoja = hojaMundo(l.pos, l.yaw, l.pose, l.arma, l.agarre);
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

  /** Choque de hojas: si dos armas en pleno golpe se cruzan, rebotan las dos (sección 9). */
  private resolverChoques(): void {
    const cfg = this.reglas.combate.choqueHojas;
    const ls = this.luchadores;
    for (let i = 0; i < ls.length; i++) {
      for (let j = i + 1; j < ls.length; j++) {
        const a = ls[i]!, b = ls[j]!;
        if (a.equipo === b.equipo || a.estado !== 'golpe' || b.estado !== 'golpe' || a.ataque?.acerto || b.ataque?.acerto) continue;
        if (a.activa === 'punos' || b.activa === 'punos') continue;
        const d = distSegmentos(a.hoja.mango, a.hoja.punta, b.hoja.mango, b.hoja.punta);
        if (d > cfg.distancia) continue;
        for (const l of [a, b]) {
          l.ataque!.acerto = true;
          l.stats.choques++;
          this.cambiarEstado(l, 'rebote', cfg.reboteTicks);
        }
        a.empuje = this.empujeDesde(b, a, 1.2);
        b.empuje = this.empujeDesde(a, b, 1.2);
        this.pausaImpacto = this.reglas.combate.pausaImpactoTicks;
        this.emitir({ tipo: 'choque', a: a.id, b: b.id, punto: lerpV(a.hoja.punta, b.hoja.punta, 0.5) });
      }
    }
  }

  private detectarContacto(at: Luchador, de: Luchador): Contacto | null {
    if (at.estado !== 'golpe' || !at.ataque || at.ataque.acerto) return null;
    const S = this.reglas.subpasosImpacto;
    const ag = at.arma.agarres[at.agarre];
    const precision = (ag?.precision ?? at.arma.precision) * (at.ataque.dir === 'estocada' ? 1 : 0.6);
    const buscaHuecos = BUSCA_HUECOS.includes(at.ataque.tipo) && de.armadura.huecos.length > 0;
    // ¿Llega de frente o por la espalda? (la rendija solo se ve de frente; la corva, por detrás)
    const angAt = Math.abs(difAngulo(de.yaw, yawHacia(at.pos.x - de.pos.x, at.pos.z - de.pos.z)));
    let prevPuntos: Vec3[] | null = null;
    for (let s = 0; s <= S; s++) {
      const fr = s / S;
      const posA = lerpV(at.prevPos, at.pos, fr);
      const yawA = at.prevYaw + difAngulo(at.prevYaw, at.yaw) * fr;
      const h = hojaMundo(posA, yawA, this.poseEn(at, fr), at.arma, at.agarre);
      const puntos = FR_HOJA.map((k) => lerpV(h.mango, h.punta, k));
      if (prevPuntos && s > 0) {
        const posD = lerpV(de.prevPos, de.pos, fr);
        const yawD = de.prevYaw + difAngulo(de.prevYaw, de.yaw) * fr;
        const segs: [Vec3, Vec3, number][] = puntos.map((p, i) => [prevPuntos![i]!, p, FR_HOJA[i]!]);
        segs.push([h.mango, h.punta, 0.6]);
        // 1. Huecos de la armadura: pequeños, solo para la punta y el pico.
        if (buscaHuecos) {
          for (const z of huecosMundo(posD, yawD, precision)) {
            if (!de.armadura.huecos.includes(z.hueco!)) continue;
            if (z.desde === 'frente' && angAt > 1.05) continue;
            if (z.desde === 'detras' && angAt < 1.75) continue;
            for (const [p, q, f] of segs) {
              if (distSegmentos(p, q, z.a, z.b) - z.r <= 0) {
                return { zona: z.zona, punto: q, hueco: z.hueco!, coseno: 1, fraccion: f, ataque: at.ataque };
              }
            }
          }
        }
        // 2. El cuerpo.
        const zonas = zonasMundo(posD, yawD, de.pose, this.extensionPatada(de));
        let mejor: { zona: Zona; holgura: number; punto: Vec3; seg: [Vec3, Vec3, number]; z: typeof zonas[number] } | null = null;
        // Si la cabeza del arma (maza, martillo, hacha) toca en el mismo instante que el mango, manda la cabeza.
        const inicioCabeza = 1 - at.arma.cabeza - 0.02;
        for (const z of zonas) {
          for (const sg of segs) {
            const d = distSegmentos(sg[0], sg[1], z.a, z.b) - (z.r + 0.02);
            const orden = d - (sg[2] >= inicioCabeza ? 0.2 : 0);
            if (d <= 0 && (!mejor || orden < mejor.holgura)) mejor = { zona: z.zona, holgura: orden, punto: sg[1], seg: sg, z };
          }
        }
        if (mejor) {
          // Ángulo del golpe contra la superficie: velocidad del punto de la hoja frente a la normal del volumen.
          const vel = resta(mejor.seg[1], mejor.seg[0]);
          const ab = resta(mejor.z.b, mejor.z.a);
          const t = clamp(pprod(resta(mejor.punto, mejor.z.a), ab) / Math.max(1e-6, pprod(ab, ab)), 0, 1);
          const nrm = resta(mejor.punto, lerpV(mejor.z.a, mejor.z.b, t));
          const lv = Math.hypot(vel.x, vel.y, vel.z), ln = Math.hypot(nrm.x, nrm.y, nrm.z);
          const coseno = lv < 1e-4 || ln < 1e-4 ? 1 : Math.abs(pprod(vel, nrm)) / (lv * ln);
          return { zona: mejor.zona, punto: mejor.punto, hueco: null, coseno, fraccion: mejor.seg[2], ataque: at.ataque };
        }
      }
      prevPuntos = puntos;
    }
    return null;
  }

  private aplicarContacto(at: Luchador, de: Luchador, c: Contacto): void {
    const r = this.reglas, rc = r.combate;
    const a = c.ataque;
    if (a.acerto) return;
    a.acerto = true;
    const { punto, zona } = c;
    const asist = ASISTENCIA[de.asistencia];
    const escudo = usaEscudo(de) ? de.escudo : null;
    // ¿Está de frente para bloquear? (el escudo cubre un ángulo más amplio)
    const haciaAt = yawHacia(at.pos.x - de.pos.x, at.pos.z - de.pos.z);
    const relAt = difAngulo(de.yaw, haciaAt);
    const angulo = rc.anguloBloqueoGrados + (escudo?.anguloExtra ?? 0);
    const deFrente = Math.abs(relAt) <= ((angulo / 2) * Math.PI) / 180;
    const dirOk = asist.direccionBloqueo === 'auto' || a.dir === 'estocada' || de.dirBloqueo === ESPEJO[a.dir] || !!escudo;
    if (de.estado === 'libre' && de.bloqueando && deFrente && dirOk && de.activa !== 'punos') {
      if (this.tick - de.bloqueoInicio <= asist.ventanaParadaTicks + (escudo?.ventanaParadaExtra ?? 0)) {
        de.stats.paradas++;
        de.contraHasta = this.tick + rc.ventanaContraataqueTicks;
        at.ataque = null;
        this.cambiarEstado(at, 'aturdido', rc.aturdimientoParadaTicks);
        at.empuje = this.empujeDesde(de, at, 2.2);
        this.pausaImpacto = rc.pausaImpactoTicks;
        this.emitir({ tipo: 'parada', atacante: at.id, defensor: de.id, punto });
        // Una buena parada puede arrancar el arma de las manos del atacante.
        if (this.rng.prob(de.arma.desarme)) this.desarmar(at, de, punto);
        return;
      }
      const gasto = a.danio * r.estamina.bloqueoPorDanio * at.arma.costeBloqueoRival * (escudo?.costeBloqueo ?? 1);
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
    // El escudo tapa solo los golpes que llegan por su lado (la izquierda del defensor).
    const libreParaCubrir = !['esquiva', 'aturdido', 'tambaleo', 'patada', 'rendido'].includes(de.estado);
    if (escudo && libreParaCubrir && relAt > 0.15 && relAt < 2.0 && escudo.cubre.includes(zona) && this.rng.prob(escudo.probCubrir)) {
      this.cambiarEstado(at, 'rebote', Math.round(a.tiempos.recuperacion * 0.5 + rc.rebotePorBloqueoTicks));
      at.ataque = null;
      this.emitir({ tipo: 'cubierto', atacante: at.id, defensor: de.id, punto });
      return;
    }
    // Golpe con el asta en vez de con la cabeza del arma: contundente y flojo.
    let tipo = a.tipo, base = a.danio;
    const conAsta = at.arma.cabeza < 1 && c.fraccion < 1 - at.arma.cabeza - 0.02 && a.dir !== 'estocada';
    if (conAsta) { tipo = 'contundente'; base *= rc.danioAsta; }
    const capas = de.armadura.zonas[zona] ?? [];
    const resbalon = !conAsta && puedeResbalar(tipo, capas, c.hueco) && c.coseno < rc.resbalon.cosenoMax;
    const { danio, material, hueco } = calcularDanio(base, tipo, zona, de.armadura, r, { hueco: c.hueco, resbalon, multiplicador: this.partida.danio });
    de.vida = Math.max(de.inmortal ? 1 : 0, de.vida - danio);
    this.ultimoGolpeRecibido[de.id] = this.tick;
    at.stats.golpes++;
    at.stats.danio += danio;
    de.stats.recibidos++;
    if (hueco) at.stats.huecos++;
    if (resbalon) at.stats.resbalones++;
    const fuerte = danio >= rc.danioFuerte;
    const sangre = tipo !== 'contundente' && danio >= r.partida.sangreMin && (material !== 'placas' || !!hueco);
    const aturde = a.aturde && !conAsta && capas[0] === 'placas' && (zona === 'cabeza' || zona === 'cuello');
    if (fuerte) this.pausaImpacto = rc.pausaImpactoTicks;
    const interrumpible = ['preparacion', 'libre', 'recuperacion', 'agarre', 'cambioArma'].includes(de.estado);
    if (aturde && interrumpible) {
      de.ataque = null;
      this.cambiarEstado(de, 'aturdido', rc.aturdimientoContundenteTicks);
    } else if ((fuerte || (a.gancho && !conAsta)) && interrumpible) {
      de.ataque = null;
      this.cambiarEstado(de, 'tambaleo', a.gancho ? rc.tambaleoGanchoTicks : 16);
    }
    de.empuje = this.empujeDesde(at, de, fuerte || a.gancho ? 1.6 : resbalon ? 0.3 : 0.6);
    this.emitir({ tipo: 'golpe', atacante: at.id, defensor: de.id, zona, danio, tipoDanio: tipo, fuerte, punto, material, ...(hueco ? { hueco } : {}), resbalon, sangre, aturde });
    // Un golpe fuerte en las manos con maza, martillo o pico puede desarmar.
    if (zona === 'manos' && (tipo === 'contundente' || tipo === 'perforante') && danio >= 4 && this.rng.prob(rc.desarmeManosProb)) this.desarmar(de, at, punto);
    // A primera sangre, el herido se retira.
    if (sangre && this.partida.victoria === 'primeraSangre' && !de.inmortal && this.activo(de)) this.rendir(de);
  }

  private rendir(l: Luchador): void {
    l.ataque = null;
    l.bloqueando = false;
    this.cambiarEstado(l, 'rendido');
    this.emitir({ tipo: 'rendido', luchador: l.id });
  }

  private empujeDesde(de: Luchador, a: Luchador, fuerza: number): Vec3 {
    const dx = a.pos.x - de.pos.x, dz = a.pos.z - de.pos.z;
    const n = Math.hypot(dx, dz) || 1;
    return { x: (dx / n) * fuerza, y: 0, z: (dz / n) * fuerza };
  }

  /** Patada, o golpe de escudo si lleva uno en el brazo. */
  private resolverPatada(at: Luchador): void {
    if (at.estado !== 'patada' || at.patadaAcerto) return;
    const p = this.reglas.combate.patada;
    if (at.t < p.preparacion || at.t >= p.preparacion + p.golpe) return;
    const escudo = usaEscudo(at) ? at.escudo!.golpe : null;
    const alcance = escudo?.alcance ?? p.alcance;
    const punto = localAMundo(at.pos, at.yaw, escudo ? { x: -0.2, y: 1.2, z: 0.7 } : { x: 0.11, y: 0.7, z: 0.8 });
    let de: Luchador | null = null, dmin = Infinity;
    for (const o of this.luchadores) {
      if (o.equipo === at.equipo || !this.golpeable(o) || o.estado === 'esquiva') continue;
      const dx = o.pos.x - at.pos.x, dz = o.pos.z - at.pos.z;
      const dist = Math.hypot(dx, dz);
      const enAngulo = Math.abs(difAngulo(at.yaw, yawHacia(dx, dz))) <= ((p.anguloGrados / 2) * Math.PI) / 180;
      if (dist <= alcance && enAngulo && dist < dmin) { dmin = dist; de = o; }
    }
    if (!de) {
      if (at.t === p.preparacion + p.golpe - 1) this.emitir({ tipo: 'patada', atacante: at.id, defensor: at.rival, acierto: false, punto });
      return;
    }
    at.patadaAcerto = true;
    at.stats.patadas++;
    const { danio } = calcularDanio(escudo?.danio ?? p.danio, 'contundente', 'torso', de.armadura, this.reglas, { multiplicador: this.partida.danio });
    de.vida = Math.max(de.inmortal ? 1 : 0, de.vida - danio);
    this.ultimoGolpeRecibido[de.id] = this.tick;
    de.estamina = Math.max(0, de.estamina - (escudo?.estaminaRival ?? p.estaminaRival));
    de.ticksDesdeGasto = 0;
    de.ataque = null;
    this.cambiarEstado(de, 'tambaleo', this.reglas.combate.guardiaRotaTicks);
    de.empuje = this.empujeDesde(at, de, 3.2);
    this.emitir({ tipo: 'patada', atacante: at.id, defensor: de.id, acierto: true, punto });
    this.emitir({ tipo: 'guardiaRota', luchador: de.id, motivo: 'patada' });
  }

  /** Vida baja → rendido (si las reglas lo permiten); sin vida → caído. */
  private comprobarCaidas(): void {
    if (this.fase !== 'combate') return;
    const umbral = this.reglas.partida.umbralRendido;
    const puedeRendirse = this.partida.victoria === 'rendicion' || (this.partida.victoria === 'muerte' && this.partida.remates);
    for (const l of this.luchadores) {
      if (l.inmortal) continue;
      if (l.vida <= 0 && l.estado !== 'caido' && l.estado !== 'rematado') {
        l.ataque = null;
        if (l.pareja >= 0) this.luchadores[l.pareja]!.pareja = -1;
        l.pareja = -1;
        this.cambiarEstado(l, 'caido');
        this.emitir({ tipo: 'caida', luchador: l.id });
      } else if (puedeRendirse && l.vida > 0 && l.vida <= umbral && this.activo(l) && l.estado !== 'remate') {
        this.rendir(l);
      }
    }
  }

  private comprobarFinAsalto(): void {
    const equiposVivos = new Set(this.luchadores.filter((l) => this.activo(l) && l.estado !== 'remate').map((l) => l.equipo));
    // Mientras el que remata siga en ello, su equipo cuenta como vivo.
    for (const l of this.luchadores) if (l.estado === 'remate') equiposVivos.add(l.equipo);
    const enRemate = this.luchadores.some((l) => l.estado === 'remate');
    const limite = this.partida.tiempoAsaltoSeg > 0 ? this.partida.tiempoAsaltoSeg * this.reglas.ticksPorSegundo : Infinity;
    if (equiposVivos.size > 1 && this.tickAsalto < limite) return;
    if (enRemate) return;
    let ganador: number;
    if (equiposVivos.size > 1) {
      // Se acabó el tiempo: gana el equipo con más vida entre los que siguen en pie.
      this.emitir({ tipo: 'tiempo', asalto: this.asalto });
      ganador = this.equipoConMasVida([...equiposVivos]);
    } else if (equiposVivos.size === 1) {
      ganador = [...equiposVivos][0]!;
      // Queda algún rendido sin decidir: el vencedor tiene un momento para rematarlo o perdonarlo.
      const pendientes = this.luchadores.some((l) => l.estado === 'rendido' && l.equipo !== ganador && !this.perdonados.has(l.id));
      if (pendientes && this.partida.remates) {
        if (this.esperaRemate < 0) this.esperaRemate = this.reglas.partida.ventanaRemateTicks;
        if (--this.esperaRemate > 0) return;
      }
    } else {
      ganador = this.equipoConMasVida([...new Set(this.luchadores.map((l) => l.equipo))]);
    }
    this.terminarAsalto(ganador);
  }

  private equipoConMasVida(equipos: number[]): number {
    let mejor = equipos[equipos.length - 1]!, max = -1;
    for (const e of equipos) {
      const miembros = this.delEquipo(e);
      const v = miembros.reduce((s, l) => s + (this.activo(l) ? l.vida : 0), 0) / miembros.length;
      if (v > max) { max = v; mejor = e; }
    }
    return mejor;
  }

  private terminarAsalto(ganador: number): void {
    this.victorias[ganador]!++;
    this.emitir({ tipo: 'asaltoFin', ganador, asalto: this.asalto });
    if (this.victorias[ganador]! >= this.asaltosParaGanar) {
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
    const partes: (string | number)[] = [this.tick, this.rng.estado, this.fase, this.asalto, ...this.victorias, this.pausaImpacto, this.armasSueltas.length];
    for (const l of this.luchadores) {
      partes.push(l.pos.x, l.pos.z, l.yaw, l.vel.x, l.vel.z, l.vida, l.estamina, l.estado, l.t, l.ataque?.dir ?? '-', l.bloqueando ? 1 : 0, l.armaId, l.agarre);
    }
    for (const a of this.armasSueltas) partes.push(a.arma, a.pos.x, a.pos.z);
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
