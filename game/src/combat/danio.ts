import type { TipoDanio, Zona } from '../core/comandos.ts';
import { REGLAS, type Armadura, type Hueco, type Proteccion, type Reglas } from './datos.ts';

const ORDEN: Record<Proteccion, number> = { ninguna: 0, acolchado: 1, malla: 2, placas: 3 };

/** Tipos de golpe que buscan los huecos de las placas (la punta y el pico). */
export const BUSCA_HUECOS: readonly TipoDanio[] = ['estocada', 'perforante'];

/**
 * Multiplicador de daño de un tipo de golpe contra las capas de una zona (sección 10.7):
 * manda la capa más fuerte y las de debajo suman un poco. En un hueco, una estocada o un pico
 * no encuentran las placas: queda lo que haya debajo, como mucho el valor de hueco de la matriz.
 */
export function multiplicadorArmadura(tipo: TipoDanio, capas: readonly Proteccion[], hueco: boolean, reglas: Reglas = REGLAS): number {
  const fila = reglas.matriz[tipo] as Record<string, number>;
  if (capas.length === 0) return fila.ninguna!;
  const ordenadas = [...capas].sort((a, b) => ORDEN[b] - ORDEN[a]);
  const fuerte = ordenadas[0]!;
  if (fuerte === 'placas' && hueco && BUSCA_HUECOS.includes(tipo)) {
    let m = fila.placasHueco ?? fila.placas!;
    const debajo = ordenadas.slice(1);
    if (debajo.length) m = Math.min(m, multiplicadorArmadura(tipo, debajo, false, reglas));
    return m;
  }
  let m = fila[fuerte]!;
  // Cada capa inferior reduce un poco lo que queda (capaInferiorSuma = 15 % de su propia protección).
  for (const c of ordenadas.slice(1)) {
    const protCapa = 1 - fila[c]!;
    m *= 1 - protCapa * reglas.capaInferiorSuma;
  }
  return m;
}

export interface OpcionesDanio {
  /** Hueco por el que entró el golpe, si la armadura lo deja abierto. */
  hueco?: Hueco | null;
  /** El golpe llegó en ángulo y resbaló en las placas. */
  resbalon?: boolean;
  /** Multiplicador global de las reglas de la partida. */
  multiplicador?: number;
}

export function calcularDanio(
  base: number, tipo: TipoDanio, zona: Zona, armadura: Armadura, reglas: Reglas = REGLAS, op: OpcionesDanio = {},
): { danio: number; material: Proteccion; hueco: Hueco | null } {
  const capas = armadura.zonas[zona] ?? [];
  const hueco = op.hueco && armadura.huecos.includes(op.hueco) && capas.includes('placas') && BUSCA_HUECOS.includes(tipo) ? op.hueco : null;
  const mult = multiplicadorArmadura(tipo, capas, !!hueco, reglas);
  const zonaMult = (reglas.zonas as Record<Zona, number>)[zona];
  const ordenadas = [...capas].sort((a, b) => ORDEN[b] - ORDEN[a]);
  // El material que suena: en un hueco, lo que hay debajo de las placas.
  const material: Proteccion = (hueco ? ordenadas.find((c) => c !== 'placas') : ordenadas[0]) ?? 'ninguna';
  let d = base * mult * zonaMult * (op.multiplicador ?? 1);
  if (op.resbalon) d *= reglas.combate.resbalon.factor;
  return { danio: Math.round(d * 10) / 10, material, hueco };
}

/** ¿Puede resbalar este golpe? Solo el filo y la punta contra placas; lo contundente y el pico muerden. */
export function puedeResbalar(tipo: TipoDanio, capas: readonly Proteccion[], hueco: Hueco | null): boolean {
  return !hueco && (tipo === 'corte' || tipo === 'estocada') && capas.includes('placas');
}
