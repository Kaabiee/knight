import { describe, expect, test } from 'vitest';
import {
  PIEZAS, PREDISENADOS, RANURAS, armaduraDeEquipo, choquesDeCapas, datosJugador, piezasDe, sanearDefinicion, validarEquipo, type Equipo, type Ranura,
} from '../../src/characters/equipo.ts';
import { blasonASvg, blasonar, CASAS, FIGURAS, reglaDeTinturas } from '../../src/heraldica/heraldica.ts';
import { calcularDanio } from '../../src/combat/danio.ts';

describe('equipo y reglas de compatibilidad (F5)', () => {
  test('hay 16 ranuras y cada una tiene al menos dos piezas', () => {
    expect(RANURAS).toHaveLength(16);
    for (const r of RANURAS) expect(piezasDe(r).length).toBeGreaterThanOrEqual(2);
  });

  test('los prediseñados son válidos tal cual', () => {
    for (const d of Object.values(PREDISENADOS)) {
      const { correcciones } = validarEquipo(d.equipo);
      expect(correcciones, d.nombre).toEqual([]);
    }
  });

  test('las placas exigen acolchado debajo', () => {
    const e = { ...PREDISENADOS.sin_yelmo!.equipo, torsoAcolchado: 'camisa', torsoPlacas: 'peto' };
    const r = validarEquipo(e, 'torsoPlacas');
    expect(r.equipo.torsoAcolchado).toBe('jubon');
    expect(r.correcciones[0]?.motivo).toMatch(/acolchada/);
  });

  test('el almete exige gorjal; si se quita el gorjal, cambia el yelmo', () => {
    const base = PREDISENADOS.milanes!.equipo;
    expect(validarEquipo({ ...base, cuello: 'cuello_ninguno' }, 'cuello').equipo.yelmo).not.toBe('almete');
    expect(validarEquipo({ ...base, cuello: 'cuello_ninguno', yelmo: 'almete' }, 'yelmo').equipo.cuello).toBe('gorjal');
  });

  test('la sobreveste larga pasa a la corta con escarcelas', () => {
    const r = validarEquipo({ ...PREDISENADOS.milanes!.equipo, sobreveste: 'sobreveste' });
    expect(r.equipo.sobreveste).toBe('sobreveste_corta');
  });

  test('una visera sin bacinete se quita; elegirla pone el bacinete', () => {
    const e = { ...PREDISENADOS.normando!.equipo, visera: 'visera_perro' };
    expect(validarEquipo(e).equipo.visera).toBe('visera_ninguna');
    expect(validarEquipo(e, 'visera').equipo.yelmo).toBe('bacinete');
  });

  test('prueba automática de clipping: en TODAS las combinaciones de las ranuras con capas, cada capa queda fuera de la anterior', () => {
    const conCapas: Ranura[] = ['torsoAcolchado', 'torsoMalla', 'torsoPlacas', 'brazos', 'muslos', 'espinillas', 'sobreveste', 'cintura'];
    const base: Equipo = { ...PREDISENADOS.sin_yelmo!.equipo };
    let combinaciones = 0;
    const recorrer = (i: number, e: Equipo) => {
      if (i === conCapas.length) {
        const v = validarEquipo(e).equipo;
        expect(choquesDeCapas(v), JSON.stringify(v)).toEqual([]);
        combinaciones++;
        return;
      }
      for (const p of piezasDe(conCapas[i]!)) recorrer(i + 1, { ...e, [conCapas[i]!]: p });
    };
    recorrer(0, base);
    expect(combinaciones).toBeGreaterThan(1000);
  });

  test('cualquier pieza elegida en cualquier prediseñado da un equipo válido y estable', () => {
    for (const d of Object.values(PREDISENADOS)) {
      for (const r of RANURAS) for (const p of piezasDe(r)) {
        const v = validarEquipo({ ...d.equipo, [r]: p }, r).equipo;
        expect(validarEquipo(v).correcciones, `${d.id} + ${p}`).toEqual([]);
      }
    }
  });
});

