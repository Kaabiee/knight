import { describe, expect, it } from 'vitest';
import { calcularDanio, multiplicadorArmadura } from '../../src/combat/danio.ts';
import { ARMADURAS, REGLAS } from '../../src/combat/datos.ts';

describe('daño por zonas y armadura (sección 10.7)', () => {
  it('sin armadura usa la fila "ninguna" de la matriz', () => {
    expect(multiplicadorArmadura('corte', [], false)).toBe(1);
    expect(multiplicadorArmadura('contundente', [], false)).toBe(REGLAS.matriz.contundente.ninguna);
  });
  it('manda la capa más fuerte', () => {
    expect(multiplicadorArmadura('corte', ['placas'], false)).toBe(0.05);
    expect(multiplicadorArmadura('estocada', ['malla'], false)).toBe(0.5);
  });
  it('las capas de debajo suman un poco', () => {
    const solo = multiplicadorArmadura('corte', ['malla'], false);
    const conAcolchado = multiplicadorArmadura('corte', ['malla', 'acolchado'], false);
    expect(conAcolchado).toBeLessThan(solo);
    expect(conAcolchado).toBeGreaterThan(solo * 0.85);
  });
  it('la estocada en un hueco de las placas hace casi todo el daño', () => {
    expect(multiplicadorArmadura('estocada', ['placas'], true)).toBe(0.9);
    expect(multiplicadorArmadura('estocada', ['placas'], false)).toBe(0.1);
    // El corte no aprovecha el hueco.
    expect(multiplicadorArmadura('corte', ['placas'], true)).toBe(0.05);
  });
  it('contra placas sirve más lo contundente que el corte (estrategia)', () => {
    const placas = ARMADURAS.maniqui_placas!;
    const corte = calcularDanio(30, 'corte', 'torso', placas).danio;
    const maza = calcularDanio(30, 'contundente', 'torso', placas).danio;
    expect(maza).toBeGreaterThan(corte * 5);
  });
  it('la zona multiplica: la cabeza duele más que una mano', () => {
    const nada = ARMADURAS.sin_armadura!;
    expect(calcularDanio(20, 'corte', 'cabeza', nada).danio).toBe(30);
    expect(calcularDanio(20, 'corte', 'manos', nada).danio).toBe(10);
  });
});
