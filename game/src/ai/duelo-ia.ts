import { comandoVacio, DIRECCIONES, type Comando, type Direccion, type DireccionAtaque } from '../core/comandos.ts';
import { adelante, derechaDe, difAngulo, yawHacia } from '../core/matematica.ts';
import { Rng } from '../core/rng.ts';
import { alcanceArma, ESPEJO, FUERA_DE_COMBATE, type Luchador } from '../combat/luchador.ts';
import { multiplicadorArmadura } from '../combat/danio.ts';
import { golpeDe, PERFILES_IA, PERSONALIDADES, type Dificultad, type PerfilIA, type PerfilPersonalidad, type Personalidad } from '../combat/datos.ts';
import type { Apariencia, Duelo } from '../modes/duelo.ts';

export type Intencion = 'acercarse' | 'rodear' | 'retroceder' | 'esperar' | 'atacar' | 'bloquear' | 'contraatacar' | 'patear' | 'recuperar' | 'agarre' | 'rearmarse' | 'flanquear' | 'agruparse' | 'rematar' | 'perdonar';
/** Estados de la máquina de estados táctica (sección 11): cada uno puntúa sus opciones por utilidad. */
export type EstadoTactico = 'aproximacion' | 'tanteo' | 'ofensiva' | 'defensiva' | 'recuperacion' | 'rearme' | 'remate';
/** Órdenes rápidas del jugador a sus compañeros (sección 10.11). */
export type Orden = 'ninguna' | 'atacar' | 'defender' | 'agrupar' | 'herido';
export const NOMBRES_ORDENES: Record<Exclude<Orden, 'ninguna'>, string> = {
  atacar: '¡Ataquen a ese!', defender: '¡Defiéndanme!', agrupar: '¡Agrúpense!', herido: '¡Por el herido!',
};

/** Lo que muestra el panel de depuración de la IA. */
export interface PensamientoIA {
  nombre: string;
  intencion: Intencion;
  estado: EstadoTactico;
  puntajes: Partial<Record<Intencion, number>>;
  vistoDelRival: string;
  reaccionTicks: number;
  distancia: number;
  objetivo: string;
  personalidad: string;
  dificultad: string;
  prevision: string;
  usoDirecciones: Record<Direccion, number>;
  orden: Orden;
  agarre: string;
}

/**
 * IA por utilidad con máquina de estados y percepción retrasada (sección 11): reacciona a lo que
 * VE de sus rivales (su preparación) después de su tiempo de reacción. Nunca lee los botones del
 * jugador. Produce los mismos comandos que el jugador. Sirve para el duelo y para los equipos.
 */
export class IADuelo {
  readonly perfil: PerfilIA;
  readonly caracter: PerfilPersonalidad;
  readonly rng: Rng;
  pensamiento: PensamientoIA;
  /** Líder al que obedece (el jugador) y su orden actual. */
  lider = -1;
  orden: Orden = 'ninguna';
  objetivoOrden = -1;
  private intencion: Intencion = 'acercarse';
  private estado: EstadoTactico = 'aproximacion';
  private compromiso = 0;
  private sentidoRodeo = 1;
  private bloqueo: { amenaza: number; inicioVisto: number; bloquea: boolean; tickBloqueo: number } = { amenaza: -1, inicioVisto: -1, bloquea: false, tickBloqueo: 0 };
  private esperaAtaque = 0;
  private presion = 0;
  private fintaPlaneada = false;
  private bloqueoDelRivalTicks = 0;
  private objetivo = -1;
  private recalcular = 0;
  /** Direcciones que usan sus rivales (lo que ve al empezar cada ataque). */
  readonly usoDirecciones: Record<Direccion, number> = { arriba: 1, izquierda: 1, derecha: 1, abajo: 1 };
  /** Cuántas veces le han bloqueado cada dirección: la evita. */
  private bloqueadas: Record<Direccion, number> = { arriba: 0, izquierda: 0, derecha: 0, abajo: 0 };
  private ultimoInicioContado = new Map<number, number>();
  private decisionRemate = new Map<number, boolean>();