describe('armadura en el combate y datos honestos', () => {
  test('más placas → menos daño de corte en el torso', () => {
    const normando = armaduraDeEquipo(PREDISENADOS.normando!.equipo);
    const milanes = armaduraDeEquipo(PREDISENADOS.milanes!.equipo);
    expect(calcularDanio(20, 'corte', 'torso', milanes).danio).toBeLessThan(calcularDanio(20, 'corte', 'torso', normando).danio);
    expect(milanes.zonas.torso[0]).toBe('placas');
  });

  test('los huecos de las placas: rendija con el yelmo cerrado, axilas, ingles y corvas', () => {
    const milanes = armaduraDeEquipo(PREDISENADOS.milanes!.equipo);
    expect(milanes.huecos).toEqual(expect.arrayContaining(['rendija', 'axila', 'ingle', 'corva']));
    // Con un yelmo abierto no hay rendija; sin placas no hay huecos que buscar.
    expect(armaduraDeEquipo({ ...PREDISENADOS.milanes!.equipo, yelmo: 'capelina', cuello: 'camal' }).huecos).not.toContain('rendija');
    expect(armaduraDeEquipo(PREDISENADOS.normando!.equipo).huecos).toEqual([]);
  });

  test('el peso es la suma de las fichas y los datos están en rango', () => {
    const d = PREDISENADOS.brigantina!;
    const peso = RANURAS.reduce((s, r) => s + PIEZAS[d.equipo[r]]!.peso, 0);
    const datos = datosJugador(d);
    expect(datos.peso).toBeCloseTo(peso, 1);
    for (const v of Object.values(datos.proteccion)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
    expect(datos.vision).toBeLessThan(100); // visera bajada
    expect(datosJugador(PREDISENADOS.sin_yelmo!).vision).toBe(180);
  });

  test('una carta manipulada se sanea', () => {
    const d = sanearDefinicion({ version: 1, nombre: 'X'.repeat(200), equipo: { yelmo: 'cañón', torsoPlacas: 'peto' }, cuerpo: { altura: 9 } })!;
    expect(d.nombre.length).toBeLessThanOrEqual(40);
    expect(d.equipo.yelmo).toBe('yelmo_ninguno');
    expect(d.equipo.torsoAcolchado).not.toBe('camisa');
    expect(d.cuerpo.altura).toBeLessThanOrEqual(1.92);
    expect(sanearDefinicion({ version: 2 })).toBeNull();
  });
});

describe('heráldica', () => {
  test('hay al menos 20 figuras y todas generan un SVG', () => {
    expect(Object.keys(FIGURAS).length).toBeGreaterThanOrEqual(20);
    for (const f of Object.keys(FIGURAS)) {
      const svg = blasonASvg({ ...CASAS.ardemar.blason, figura: f }, 'escudo', 128);
      expect(svg).toMatch(/^<svg/);
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });

  test('las cuatro casas cumplen la regla de tinturas', () => {
    for (const c of Object.values(CASAS)) expect(reglaDeTinturas(c.blason), c.nombre).toEqual([]);
  });

  test('el modo heraldista avisa de color sobre color y de metal sobre metal', () => {
    const b = { ...CASAS.ardemar.blason, campo: 'gules' as const, figura: 'leon', figuraTintura: 'azur' as const, pieza: 'ninguna' as const };
    expect(reglaDeTinturas(b)[0]).toMatch(/color sobre color/);
    expect(reglaDeTinturas({ ...b, campo: 'oro', figuraTintura: 'plata' })[0]).toMatch(/metal sobre metal/);
    expect(reglaDeTinturas({ ...b, campo: 'armino', figuraTintura: 'plata' })).toEqual([]);
  });

  test('blasonado en palabras', () => {
    expect(blasonar(CASAS.brenhal.blason)).toBe('De azur, jefe de plata, lobo (cabeza) de plata.');
  });
});
