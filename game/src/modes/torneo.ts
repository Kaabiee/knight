import torneoJson from '../data/torneo.json';
import { IADuelo } from '../ai/duelo-ia.ts';
import { Rng } from '../core/rng.ts';
import type { Dificultad, Personalidad, ReglasPartida } from '../combat/datos.ts';
import { PREDISENADOS, armaduraDeEquipo, type DefinicionCaballero } from '../characters/equipo.ts';
import { CASAS } from '../heraldica/heraldica.ts';
import { Duelo, type ConfigLuchador } from './duelo.ts';

/**
 * El torneo de la Gran Liza (sección 12): cuadro de 8 con eliminación directa. El jugador va en
 * una mitad y el Campeón de Varcastro espera en la otra; los otros seis puestos se sortean entre
 * los demás rivales. Los combates entre la IA se simulan sin dibujar (son deterministas).
 */
export interface RivalTorneo {
  id: string; nombre: string; casa: string; dificultad: Dificultad; personalidad: Personalidad; arma: string;
  escudo?: string; caballero: string; apodo: string; secundaria?: string; final?: boolean; cuerpo?: string;
}
export const RIVALES = torneoJson.rivales as RivalTorneo[];
export const REGLAS_TORNEO = torneoJson.reglas as Partial<ReglasPartida>;
export const RONDAS = ['Cuartos de final', 'Semifinal', 'Final'];

/** Sorteo del cuadro: índice 0 es el jugador; el campeón va al último puesto (la otra mitad). */
export function sortearCuadro(semilla: number): (RivalTorneo | null)[] {
  const rng = new Rng(semilla);
  const campeon = RIVALES.find((r) => r.final)!;
  const resto = RIVALES.filter((r) => !r.final);
  for (let i = resto.length - 1; i > 0; i--) {
    const j = Math.floor(rng.siguiente() * (i + 1));
    [resto[i], resto[j]] = [resto[j]!, resto[i]!];
  }
  return [null, ...resto.slice(0, 6), campeon];
}

/** Caballero de un rival: el prediseñado que viste, con las armas de su casa. */
export function definicionRival(r: RivalTorneo): DefinicionCaballero {
  const base = structuredClone(PREDISENADOS[r.caballero] ?? PREDISENADOS.brigantina!);
  base.id = `torneo-${r.id}`;
  base.nombre = r.nombre;
  const casa = CASAS[r.casa as keyof typeof CASAS];
  if (casa) base.heraldica = structuredClone(casa.blason);
  if (r.cuerpo === 'femenino') base.cuerpo = { ...base.cuerpo, tipo: 'femenino' };
  base.escudo = (r.escudo ?? 'ninguno') as DefinicionCaballero['escudo'];
  base.arma = { principal: r.arma, secundaria: r.secundaria ?? null };
  return base;
}

export function luchadorRival(r: RivalTorneo, equipo: number): ConfigLuchador {
  const d = definicionRival(r);
  return {
    nombre: r.nombre, arma: r.arma, armadura: 'maniqui_gambeson', asistencia: 'clasico', equipo,
    armaduraDatos: armaduraDeEquipo(d.equipo, d.nombre), definicion: d, secundaria: r.secundaria ?? null,
    escudo: r.escudo ?? null,
  };
}

/** Simula un combate entre dos rivales de la IA (sin dibujar). Devuelve 0 o 1 y el marcador. */
export function simularCombate(a: RivalTorneo, b: RivalTorneo, semilla: number): { ganador: 0 | 1; marcador: string } {
  const duelo = new Duelo({ semilla, luchadores: [luchadorRival(a, 0), luchadorRival(b, 1)], reglas: REGLAS_TORNEO });
  const ias = [new IADuelo(0, a.dificultad, semilla, a.personalidad), new IADuelo(1, b.dificultad, semilla + 1, b.personalidad)];
  // Tope de seguridad: 20 minutos de combate simulado.
  for (let t = 0; t < 60 * 60 * 20 && duelo.fase !== 'fin'; t++) duelo.paso(ias.map((ia) => ia.decidir(duelo)));
  const ganador = (duelo.ganador === 1 ? 1 : 0) as 0 | 1;
  const marcador = `${duelo.victorias[0]}–${duelo.victorias[1]}`;
  duelo.liberar();
  return { ganador, marcador };
}

/** Presentación del heraldo antes de un combate. */
export function presentacion(r: RivalTorneo, jugador: string, ronda: number): string {
  const casa = CASAS[r.casa as keyof typeof CASAS];
  const deCasa = casa ? `, de la casa de ${casa.nombre}` : '';
  return `${RONDAS[ronda] ?? 'Combate'}. ¡En la liza, ${r.nombre}${deCasa}, ${r.apodo}! Y frente a él, ${jugador}. ¡Que Dios reparta suerte!`;
}
