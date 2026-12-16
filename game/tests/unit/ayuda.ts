import { comandoVacio, type Comando } from '../../src/core/comandos.ts';
import { yawHacia } from '../../src/core/matematica.ts';
import type { ModoAsistencia } from '../../src/combat/datos.ts';
import { Duelo, iniciarFisica, type ConfigDuelo } from '../../src/modes/duelo.ts';
import type { Luchador } from '../../src/combat/luchador.ts';

export async function nuevoDuelo(semilla = 1, asist: [ModoAsistencia, ModoAsistencia] = ['clasico', 'clasico'], armadura = 'maniqui_malla'): Promise<Duelo> {
  await iniciarFisica();
  const config: ConfigDuelo = {
    semilla,
    luchadores: [
      { nombre: 'A', arma: 'espada_larga', armadura, asistencia: asist[0] },
      { nombre: 'B', arma: 'espada_larga', armadura, asistencia: asist[1] },
    ],
  };
  return new Duelo(config);
}

/** Comando que mira al rival y no hace nada más. */
export function mirando(d: Duelo, id: number, extra: Partial<Comando> = {}): Comando {
  const yo = d.luchadores[id]!, otro = d.luchadores[1 - id]!;
  return { ...comandoVacio(yawHacia(otro.pos.x - yo.pos.x, otro.pos.z - yo.pos.z)), ...extra };
}

/** Acerca a los dos luchadores hasta `dist` metros. */
export function acercar(d: Duelo, dist = 1.6): void {
  for (let i = 0; i < 600; i++) {
    const [a, b] = d.luchadores as [Luchador, Luchador];
    if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) <= dist) break;
    d.paso([mirando(d, 0, { mz: 1 }), mirando(d, 1, { mz: 1 })]);
  }
  for (let i = 0; i < 30; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
}