  constructor(readonly id: number, readonly dificultad: Dificultad, semilla: number, readonly personalidad: Personalidad = 'equilibrado') {
    this.perfil = PERFILES_IA[dificultad];
    this.caracter = PERSONALIDADES[personalidad] ?? PERSONALIDADES.equilibrado;
    this.rng = new Rng((semilla ^ (0x9e3779b9 * (id + 1))) >>> 0);
    this.pensamiento = this.pensamientoVacio();
  }

  get reaccionTicks(): number {
    return Math.round((this.perfil.reaccionMs / 1000) * 60);
  }

  private pensamientoVacio(): PensamientoIA {
    return {
      nombre: '', intencion: 'acercarse', estado: 'aproximacion', puntajes: {}, vistoDelRival: '—', reaccionTicks: this.reaccionTicks, distancia: 0,
      objetivo: '—', personalidad: this.caracter.nombre, dificultad: this.perfil.nombre, prevision: '—', usoDirecciones: { ...this.usoDirecciones }, orden: 'ninguna', agarre: 'normal',
    };
  }

  /** Orden rápida del líder. `objetivo`: el enemigo señalado (para "¡Ataquen a ese!"). */
  ordenar(orden: Orden, objetivo = -1): void {
    this.orden = orden;
    this.objetivoOrden = objetivo;
    this.recalcular = 0;
  }

  // ---------------------------------------------------------------------------------------------
  // Percepción

  private dist(a: Luchador, b: Luchador): number {
    return Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
  }

  /** Elige a quién atacar: reparto de objetivos, proteger al herido, rematar al débil y obedecer órdenes. */
  private elegirObjetivo(d: Duelo, yo: Luchador): Luchador | null {
    const enemigos = d.enemigos(yo).filter((e) => !FUERA_DE_COMBATE.includes(e.estado));
    if (!enemigos.length) return null;
    if (enemigos.length === 1) return enemigos[0]!;
    if (--this.recalcular > 0 && this.objetivo >= 0) {
      const actual = d.luchadores[this.objetivo];
      if (actual && !FUERA_DE_COMBATE.includes(actual.estado) && actual.equipo !== yo.equipo) return actual;
    }
    this.recalcular = 20;
    const aliados = d.delEquipo(yo.equipo).filter((a) => a.id !== yo.id && !FUERA_DE_COMBATE.includes(a.estado));
    const lider = this.lider >= 0 ? d.luchadores[this.lider] : undefined;
    const herido = [...aliados].sort((a, b) => a.vida - b.vida)[0];
    let mejor: Luchador | null = null, mejorP = -Infinity;
    for (const e of enemigos) {
      let p = -this.dist(yo, e);
      p += (1 - e.vida / d.reglas.vidaMax) * 2.2; // concentrar ataques en el débil
      const ocupado = aliados.filter((a) => a.rival === e.id && this.dist(a, e) < 3).length;
      p -= ocupado * 0.9; // repartirse los rivales
      if (herido && herido.vida < 45 && e.rival === herido.id && this.dist(e, herido) < 3.5) p += 2.5; // proteger al compañero herido
      if (e.id === this.objetivo) p += 0.8; // no cambiar sin motivo
      if (this.orden === 'atacar' && e.id === this.objetivoOrden) p += 6;
      if (this.orden === 'defender' && lider && this.dist(e, lider) < 4.5) p += 3.5;
      if (this.orden === 'herido' && herido && this.dist(e, herido) < 5) p += 4;
      if (this.orden === 'agrupar' && lider && this.dist(e, lider) > 5) p -= 2;
      if (p > mejorP) { mejorP = p; mejor = e; }
    }
    this.objetivo = mejor?.id ?? -1;
    return mejor;
  }

