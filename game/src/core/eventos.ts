import type { DireccionAtaque, TipoDanio, Zona } from './comandos.ts';

export type Vec3 = { x: number; y: number; z: number };

/** Todo lo que ocurre en el combate. Audio, cámara, interfaz y público escuchan sin depender unos de otros. */
export type EventoJuego =
  | { tipo: 'ataqueInicio'; luchador: number; direccion: DireccionAtaque; encadenado: number }
  | {
      tipo: 'golpe'; atacante: number; defensor: number; zona: Zona; danio: number; tipoDanio: TipoDanio; fuerte: boolean; punto: Vec3; material: string;
      /** Hueco de la armadura por el que entró (rendija, axila, ingle, corva). */
      hueco?: string;
      /** Golpe en ángulo que resbaló en las placas. */
      resbalon?: boolean;
      sangre?: boolean;
      aturde?: boolean;
    }
  | { tipo: 'choque'; a: number; b: number; punto: Vec3 }
  | { tipo: 'desarme'; luchador: number; por: number; arma: string; punto: Vec3 }
  | { tipo: 'recoger'; luchador: number; arma: string }
  | { tipo: 'agarre'; luchador: number; agarre: string; nombre: string }
  | { tipo: 'cambioArma'; luchador: number; arma: string }
  | { tipo: 'cubierto'; atacante: number; defensor: number; punto: Vec3 }
  | { tipo: 'rendido'; luchador: number }
  | { tipo: 'remate'; atacante: number; defensor: number }
  | { tipo: 'perdon'; atacante: number; defensor: number }
  | { tipo: 'tiempo'; asalto: number }
  | { tipo: 'bloqueo'; atacante: number; defensor: number; punto: Vec3 }
  | { tipo: 'parada'; atacante: number; defensor: number; punto: Vec3 }
  | { tipo: 'guardiaRota'; luchador: number; motivo: 'estamina' | 'patada' }
  | { tipo: 'finta'; luchador: number }
  | { tipo: 'patada'; atacante: number; defensor: number; acierto: boolean; punto: Vec3 }
  | { tipo: 'esquiva'; luchador: number }
  | { tipo: 'silbido'; luchador: number; punto: Vec3 }
  | { tipo: 'caida'; luchador: number }
  | { tipo: 'asaltoInicio'; asalto: number }
  /** `ganador` es el índice del equipo (en el duelo, el del luchador). -1: empate. */
  | { tipo: 'asaltoFin'; ganador: number; asalto: number }
  | { tipo: 'combateFin'; ganador: number };

type Oyente<T extends EventoJuego['tipo']> = (e: Extract<EventoJuego, { tipo: T }>) => void;

export class BusEventos {
  private oyentes = new Map<string, Set<(e: EventoJuego) => void>>();
  private todos = new Set<(e: EventoJuego) => void>();

  on<T extends EventoJuego['tipo']>(tipo: T, fn: Oyente<T>): () => void {
    let s = this.oyentes.get(tipo);
    if (!s) this.oyentes.set(tipo, (s = new Set()));
    const f = fn as (e: EventoJuego) => void;
    s.add(f);
    return () => s.delete(f);
  }
  onTodos(fn: (e: EventoJuego) => void): () => void {
    this.todos.add(fn);
    return () => this.todos.delete(fn);
  }
  emitir(e: EventoJuego): void {
    this.oyentes.get(e.tipo)?.forEach((f) => f(e));
    this.todos.forEach((f) => f(e));
  }
}
