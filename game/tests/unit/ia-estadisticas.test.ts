// Herramienta de ajuste, no una prueba: ESTADISTICAS=1 npx vitest run ia-estadisticas
import { it } from 'vitest';
import { IADuelo } from '../../src/ai/duelo-ia.ts';
import { Duelo, iniciarFisica } from '../../src/modes/duelo.ts';
import type { Dificultad } from '../../src/combat/datos.ts';

it.skipIf(!process.env.ESTADISTICAS)('estadísticas de IA contra IA', async () => {
  await iniciarFisica();
  const arm = process.env.ARMADURA ?? 'maniqui_gambeson';
  for (const dif of [['caballero', 'caballero'], ['campeon', 'escudero'], ['maestro_armas', 'campeon']] as [Dificultad, Dificultad][]) {
    let tot = 0, asaltos = 0;
    const zonas: Record<string, number> = {}, ev: Record<string, number> = {}, gan = [0, 0];
    for (let s = 1; s <= 8; s++) {
      const d = new Duelo({ semilla: s, luchadores: [{ nombre: 'A', arma: 'espada_larga', armadura: arm, asistencia: 'clasico' }, { nombre: 'B', arma: 'espada_larga', armadura: arm, asistencia: 'clasico' }] });
      const ias = [new IADuelo(0, dif[0], s), new IADuelo(1, dif[1], s)];
      d.bus.onTodos((e) => { ev[e.tipo] = (ev[e.tipo] ?? 0) + 1; if (e.tipo === 'golpe') zonas[e.zona] = (zonas[e.zona] ?? 0) + 1; });
      while (d.fase !== 'fin' && d.tick < 60 * 600) d.paso([ias[0]!.decidir(d), ias[1]!.decidir(d)]);
      tot += d.tick; asaltos += d.asalto; gan[d.ganador]!++;
    }
    console.log(dif.join(' vs '), `· asalto medio ${(tot / asaltos / 60).toFixed(1)} s · victorias ${gan}\n  ${JSON.stringify(ev)}\n  ${JSON.stringify(zonas)}`);
  }
}, 120_000);