  /** El enemigo que, por lo que VE con retraso, le está atacando a él. */
  private amenazaVista(d: Duelo, yo: Luchador): { l: Luchador; visto: Apariencia; anticipada: boolean } | null {
    let mejor: { l: Luchador; visto: Apariencia; anticipada: boolean } | null = null, dmin = Infinity;
    for (const e of d.enemigos(yo)) {
      if (FUERA_DE_COMBATE.includes(e.estado)) continue;
      const dd = this.dist(yo, e);
      if (dd > alcanceArma(e) + 1.4) continue;
      let visto = d.apariencia(e.id, this.reaccionTicks);
      let anticipada = false;
      // Adaptación: si el ataque que empieza a ver va hacia donde suele atacar ese rival, lo reconoce antes.
      if (this.perfil.adaptacion > 0) {
        const antes = d.apariencia(e.id, Math.max(1, this.reaccionTicks - this.perfil.anticipacion));
        if (antes && antes.estado === 'preparacion' && antes.rival === yo.id && antes.dir && antes.dir !== 'estocada' && antes.dir === this.prevision() && this.rng.prob(this.perfil.adaptacion)) {
          visto = antes;
          anticipada = true;
        }
      }
      if (!visto || (visto.estado !== 'preparacion' && visto.estado !== 'golpe')) continue;
      if (visto.rival !== yo.id && dd > 1.6) continue;
      if (dd < dmin) { dmin = dd; mejor = { l: e, visto, anticipada }; }
    }
    return mejor;
  }

  /** Dirección que espera del rival, según lo que ha visto (adaptación). */
  private prevision(): Direccion {
    let mejor: Direccion = 'derecha', max = -1;
    for (const dd of DIRECCIONES) if (this.usoDirecciones[dd] > max) { max = this.usoDirecciones[dd]; mejor = dd; }
    return mejor;
  }

