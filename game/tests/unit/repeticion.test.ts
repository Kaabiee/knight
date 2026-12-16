import { describe, expect, it } from 'vitest';
import { IADuelo } from '../../src/ai/duelo-ia.ts';
import { Duelo, iniciarFisica, type ConfigDuelo } from '../../src/modes/duelo.ts';
import { Grabador, Reproductor } from '../../src/replay/grabacion.ts';
import type { Dificultad } from '../../src/combat/datos.ts';

const config = (semilla: number): ConfigDuelo => ({
  semilla,
  luchadores: [
    { nombre: 'Azul', arma: 'espada_larga', armadura: 'maniqui_malla', asistencia: 'clasico' },
    { nombre: 'Rojo', arma: 'espada_larga', armadura: 'maniqui_malla', asistencia: 'clasico' },
  ],
});

function combateIA(semilla: number, pasos: number, dif: [Dificultad, Dificultad] = ['campeon', 'caballero']) {
  const d = new Duelo(config(semilla));
  const ias = [new IADuelo(0, dif[0], semilla), new IADuelo(1, dif[1], semilla)];
  const g = new Grabador(d.config);
  for (let i = 0; i < pasos && d.fase !== 'fin'; i++) {
    const cmds = [ias[0]!.decidir(d), ias[1]!.decidir(d)] as const;
    d.paso(cmds);
    g.anotar(cmds, d);
  }
  return { d, g };
}

describe('repeticiones (comandos + semilla)', () => {
  it('reproducir la grabación da exactamente el mismo combate', async () => {
    await iniciarFisica();
    const { d, g } = combateIA(42, 60 * 60);
    const huellaOriginal = d.huella();
    const r = new Reproductor(g.grabacion);
    const huellaRepeticion = r.reproducirTodo();
    expect(r.divergencias).toEqual([]);
    expect(huellaRepeticion).toBe(huellaOriginal);
    expect(Object.keys(g.grabacion.huellas).length).toBeGreaterThan(5);
  });

  it('la grabación sobrevive a JSON (se puede guardar y cargar)', async () => {
    await iniciarFisica();
    const { d, g } = combateIA(7, 60 * 30);
    const cargada = JSON.parse(JSON.stringify(g.grabacion));
    expect(new Reproductor(cargada).reproducirTodo()).toBe(d.huella());
  });

  it('semillas distintas dan combates distintos', async () => {
    await iniciarFisica();
    expect(combateIA(1, 600).d.huella()).not.toBe(combateIA(2, 600).d.huella());
  });

  it('un combate de IA contra IA termina con un ganador', async () => {
    await iniciarFisica();
    const { d } = combateIA(11, 60 * 60 * 6);
    const s = d.luchadores.map((l) => l.stats);
    console.log(`duración ${(d.tick / 60).toFixed(1)} s · asaltos ${d.asalto} · victorias ${d.victorias} ·`, JSON.stringify(s));
    expect(d.fase).toBe('fin');
    expect(d.ganador).toBeGreaterThanOrEqual(0);
    expect(s[0]!.golpes + s[1]!.golpes).toBeGreaterThan(5);
    expect(s[0]!.bloqueos + s[1]!.bloqueos).toBeGreaterThan(0);
  });
});
