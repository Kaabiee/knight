import { describe, expect, test } from 'vitest';
import { armarCaballero } from '../../src/characters/armero.ts';
import { crearEsqueleto } from '../../src/characters/cuerpo.ts';
import { PREDISENADOS, RANURAS, piezasDe, validarEquipo } from '../../src/characters/equipo.ts';

const claves = new Map<string, number>();
const M = (c: string) => { if (!claves.has(c)) claves.set(c, claves.size); return claves.get(c)!; };

describe('armero (geometría de las piezas)', () => {
  test('cada prediseñado da una malla válida: sin NaN, pesos que suman 1 y menos de 100 ms', () => {
    for (const d of Object.values(PREDISENADOS)) {
      const { reposo } = crearEsqueleto(d.cuerpo);
      armarCaballero(d, d.cuerpo, reposo, M as never, true); // en caliente, como al cambiar piezas en la Armería
      const t0 = performance.now();
      const { geo } = armarCaballero(d, d.cuerpo, reposo, M as never, true);
      const ms = performance.now() - t0;
      const p = geo.getAttribute('position'), w = geo.getAttribute('skinWeight');
      for (let i = 0; i < p.count; i++) {
        expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)), d.id).toBe(true);
        expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 3);
      }
      // Una llamada de dibujo por material: los grupos no repiten material.
      const mats = geo.groups.map((g) => g.materialIndex);
      expect(new Set(mats).size, d.id).toBe(mats.length);
      expect(ms, d.id).toBeLessThan(100);
    }
  });

  test('todas las piezas de todas las ranuras se pueden generar', () => {
    const base = PREDISENADOS.brigantina!;
    for (const r of RANURAS) for (const id of piezasDe(r)) {
      const d = structuredClone(base);
      d.equipo = validarEquipo({ ...d.equipo, [r]: id }, r).equipo;
      const { reposo } = crearEsqueleto(d.cuerpo);
      for (const bac of [true, false]) {
        const { geo } = armarCaballero(d, d.cuerpo, reposo, M as never, bac);
        expect(geo.getAttribute('position').count, id).toBeGreaterThan(1000);
      }
    }
    for (const escudo of ['cometa', 'heater', 'broquel'] as const) {
      const d = { ...structuredClone(base), escudo };
      const { reposo } = crearEsqueleto(d.cuerpo);
      expect(() => armarCaballero(d, d.cuerpo, reposo, M as never, true)).not.toThrow();
    }
  });
});