  private contarDirecciones(d: Duelo, yo: Luchador): void {
    for (const e of d.enemigos(yo)) {
      const v = d.apariencia(e.id, this.reaccionTicks);
      if (!v || v.estado !== 'preparacion' || !v.dir || v.dir === 'estocada' || v.rival !== yo.id) continue;
      const inicio = d.tick - this.reaccionTicks - v.t;
      if (this.ultimoInicioContado.get(e.id) === inicio) continue;
      this.ultimoInicioContado.set(e.id, inicio);
      this.usoDirecciones[v.dir]++;
    }
    // Lo que le bloquean a él: lo sabe por cómo acaba su golpe.
    for (const ev of d.eventosPaso) {
      if ((ev.tipo === 'bloqueo' || ev.tipo === 'parada') && ev.atacante === yo.id && yo.ataque?.dir && yo.ataque.dir !== 'estocada') this.bloqueadas[yo.ataque.dir]++;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Decisión

  decidir(duelo: Duelo): Comando {
    const yo = duelo.luchadores[this.id]!;
    const c = comandoVacio(yo.yaw);
    if (duelo.fase !== 'combate' || FUERA_DE_COMBATE.includes(yo.estado) || yo.estado === 'remate') {
      this.pensamiento = { ...this.pensamiento, intencion: 'esperar', estado: this.estado };
      return c;
    }
    this.contarDirecciones(duelo, yo);
    const rival = this.elegirObjetivo(duelo, yo);
    const rendido = duelo.rendidoCerca(yo) ?? this.rendidoEnCampo(duelo, yo);
    if (!rival && !rendido) {
      // Nadie a quien atacar: espera (o vuelve con el líder).
      this.pensamiento = { ...this.pensamiento, intencion: 'esperar', estado: this.estado, objetivo: '—' };
      return c;
    }
    const foco = rival ?? rendido!;
    const dx = foco.pos.x - yo.pos.x, dz = foco.pos.z - yo.pos.z;
    const dist = Math.hypot(dx, dz);
    c.yaw = yawHacia(dx, dz);
    const alcance = alcanceArma(yo) + this.caracter.distancia * 0.3;
    const estaminaRel = yo.estamina / duelo.reglas.estaminaMax;
    const amenaza = this.amenazaVista(duelo, yo);
    const visto = rival ? duelo.apariencia(rival.id, this.reaccionTicks) : undefined;
    if (visto?.bloqueando) this.bloqueoDelRivalTicks++;
    else this.bloqueoDelRivalTicks = 0;

    // --- Defensa: ¿bloquear el ataque que está viendo? ---
    if (amenaza) {
      const v = amenaza.visto;
      const inicioVisto = duelo.tick - this.reaccionTicks - (v.estado === 'preparacion' ? v.t : v.preparacion);
      if (this.bloqueo.amenaza !== amenaza.l.id || this.bloqueo.inicioVisto !== inicioVisto) {
        const olvida = this.rng.prob(this.perfil.olvido);
        const probParada = Math.min(0.97, this.perfil.probParada * (this.caracter.paradas ?? 1) + (amenaza.anticipada ? this.perfil.adaptacion * 0.25 : 0));
        const bloquea = !olvida && this.rng.prob(Math.min(0.98, this.perfil.probBloqueo * this.caracter.bloquear));
        const parada = bloquea && this.rng.prob(probParada);
        // Para una parada espera hasta justo antes del impacto estimado; si no, bloquea ya.
        const impacto = inicioVisto + (v.preparacion || 20);
        let tickBloqueo = parada ? impacto - 3 : duelo.tick;
        // Error de tiempo a propósito: bloquea tarde.
        if (this.rng.prob(this.perfil.errorTiempo)) tickBloqueo = impacto + this.rng.entero(-1, 3);
        this.bloqueo = { amenaza: amenaza.l.id, inicioVisto, bloquea, tickBloqueo };
      }
    } else {
      this.bloqueo.amenaza = -1;
    }
    const quiereBloquear = this.bloqueo.amenaza >= 0 && this.bloqueo.bloquea && duelo.tick >= this.bloqueo.tickBloqueo && yo.activa !== 'punos';

    // --- Máquina de estados táctica ---
    const desarmado = yo.activa === 'punos';
    const puedeActuar = yo.estado === 'libre';
    if (desarmado) this.estado = 'rearme';
    else if (rendido && (!rival || this.dist(yo, rendido) < dist)) this.estado = 'remate';
    else if (estaminaRel < 0.18 || (this.estado === 'recuperacion' && estaminaRel < 0.5)) this.estado = 'recuperacion';
    else if (dist > alcance + 1.2) this.estado = 'aproximacion';
    else if (this.presion > 0) this.estado = 'ofensiva';
    else if (rival && (rival.estado === 'aturdido' || rival.estado === 'tambaleo')) this.estado = 'ofensiva';
    else if (estaminaRel < 0.35 || (yo.vida < 30 && this.caracter.paciencia > 1)) this.estado = 'defensiva';
    else this.estado = 'tanteo';

    // --- Puntajes de utilidad del estado ---
    const ca = this.caracter;
    const p: Partial<Record<Intencion, number>> = {};
    const rivalAtacandoVisto = !!amenaza;
    const enRango = dist <= alcance;
    const puedeAtacar = puedeActuar && !rivalAtacandoVisto && estaminaRel > 0.2 && this.esperaAtaque <= 0 && !!rival && !desarmado;
    const aliadoEnObjetivo = rival ? duelo.delEquipo(yo.equipo).find((a) => a.id !== yo.id && a.rival === rival.id && this.dist(a, rival) < 2.6 && !FUERA_DE_COMBATE.includes(a.estado)) : undefined;
    const lider = this.lider >= 0 ? duelo.luchadores[this.lider] : undefined;
    switch (this.estado) {
      case 'aproximacion':
        p.acercarse = 0.6 + Math.min(1, (dist - alcance) / 3) * 0.4;
        if (aliadoEnObjetivo) p.flanquear = 0.9;
        if (this.orden === 'agrupar' && lider && this.dist(yo, lider) > 3) p.agruparse = 1.4;
        if (this.mejorAgarre(yo, rival) !== yo.agarre && puedeActuar) p.agarre = 0.95;
        break;
      case 'tanteo':
        p.rodear = 0.35 * ca.rodear;
        p.esperar = 0.15 * ca.paciencia;
        p.acercarse = dist > alcance ? 0.5 : 0;
        p.retroceder = dist < alcance * 0.55 ? 0.6 * ca.retroceder : 0;
        p.atacar = puedeAtacar && enRango ? (0.4 + this.perfil.agresividad * 0.6) * ca.atacar : 0;
        p.patear = puedeActuar && dist < 1.4 && this.bloqueoDelRivalTicks > 30 && estaminaRel > 0.3 ? 0.9 * ca.patear : 0;
        if (aliadoEnObjetivo && !enRango) p.flanquear = 0.8;
        if (this.orden === 'agrupar' && lider && this.dist(yo, lider) > 4) p.agruparse = 1.2;
        if (this.mejorAgarre(yo, rival) !== yo.agarre && puedeActuar && !rivalAtacandoVisto) p.agarre = 0.7;
        break;
      case 'ofensiva':
        p.atacar = puedeAtacar && enRango ? 1.2 * ca.atacar : 0;
        p.acercarse = !enRango ? 0.9 : 0.1;
        p.patear = puedeActuar && dist < 1.4 && this.bloqueoDelRivalTicks > 20 ? 0.8 * ca.patear : 0;
        break;
      case 'defensiva':
        p.retroceder = 0.5 * ca.retroceder;
        p.rodear = 0.45 * ca.rodear;
        p.atacar = puedeAtacar && enRango ? 0.3 * ca.atacar : 0;
        break;
      case 'recuperacion':
        p.recuperar = 1;
        p.rodear = 0.3;
        break;
      case 'rearme':
        p.rearmarse = 1.5;
        break;
      case 'remate':
        if (rendido) {
          let decide = this.decisionRemate.get(rendido.id);
          if (decide === undefined) {
            const factor = duelo.partida.victoria === 'muerte' ? 1 : 0.15;
            decide = duelo.partida.remates && this.rng.prob(ca.remata * factor);
            this.decisionRemate.set(rendido.id, decide);
          }
          if (decide) p.rematar = 1.5;
          else p.perdonar = 1.5;
        }
        break;
    }
    p.contraatacar = puedeActuar && !desarmado && duelo.tick <= yo.contraHasta && dist <= alcance + 0.3 ? 1.5 * ca.contraatacar : 0;
    if (puedeActuar && !desarmado && rival && (rival.estado === 'aturdido' || rival.estado === 'tambaleo') && dist <= alcance + 0.4) p.contraatacar = Math.max(p.contraatacar, 1.4 * ca.contraatacar);
    p.bloquear = quiereBloquear ? 2 : 0;

    // Mantiene una intención unos pasos para no temblar entre opciones.
    let mejor: Intencion = this.intencion;
    let mejorP = -1;
    for (const [k, v] of Object.entries(p) as [Intencion, number][]) if (v > mejorP) { mejor = k; mejorP = v; }
    const urgentes: Intencion[] = ['bloquear', 'contraatacar', 'rearmarse', 'rematar', 'perdonar', 'agarre'];
    if (this.compromiso > 0 && !urgentes.includes(mejor) && (p[this.intencion] ?? 0) > 0.05) {
      mejor = this.intencion;
      this.compromiso--;
    } else if (mejor !== this.intencion) {
      this.intencion = mejor;
      this.compromiso = this.rng.entero(12, 40);
      if ((mejor === 'rodear' || mejor === 'flanquear') && this.rng.prob(0.4)) this.sentidoRodeo *= -1;
    }
    this.esperaAtaque--;
    if (this.presion > 0) this.presion--;

    // --- Ejecutar la intención ---
    switch (mejor) {
      case 'acercarse':
        c.mz = 1;
        c.correr = dist > 6 && estaminaRel > 0.5;
        c.mx = 0.25 * this.sentidoRodeo;
        break;
      case 'retroceder':
      case 'recuperar':
        c.mz = -1;
        c.mx = 0.4 * this.sentidoRodeo;
        break;
      case 'rodear':
        c.mx = this.sentidoRodeo;
        c.mz = dist > alcance ? 0.35 : dist < alcance - 0.4 ? -0.4 : 0;
        break;
      case 'flanquear':
        if (rival && aliadoEnObjetivo) this.moverHacia(c, yo, this.puntoFlanco(rival, aliadoEnObjetivo, alcance), dist > 5);
        break;
      case 'agruparse':
        if (lider) this.moverHacia(c, yo, lider.pos, this.dist(yo, lider) > 6);
        break;
      case 'esperar':
        break;
      case 'bloquear':
        c.bloquear = true;
        c.dir = this.direccionBloqueo(amenaza?.visto.dir ?? null);
        break;
      case 'agarre':
        if (puedeActuar) c.agarre = true;
        break;
      case 'rearmarse': {
        if (!puedeActuar) break;
        if (yo.secundaria || (yo.principal && yo.activa === 'punos')) { c.secundaria = true; break; }
        const arma = this.armaMasCercana(duelo, yo);
        if (arma) {
          const da = Math.hypot(arma.pos.x - yo.pos.x, arma.pos.z - yo.pos.z);
          if (da <= duelo.reglas.combate.alcanceRecoger * 0.9) c.agarre = true;
          else this.moverHacia(c, yo, arma.pos, da > 4);
        } else if (rival && dist < 1.2 && estaminaRel > 0.3) {
          c.atacar = true; // a puñetazos
        } else {
          c.mz = -0.6;
        }
        break;
      }
      case 'rematar':
        if (rendido) {
          const dr = this.dist(yo, rendido);
          c.yaw = yawHacia(rendido.pos.x - yo.pos.x, rendido.pos.z - yo.pos.z);
          if (dr > 1.3) this.moverHacia(c, yo, rendido.pos, false);
          else if (puedeActuar) c.atacar = true;
        }
        break;
      case 'perdonar':
        if (rendido) {
          const dr = this.dist(yo, rendido);
          c.yaw = yawHacia(rendido.pos.x - yo.pos.x, rendido.pos.z - yo.pos.z);
          if (dr > 1.8) this.moverHacia(c, yo, rendido.pos, false);
          else if (puedeActuar) c.gesto = true;
        }
        break;
      case 'atacar':
      case 'contraatacar': {
        if (!puedeActuar || !rival) break;
        const { dir, estocada } = this.elegirAtaque(yo, rival);
        c.dir = dir;
        if (estocada) c.estocada = true;
        else c.atacar = true;
        this.fintaPlaneada = mejor === 'atacar' && this.rng.prob(Math.min(0.9, this.perfil.probFinta * ca.finta));
        this.esperaAtaque = this.rng.entero(20, Math.max(21, Math.round(70 * (1.2 - this.perfil.agresividad) * ca.paciencia)));
        if (this.estado !== 'ofensiva' && this.rng.prob(this.perfil.agresividad * 0.5 * ca.atacar)) this.presion = this.rng.entero(40, 90);
        c.mz = 0.3;
        break;
      }
      case 'patear':
        c.patada = true;
        break;
    }

    // Finta: cancela a mitad de la preparación y vuelve a atacar desde otro lado.
    if (yo.estado === 'preparacion' && this.fintaPlaneada && yo.ataque && yo.t >= yo.ataque.tiempos.preparacion * 0.5) {
      c.finta = true;
      this.fintaPlaneada = false;
      this.esperaAtaque = 4;
    }
    // Encadenar a veces si el golpe entró.
    if (yo.estado === 'recuperacion' && yo.ataque?.acerto && rival && this.rng.prob(this.perfil.agresividad * 0.05 * ca.atacar)) {
      c.atacar = true;
      c.dir = this.elegirAtaque(yo, rival).dir;
    }
    // Mantener el bloqueo mientras siga viendo el ataque.
    if (quiereBloquear) {
      c.bloquear = true;
      c.dir = this.direccionBloqueo(amenaza?.visto.dir ?? null);
      c.atacar = c.estocada = false;
    }

    this.pensamiento = {
      nombre: yo.nombre,
      intencion: mejor,
      estado: this.estado,
      puntajes: p,
      vistoDelRival: visto ? `${visto.estado}${visto.dir ? ' ' + visto.dir : ''}` : '—',
      reaccionTicks: this.reaccionTicks,
      distancia: dist,
      objetivo: rival?.nombre ?? rendido?.nombre ?? '—',
      personalidad: ca.nombre,
      dificultad: this.perfil.nombre,
      prevision: this.perfil.adaptacion > 0 ? this.prevision() : '—',
      usoDirecciones: { ...this.usoDirecciones },
      orden: this.orden,
      agarre: yo.arma.agarres[yo.agarre]?.nombre ?? yo.agarre,
    };
    return c;
  }

  private rendidoEnCampo(d: Duelo, yo: Luchador): Luchador | null {
    // Solo busca rendidos cuando no queda nadie más en pie.
    if (d.enemigos(yo).some((e) => !FUERA_DE_COMBATE.includes(e.estado))) return null;
    return d.enemigos(yo).find((e) => e.estado === 'rendido' && e.pareja < 0 && !d.perdonado(e.id)) ?? null;
  }

  private armaMasCercana(d: Duelo, yo: Luchador) {
    let mejor = null, dmin = Infinity;
    for (const a of d.armasSueltas) {
      const dd = Math.hypot(a.pos.x - yo.pos.x, a.pos.z - yo.pos.z);
      if (dd < dmin) { dmin = dd; mejor = a; }
    }
    return mejor;
  }

  /** Comando de movimiento hacia un punto del mundo, mirando al rival (strafe). */
  private moverHacia(c: Comando, yo: Luchador, objetivo: { x: number; z: number }, correr: boolean): void {
    const dx = objetivo.x - yo.pos.x, dz = objetivo.z - yo.pos.z;
    const n = Math.hypot(dx, dz);
    if (n < 0.25) return;
    const f = adelante(c.yaw), r = derechaDe(c.yaw);
    c.mz = (dx * f.x + dz * f.z) / n;
    c.mx = (dx * r.x + dz * r.z) / n;
    c.correr = correr && c.mz > 0.3;
  }

  /** Punto para flanquear: al costado del rival, lejos del compañero que ya le encara. */
  private puntoFlanco(rival: Luchador, aliado: Luchador, alcance: number): { x: number; z: number } {
    const angAliado = Math.atan2(aliado.pos.z - rival.pos.z, aliado.pos.x - rival.pos.x);
    const ang = angAliado + this.sentidoRodeo * 1.9;
    const r = Math.max(1.2, alcance - 0.2);
    return { x: rival.pos.x + Math.cos(ang) * r, z: rival.pos.z + Math.sin(ang) * r };
  }

  /** El agarre que más daño hace contra la armadura del torso del rival (la IA lista lo cambia). */
  private mejorAgarre(yo: Luchador, rival: Luchador | null): string {
    if (!rival || Object.keys(yo.arma.agarres).length < 2) return yo.agarre;
    if (this.perfil.usaHuecos < 0.3) return yo.agarre; // el escudero no sabe sacarle partido
    let mejor = yo.agarre, max = -1;
    for (const k of Object.keys(yo.arma.agarres)) {
      const v = this.valorAgarre(yo, rival, k);
      if (v > max * 1.12) { max = v; mejor = k; }
    }
    return mejor;
  }

  private valorAgarre(yo: Luchador, rival: Luchador, agarre: string): number {
    const capas = rival.armadura.zonas.torso;
    const huecos = rival.armadura.huecos.length > 0;
    let mejor = 0;
    for (const t of ['corte', 'estocada'] as const) {
      const g = golpeDe(yo.arma, agarre, t);
      const enHueco = huecos && t === 'estocada' ? this.perfil.usaHuecos * (yo.arma.agarres[agarre]?.precision ?? yo.arma.precision) * 0.25 : 0;
      const m = multiplicadorArmadura(g.tipo, capas, false) * (1 - enHueco) + multiplicadorArmadura(g.tipo, capas, true) * enHueco;
      mejor = Math.max(mejor, g.danio * m);
    }
    return mejor;
  }

  /** Corte o estocada y dirección: según la armadura del rival, la personalidad y lo que le bloquean. */
  private elegirAtaque(yo: Luchador, rival: Luchador): { dir: Direccion; estocada: boolean } {
    const capas = rival.armadura.zonas.torso;
    const corte = golpeDe(yo.arma, yo.agarre, 'corte');
    const punta = golpeDe(yo.arma, yo.agarre, 'estocada');
    const huecos = rival.armadura.huecos.length > 0 ? this.perfil.usaHuecos * 0.35 : 0;
    const vCorte = corte.danio * multiplicadorArmadura(corte.tipo, capas, false);
    const vPunta = punta.danio * (multiplicadorArmadura(punta.tipo, capas, false) * (1 - huecos) + multiplicadorArmadura(punta.tipo, capas, true) * huecos);
    // Sabe elegir según su nivel: el escudero casi al azar, el maestro casi siempre lo mejor.
    const listo = this.perfil.usaHuecos;
    // Las armas de punta (lanza, daga) se usan sobre todo de punta.
    let pEstocada = 0.22 * this.caracter.estocada + (punta.danio > corte.danio * 1.5 ? 0.35 : 0);
    // Cuanto más rinde la punta frente al filo, más estocadas (función suave, sin saltos).
    const ventaja = Math.log(Math.max(0.05, vPunta) / Math.max(0.05, vCorte));
    pEstocada += listo * Math.max(-0.2, Math.min(0.7, ventaja * 0.75));
    const estocada = this.rng.prob(Math.max(0.05, Math.min(0.95, pEstocada)));
    if (estocada) return { dir: this.apuntarEstocada(yo, rival), estocada };
    // Evita la guardia que ve y las direcciones que le bloquean; varía para no ser predecible.
    const guardia = rival.bloqueando ? rival.dirBloqueo : null;
    const pesos = DIRECCIONES.map((d) => {
      let w = (guardia && ESPEJO[d] === guardia ? 0.2 : 1) * (d === 'abajo' ? 0.6 : 1);
      w /= 1 + this.bloqueadas[d] * this.perfil.adaptacion * 0.4;
      return w;
    });
    return { dir: this.rng.elegir(DIRECCIONES, pesos), estocada };
  }

  /** La estocada apunta a un hueco de las placas si sabe buscarlos (la rendija, solo de frente). */
  private apuntarEstocada(yo: Luchador, rival: Luchador): Direccion {
    const huecos = rival.armadura.huecos;
    if (!huecos.length || !this.rng.prob(this.perfil.usaHuecos)) return this.rng.elegir(DIRECCIONES);
    const deFrente = Math.abs(difAngulo(rival.yaw, yawHacia(yo.pos.x - rival.pos.x, yo.pos.z - rival.pos.z))) < 0.9;
    const opciones: Direccion[] = [];
    if (huecos.includes('rendija') && deFrente) opciones.push('arriba');
    if (huecos.includes('axila')) opciones.push('izquierda', 'derecha');
    if (huecos.includes('ingle')) opciones.push('abajo');
    return opciones.length ? this.rng.elegir(opciones) : this.rng.elegir(DIRECCIONES);
  }

  private direccionBloqueo(dirVista: DireccionAtaque | null): Direccion {
    if (!dirVista || dirVista === 'estocada') return 'derecha';
    const correcta = ESPEJO[dirVista];
    if (this.rng.prob(this.perfil.errorDireccion)) return this.rng.elegir(DIRECCIONES.filter((d) => d !== correcta));
    return correcta;
  }
}
