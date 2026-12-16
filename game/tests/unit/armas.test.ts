import { describe, expect, it } from 'vitest';
import { generarArma } from '../../src/armas/generador.ts';
import { ARMAS, ARMAS_DEMO, ESCUDOS, golpeDe } from '../../src/combat/datos.ts';
import { calcularDanio, puedeResbalar } from '../../src/combat/danio.ts';
import { ARMADURAS } from '../../src/combat/datos.ts';
import { comandoVacio } from '../../src/core/comandos.ts';
import { Duelo, iniciarFisica } from '../../src/modes/duelo.ts';
import { usaEscudo } from '../../src/combat/luchador.ts';
import { acercar, mirando } from './ayuda.ts';

describe('armas (F6)', () => {
  it('el generador hace las 8 armas de la demo a escala y con su peso real (±25 %)', () => {
    for (const id of ARMAS_DEMO) {
      const g = generarArma(id);
      const peso = ARMAS[id]!.peso;
      expect(g.partes.length, id).toBeGreaterThan(2);
      expect(Math.abs(g.masa - peso) / peso, `${id}: ${g.masa.toFixed(2)} kg frente a ${peso} kg`).toBeLessThan(0.25);
      // Las de asta y las contundentes tienen el centro de masas lejos de la mano; las espadas, cerca.
      if (ARMAS[id]!.clase === 'asta') expect(g.equilibrio, id).toBeGreaterThan(0.4);
      if (id === 'espada_armas' || id === 'espada_larga') expect(g.equilibrio, id).toBeLessThan(0.25);
    }
  });

  it('la personalización cambia la hoja sin romper el peso', () => {
    const a = generarArma('espada_armas', { hoja: 'X', guarda: 'curva', pomo: 'disco' });
    const b = generarArma('espada_armas', { hoja: 'XV', guarda: 'anillo', pomo: 'pera' });
    expect(a.masa).not.toBeCloseTo(b.masa, 3);
    for (const g of [a, b]) expect(Math.abs(g.masa - 1.1) / 1.1).toBeLessThan(0.35);
  });

  it('contra placas rinden el martillo y la punta en los huecos; contra malla, la estocada', () => {
    const placas = ARMADURAS.maniqui_placas!, malla = ARMADURAS.maniqui_malla!;
    const martillo = golpeDe(ARMAS.martillo!, 'normal', 'corte');
    const espada = golpeDe(ARMAS.espada_armas!, 'normal', 'corte');
    const punta = golpeDe(ARMAS.espada_larga!, 'media', 'estocada');
    const d = (g: { tipo: never; danio: number }, arm: typeof placas, hueco?: string) => calcularDanio(g.danio, g.tipo, 'torso', arm, undefined, { hueco: hueco as never }).danio;
    expect(d(martillo as never, placas)).toBeGreaterThan(d(espada as never, placas) * 2);
    expect(d(punta as never, placas, 'axila')).toBeGreaterThan(d(espada as never, placas) * 3);
    const estocada = golpeDe(ARMAS.espada_armas!, 'normal', 'estocada');
    expect(d(estocada as never, malla)).toBeGreaterThan(d(espada as never, malla));
  });

  it('el filo resbala en las placas, pero no si entra por un hueco', () => {
    const capas = ARMADURAS.maniqui_placas!.zonas.torso;
    expect(puedeResbalar('corte', capas, null)).toBe(true);
    expect(puedeResbalar('corte', capas, 'axila')).toBe(false);
    expect(puedeResbalar('contundente', capas, null)).toBe(false);
  });

  it('los escudos solo se embrazan con armas de una mano', async () => {
    await iniciarFisica();
    expect(Object.keys(ESCUDOS)).toEqual(expect.arrayContaining(['cometa', 'heater', 'broquel']));
    const d = new Duelo({ semilla: 3, luchadores: [
      { nombre: 'A', arma: 'espada_armas', armadura: 'maniqui_malla', asistencia: 'clasico', escudo: 'heater' },
      { nombre: 'B', arma: 'alabarda', armadura: 'maniqui_malla', asistencia: 'clasico', escudo: 'heater' },
    ] });
    expect(usaEscudo(d.luchadores[0]!)).toBe(true);
    expect(usaEscudo(d.luchadores[1]!)).toBe(false);
  });
});

describe('agarres, desarme y armas en el suelo (F6)', () => {
  it('R cambia de agarre la espada larga: normal → media espada → pomo', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 5, luchadores: [
      { nombre: 'A', arma: 'espada_larga', armadura: 'maniqui_malla', asistencia: 'clasico' },
      { nombre: 'B', arma: 'espada_larga', armadura: 'maniqui_malla', asistencia: 'clasico' },
    ] });
    const vistos: string[] = [];
    d.bus.on('agarre', (e) => vistos.push(e.agarre));
    for (let k = 0; k < 2; k++) {
      d.paso([mirando(d, 0, { agarre: true }), mirando(d, 1)]);
      for (let i = 0; i < 40; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
    }
    expect(vistos).toEqual(['media', 'pomo']);
    expect(d.luchadores[0]!.agarre).toBe('pomo');
  });

  it('un desarme deja el arma en el suelo y se puede recoger con R', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 7, luchadores: [
      { nombre: 'A', arma: 'maza', armadura: 'maniqui_malla', asistencia: 'clasico' },
      { nombre: 'B', arma: 'espada_larga', armadura: 'maniqui_malla', asistencia: 'clasico' },
    ] });
    acercar(d, 2.2);
    const [a, b] = d.luchadores as [typeof d.luchadores[0] & object, typeof d.luchadores[0] & object];
    (d as unknown as { desarmar: (l: unknown, p: unknown, q: unknown) => void }).desarmar(a, b, a.pos);
    expect(a.activa).toBe('punos');
    expect(d.armasSueltas.length).toBe(1);
    for (let i = 0; i < 120; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
    const suelta = d.armasSueltas[0]!;
    expect(suelta.enSuelo).toBe(true);
    // Camina hasta el arma y la recoge.
    for (let i = 0; i < 400 && !d.armaCerca(a); i++) {
      const yaw = Math.atan2(-(suelta.pos.x - a.pos.x), -(suelta.pos.z - a.pos.z));
      d.paso([{ ...comandoVacio(yaw), mz: 1 }, mirando(d, 1)]);
    }
    expect(d.armaCerca(a)).not.toBeNull();
    const recogidas: string[] = [];
    d.bus.on('recoger', (e) => recogidas.push(e.arma));
    d.paso([mirando(d, 0, { agarre: true }), mirando(d, 1)]);
    for (let i = 0; i < 60; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
    expect(recogidas).toEqual(['maza']);
    expect(a.activa).toBe('principal');
    expect(d.armasSueltas.length).toBe(0);
  });
});
