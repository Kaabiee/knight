import { REGLAS, type Reglas } from './datos.ts';

/** Factor de peso de la armadura (0 sin armadura, 1 con unos 30 kg). Pesa más → cansa antes y recupera más despacio. */
export const factorPeso = (pesoKg: number): number => Math.min(1, Math.max(0, pesoKg / 30));

export function costeAccion(base: number, pesoKg: number, encadenado = 0, reglas: Reglas = REGLAS): number {
  return base * (1 + 0.2 * factorPeso(pesoKg)) * (1 + reglas.estamina.encadenadoExtra * encadenado);
}

/** Estamina recuperada en un paso de simulación. */
export function regenPorTick(pesoKg: number, ticksDesdeGasto: number, bloqueando: boolean, reglas: Reglas = REGLAS): number {
  if (ticksDesdeGasto < reglas.estamina.retrasoRegenTicks) return 0;
  let r = reglas.estamina.regenPorSeg / reglas.ticksPorSegundo;
  r *= 1 - 0.3 * factorPeso(pesoKg);
  if (bloqueando) r *= reglas.estamina.regenBloqueando;
  return r;
}
