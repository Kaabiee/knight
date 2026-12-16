import { comandoVacio, DIRECCIONES, type Comando, type Direccion, type DireccionAtaque } from '../core/comandos.ts';
import { yawHacia } from '../core/matematica.ts';
import { Rng } from '../core/rng.ts';
import { ESPEJO } from '../combat/luchador.ts';
import { PERFILES_IA, type Dificultad, type PerfilIA } from '../combat/datos.ts';
import type { Apariencia, Duelo } from '../modes/duelo.ts';

export type Intencion = 'acercarse' | 'rodear' | 'retroceder' | 'esperar' | 'atacar' | 'bloquear' | 'contraatacar' | 'patear' | 'recuperar';

/** Lo que muestra el panel de depuración de la IA. */
export interface PensamientoIA {
  intencion: Intencion;
  puntajes: Partial<Record<Intencion, number>>;
  vistoDelRival: string;
  reaccionTicks: number;
  distancia: number;
}

/**
 * IA de duelo por utilidad con percepción retrasada (sección 11): reacciona a lo que VE del rival
 * (su preparación) después de su tiempo de reacción. Nunca lee los botones del jugador.
 * Produce los mismos comandos que el jugador.
 */
export class IADuelo {
  readonly perfil: PerfilIA;
  readonly rng: Rng;
  pensamiento: PensamientoIA;
  private intencion: Intencion = 'acercarse';
  private compromiso = 0;
  private sentidoRodeo = 1;
  private bloqueoDecidido: { decidido: boolean; bloquea: boolean; inicioVisto: number; tickParada: number } = { decidido: false, bloquea: false, inicioVisto: -1, tickParada: 0 };
  private esperaAtaque = 0;
  private fintaPlaneada = false;
  private bloqueoDelRivalTicks = 0;
  private usoDirecciones: Record<Direccion, number> = { arriba: 1, izquierda: 1, derecha: 1, abajo: 1 };

  constructor(readonly id: number, dificultad: Dificultad, semilla: number) {
    this.perfil = PERFILES_IA[dificultad];
    this.rng = new Rng((semilla ^ (0x9e3779b9 * (id + 1))) >>> 0);
    this.pensamiento = { intencion: 'acercarse', puntajes: {}, vistoDelRival: '', reaccionTicks: this.reaccionTicks, distancia: 0 };
  }

  get reaccionTicks(): number {
    return Math.round((this.perfil.reaccionMs / 1000) * 60);
  }

