import { describe, expect, it } from 'vitest';
import { costeAccion, regenPorTick } from '../../src/combat/estamina.ts';
import { REGLAS } from '../../src/combat/datos.ts';

describe('estamina y peso (sección 10.6)', () => {
  it('encadenar cuesta más cada vez', () => {
    expect(costeAccion(10, 0, 1)).toBeGreaterThan(costeAccion(10, 0, 0));
    expect(costeAccion(10, 0, 2)).toBeGreaterThan(costeAccion(10, 0, 1));
  });
  it('la armadura pesada cansa antes', () => {
    expect(costeAccion(10, 25)).toBeGreaterThan(costeAccion(10, 0));
  });
  it('no se recupera hasta que pasa el retraso', () => {
    expect(regenPorTick(0, 0, false)).toBe(0);
    expect(regenPorTick(0, REGLAS.estamina.retrasoRegenTicks, false)).toBeGreaterThan(0);
  });
  it('la armadura pesada y el bloqueo recuperan más despacio', () => {
    const t = REGLAS.estamina.retrasoRegenTicks;
    expect(regenPorTick(25, t, false)).toBeLessThan(regenPorTick(0, t, false));
    expect(regenPorTick(0, t, true)).toBeLessThan(regenPorTick(0, t, false));
  });
});
