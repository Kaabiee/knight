import { comandoVacio, type Comando, type DireccionAtaque } from '../core/comandos.ts';
import type { EventoJuego } from '../core/eventos.ts';
import { yawHacia } from '../core/matematica.ts';
import type { Duelo } from './duelo.ts';

/**
 * Entrenamiento (F7): el tutorial paso a paso con el maestro de armas, el poste de práctica
 * (no muere y dice cuánto daño hace cada golpe), el maniquí que ataca siempre por la misma
 * dirección y la práctica libre con las hitboxes a la vista.
 */
export interface PasoTutorial {
  titulo: string;
  texto: string;
  /** El maestro ataca en este paso (para practicar bloqueo, parada y esquiva). */
  maestroAtaca?: DireccionAtaque;
}

export const PASOS_TUTORIAL: PasoTutorial[] = [
  { titulo: 'Los pies', texto: 'Muévete con WASD; Shift para correr. Acércate al maestro de armas.' },
  { titulo: 'Las cuatro direcciones', texto: 'Mueve el ratón hacia un lado para elegir de dónde viene el golpe y haz clic. Golpea desde arriba, abajo, izquierda y derecha.' },
  { titulo: 'La estocada', texto: 'La punta entra donde el filo no: rueda hacia arriba o F para dar una estocada.' },
  { titulo: 'El bloqueo', texto: 'Mantén el clic derecho para bloquear. El maestro te atacará: aguanta dos golpes.', maestroAtaca: 'arriba' },
  { titulo: 'La parada', texto: 'Pulsa bloquear justo antes de que llegue el golpe: lo desvías y te queda el contraataque.', maestroAtaca: 'derecha' },
  { titulo: 'La esquiva', texto: 'Espacio y una dirección: sales del golpe en lugar de pararlo.', maestroAtaca: 'izquierda' },
  { titulo: 'La patada', texto: 'Contra quien se esconde tras la guardia, una patada (E) la rompe.' },
  { titulo: 'La finta', texto: 'Empieza un golpe y pulsa Q antes de que salga: amagas y el rival bloquea en falso.' },
  { titulo: 'El agarre', texto: 'Con la espada larga, R cambia a media espada (precisa, para los huecos) y a golpe de pomo (contundente, contra las placas).' },
  { titulo: 'Los huecos', texto: 'El maestro lleva placas: busca con la punta la axila, la ingle o la rendija del yelmo. Una estocada a media espada entra mejor.' },
];

/** Comprueba los objetivos del tutorial con los eventos y el estado de la simulación. */
export class Tutorial {
  paso = 0;
  private progreso = new Set<string>();
  private inicio: { x: number; z: number } | null = null;
  private fintas = 0;

  get actual(): PasoTutorial | undefined {
    return PASOS_TUTORIAL[this.paso];
  }
  get terminado(): boolean {
    return this.paso >= PASOS_TUTORIAL.length;
  }

  /** Avanza un paso (también lo usa el botón de saltar). Devuelve true si cambió. */
  avanzar(d: Duelo): void {
    this.paso++;
    this.progreso.clear();
    const yo = d.luchadores[0]!;
    this.inicio = { x: yo.pos.x, z: yo.pos.z };
    this.fintas = yo.stats.fintas;
  }

  /** Revisa el paso actual; devuelve true si se ha cumplido. */
  comprobar(d: Duelo, eventos: readonly EventoJuego[]): boolean {
    const yo = d.luchadores[0]!;
    // La distancia del primer paso se mide desde donde empieza el jugador.
    this.inicio ??= { x: yo.pos.x, z: yo.pos.z };
    const tiene = (k: string) => this.progreso.add(k);
    for (const e of eventos) {
      if (e.tipo === 'golpe' && e.atacante === 0) { tiene('golpe'); if (e.hueco) tiene('hueco'); }
      if ((e.tipo === 'bloqueo') && e.defensor === 0) tiene(`bloqueo${this.progreso.has('bloqueo1') ? 2 : 1}`);
      if (e.tipo === 'parada' && e.defensor === 0) tiene('parada');
      if (e.tipo === 'esquiva' && e.luchador === 0) tiene('esquiva');
      if (e.tipo === 'patada' && e.atacante === 0 && e.acierto) tiene('patada');
      if (e.tipo === 'agarre' && e.luchador === 0) tiene(`agarre-${e.agarre}`);
    }
    if (yo.ataque && yo.estado === 'golpe') tiene(`dir-${yo.ataque.dir}`);
    switch (this.paso) {
      case 0: return Math.hypot(yo.pos.x - this.inicio.x, yo.pos.z - this.inicio.z) > 1.5;
      case 1: return ['arriba', 'abajo', 'izquierda', 'derecha'].every((k) => this.progreso.has(`dir-${k}`));
      case 2: return this.progreso.has('dir-estocada');
      case 3: return this.progreso.has('bloqueo2') || this.progreso.has('parada');
      case 4: return this.progreso.has('parada');
      case 5: return this.progreso.has('esquiva');
      case 6: return this.progreso.has('patada');
      case 7: return yo.stats.fintas > this.fintas;
      case 8: return this.progreso.has('agarre-media') || this.progreso.has('agarre-pomo');
      case 9: return this.progreso.has('hueco');
      default: return false;
    }
  }
}

/**
 * Maniquí de práctica: mira al jugador y, cuando lo tiene a tiro, ataca siempre por la dirección
 * elegida, con una pausa entre golpe y golpe. Sin dirección se queda quieto (poste).
 */
export function comandoManiqui(d: Duelo, id: number, dir: DireccionAtaque | null, cadaTicks = 110): Comando {
  const yo = d.luchadores[id]!, jugador = d.luchadores[0]!;
  const yaw = yawHacia(jugador.pos.x - yo.pos.x, jugador.pos.z - yo.pos.z);
  const c = comandoVacio(yaw);
  if (!dir || yo.estado !== 'libre') return c;
  const dist = Math.hypot(jugador.pos.x - yo.pos.x, jugador.pos.z - yo.pos.z);
  // Se acerca solo hasta su distancia de golpe; no persigue.
  if (dist > 2.4 && dist < 5) c.mz = 0.6;
  if (dist < 2.6 && d.tick % cadaTicks === 0) {
    if (dir === 'estocada') c.estocada = true;
    else { c.atacar = true; c.dir = dir; }
  }
  return c;
}

/** Texto del último golpe al poste: cuánto, dónde y de qué tipo. */
export function describirGolpe(e: Extract<EventoJuego, { tipo: 'golpe' }>): string {
  const zona = e.hueco ? `hueco: ${e.hueco}` : e.zona;
  const extra = e.resbalon ? ' · resbaló en la placa' : e.aturde ? ' · aturde' : '';
  return `${Math.round(e.danio)} de daño · ${zona} · ${e.tipoDanio} contra ${e.material}${extra}`;
}