  decidir(duelo: Duelo): Comando {
    const yo = duelo.luchadores[this.id]!;
    const rival = duelo.luchadores[1 - this.id]!;
    const c = comandoVacio(yo.yaw);
    if (duelo.fase !== 'combate' || yo.estado === 'caido') return c;

    // Percepción retrasada: lo que el rival hacía hace `reaccion` pasos.
    const visto: Apariencia | undefined = duelo.apariencia(rival.id, this.reaccionTicks);
    const dx = rival.pos.x - yo.pos.x, dz = rival.pos.z - yo.pos.z;
    const dist = Math.hypot(dx, dz);
    c.yaw = yawHacia(dx, dz);
    const alcance = yo.arma.largoHoja + 0.55;
    const rivalAtacandoVisto = !!visto && (visto.estado === 'preparacion' || visto.estado === 'golpe');
    if (visto?.bloqueando) this.bloqueoDelRivalTicks++;
    else this.bloqueoDelRivalTicks = 0;

    // Recuerda qué direcciones usa el rival (se adapta "un poco" según dificultad).
    if (visto && visto.estado === 'preparacion' && visto.t === 0 && visto.dir && visto.dir !== 'estocada') this.usoDirecciones[visto.dir]++;

    // --- Defensa: ¿bloquear el ataque que estoy viendo? ---
    if (rivalAtacandoVisto && dist < alcance + 1.2) {
      const inicioVisto = duelo.tick - this.reaccionTicks - (visto!.estado === 'preparacion' ? visto!.t : visto!.preparacion);
      if (!this.bloqueoDecidido.decidido || this.bloqueoDecidido.inicioVisto !== inicioVisto) {
        const bloquea = this.rng.prob(this.perfil.probBloqueo);
        const parada = bloquea && this.rng.prob(this.perfil.probParada);
        // Para una parada espera hasta justo antes del impacto estimado; si no, bloquea ya.
        const impacto = inicioVisto + (visto!.preparacion || 20);
        const ventana = 7;
        this.bloqueoDecidido = { decidido: true, bloquea, inicioVisto, tickParada: parada ? impacto - Math.floor(ventana / 2) : duelo.tick };
      }
    } else if (!rivalAtacandoVisto) {
      this.bloqueoDecidido.decidido = false;
    }

    const puedeActuar = yo.estado === 'libre';
    const quiereBloquear = this.bloqueoDecidido.decidido && this.bloqueoDecidido.bloquea && duelo.tick >= this.bloqueoDecidido.tickParada;

    // --- Puntajes de utilidad ---
    const p: Partial<Record<Intencion, number>> = {};
    const estaminaRel = yo.estamina / duelo.reglas.estaminaMax;
    p.acercarse = dist > alcance ? 0.6 + Math.min(1, (dist - alcance) / 3) * 0.4 : 0;
    p.retroceder = (dist < 1.0 ? 0.7 : 0) + (estaminaRel < 0.25 ? 0.5 : 0) - (rival.estado === 'aturdido' ? 1 : 0);
    p.rodear = dist <= alcance + 0.6 ? 0.35 : 0.1;
    p.atacar = dist <= alcance && puedeActuar && !rivalAtacandoVisto && estaminaRel > 0.2 && this.esperaAtaque <= 0 ? 0.4 + this.perfil.agresividad * 0.6 : 0;
    p.contraatacar = puedeActuar && duelo.tick <= yo.contraHasta && dist <= alcance + 0.3 ? 1.5 : 0;
    if (puedeActuar && (rival.estado === 'aturdido' || rival.estado === 'tambaleo') && dist <= alcance + 0.4) p.contraatacar = 1.4;
    p.patear = puedeActuar && dist < 1.4 && this.bloqueoDelRivalTicks > 30 && estaminaRel > 0.3 ? 0.9 : 0;
    p.bloquear = quiereBloquear ? 2 : 0;
    p.recuperar = estaminaRel < 0.15 ? 0.8 : 0;

    // Mantiene una intención unos pasos para no temblar entre opciones.
    let mejor: Intencion = this.intencion;
    let mejorP = -1;
    for (const [k, v] of Object.entries(p) as [Intencion, number][]) if (v > mejorP) { mejor = k; mejorP = v; }
    if (this.compromiso > 0 && mejor !== 'bloquear' && mejor !== 'contraatacar' && (p[this.intencion] ?? 0) > 0.05) {
      mejor = this.intencion;
      this.compromiso--;
    } else if (mejor !== this.intencion) {
      this.intencion = mejor;
      this.compromiso = this.rng.entero(12, 40);
      if (mejor === 'rodear' && this.rng.prob(0.4)) this.sentidoRodeo *= -1;
    }
    this.esperaAtaque--;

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
      case 'esperar':
        break;
      case 'bloquear':
        c.bloquear = true;
        c.dir = this.direccionBloqueo(visto?.dir ?? null);
        break;
      case 'atacar':
      case 'contraatacar': {
        if (!puedeActuar) break;
        const usarEstocada = this.rng.prob(0.22);
        c.dir = this.elegirDireccionAtaque(rival.bloqueando ? rival.dirBloqueo : null);
        if (usarEstocada) c.estocada = true;
        else c.atacar = true;
        this.fintaPlaneada = mejor === 'atacar' && this.rng.prob(this.perfil.probFinta);
        this.esperaAtaque = this.rng.entero(20, Math.round(70 * (1.2 - this.perfil.agresividad)));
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
    if (yo.estado === 'recuperacion' && yo.ataque?.acerto && this.rng.prob(this.perfil.agresividad * 0.05)) {
      c.atacar = true;
      c.dir = this.elegirDireccionAtaque(null);
    }
    // Mantener el bloqueo mientras siga viendo el ataque.
    if (quiereBloquear) {
      c.bloquear = true;
      c.dir = this.direccionBloqueo(visto?.dir ?? null);
      c.atacar = c.estocada = false;
    }

    this.pensamiento = {
      intencion: mejor,
      puntajes: p,
      vistoDelRival: visto ? `${visto.estado}${visto.dir ? ' ' + visto.dir : ''}` : '—',
      reaccionTicks: this.reaccionTicks,
      distancia: dist,
    };
    return c;
  }

  private direccionBloqueo(dirVista: DireccionAtaque | null): Direccion {
    if (!dirVista || dirVista === 'estocada') return 'derecha';
    const correcta = ESPEJO[dirVista];
    if (this.rng.prob(this.perfil.errorDireccion)) return this.rng.elegir(DIRECCIONES.filter((d) => d !== correcta));
    return correcta;
  }

  private elegirDireccionAtaque(guardiaRival: Direccion | null): Direccion {
    // Evita la guardia que ve y varía para no ser predecible.
    const pesos = DIRECCIONES.map((d) => (guardiaRival && ESPEJO[d] === guardiaRival ? 0.2 : 1) * (d === 'abajo' ? 0.6 : 1));
    return this.rng.elegir(DIRECCIONES, pesos);
  }
}
