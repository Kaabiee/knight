import type { TipoDanio, Zona } from '../core/comandos.ts';
import { REGLAS, type Armadura, type Proteccion, type Reglas } from './datos.ts';

const ORDEN: Record<Proteccion, number> = { ninguna: 0, acolchado: 1, malla: 2, placas: 3 };

/**
 * Multiplicador de daño de un tipo de golpe contra las capas de una zona (sección 10.7):
 * manda la capa más fuerte y las de debajo suman un poco.
 */
export function multiplicadorArmadura(tipo: TipoDanio, capas: readonly Proteccion[], hueco: boolean, reglas: Reglas = REGLAS): number {
  const fila = reglas.matriz[tipo] as Record<string, number>;
  if (capas.length === 0) return fila.ninguna!;
  const ordenadas = [...capas].sort((a, b) => ORDEN[b] - ORDEN[a]);
  const fuerte = ordenadas[0]!;
  let m: number;
  if (fuerte === 'placas' && hueco && tipo === 'estocada') {
    // En un hueco las placas no protegen: queda lo que haya debajo, como mínimo el valor de hueco.
    m = fila.placasHueco!;
    const debajo = ordenadas.slice(1);
    if (debajo.length) m = Math.min(m, multiplicadorArmadura(tipo, debajo, false, reglas));
    return m;
  }
  m = fila[fuerte]!;
  // Cada capa inferior reduce un poco lo que queda (capaInferiorSuma = 15 % de su propia protección).
  for (const c of ordenadas.slice(1)) {
    const protCapa = 1 - fila[c]!;
    m *= 1 - protCapa * reglas.capaInferiorSuma;
  }
  return m;
}

export function calcularDanio(
  base: number, tipo: TipoDanio, zona: Zona, armadura: Armadura, reglas: Reglas = REGLAS,
): { danio: number; material: Proteccion } {
  const capas = armadura.zonas[zona] ?? [];
  const hueco = armadura.huecos.includes(zona);
  const mult = multiplicadorArmadura(tipo, capas, hueco, reglas);
  const zonaMult = (reglas.zonas as Record<Zona, number>)[zona];
  const material: Proteccion = capas.length ? [...capas].sort((a, b) => ORDEN[b] - ORDEN[a])[0]! : 'ninguna';
  return { danio: Math.round(base * mult * zonaMult * 10) / 10, material };
}
