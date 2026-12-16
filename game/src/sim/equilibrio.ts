import { IADuelo } from '../ai/duelo-ia.ts';
import { ARMAS_DEMO, type Dificultad } from '../combat/datos.ts';
import { Duelo } from '../modes/duelo.ts';

/** Armaduras del simulador (sección 9 y 10.7): de nada a placas completas. */
export const ARMADURAS_SIM = ['sin_armadura', 'maniqui_gambeson', 'maniqui_malla', 'maniqui_placas'] as const;
export interface Equipamiento { arma: string; armadura: string; escudo?: string | null }
/** Las 8 armas con cada armadura; la espada de armas lleva escudo triangular, como en la tabla de la sección 9. */
export function equipamientos(): Equipamiento[] {
  const res: Equipamiento[] = [];
  for (const arma of ARMAS_DEMO) for (const armadura of ARMADURAS_SIM) res.push({ arma, armadura, escudo: arma === 'espada_armas' ? 'heater' : null });
  return res;
}

export interface ResultadoDuelo { a: number; b: number; ganador: number; ticks: number }

/** Un duelo de IA contra IA a un asalto, sin dibujo. Devuelve 0, 1 o -1 (empate por tiempo agotado). */
export function dueloSimulado(a: Equipamiento, b: Equipamiento, semilla: number, dificultad: Dificultad = 'campeon', maxSeg = 150): { ganador: number; ticks: number } {
  const d = new Duelo({
    semilla,
    reglas: { asaltos: 1, victoria: 'muerte', remates: false, tiempoAsaltoSeg: maxSeg },
    luchadores: [
      { nombre: 'A', arma: a.arma, armadura: a.armadura, asistencia: 'clasico', escudo: a.escudo ?? null },
      { nombre: 'B', arma: b.arma, armadura: b.armadura, asistencia: 'clasico', escudo: b.escudo ?? null },
    ],
  });
  const ias = [new IADuelo(0, dificultad, semilla), new IADuelo(1, dificultad, semilla + 1)];
  const max = (maxSeg + 5) * 60;
  while (d.fase !== 'fin' && d.tick < max) d.paso([ias[0]!.decidir(d), ias[1]!.decidir(d)]);
  const r = { ganador: d.ganador, ticks: d.tick };
  d.liberar();
  return r;
}
