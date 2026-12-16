import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciarFisica } from '../../src/modes/duelo.ts';
import { dueloSimulado, equipamientos } from '../../src/sim/equilibrio.ts';

export const FRAGMENTOS = 8;
export const SEMILLAS = Number(process.env.SEMILLAS ?? 8);
export const CARPETA = join(tmpdir(), 'liza-equilibrio');

/**
 * Simulador de equilibrio (F6): cada fragmento juega su parte de todos los pares de equipamiento
 * (8 armas × 4 armaduras) con varias semillas, cambiando de lado en cada semilla. Los fragmentos
 * corren en paralelo (un proceso cada uno) y `tools/informe-equilibrio.mjs` junta los resultados.
 */
export async function jugarFragmento(k: number): Promise<void> {
  await iniciarFisica();
  const eq = equipamientos();
  const res: [number, number, number, number][] = [];
  let n = 0;
  for (let i = 0; i < eq.length; i++) {
    for (let j = i + 1; j < eq.length; j++) {
      for (let s = 0; s < SEMILLAS; s++, n++) {
        if (n % FRAGMENTOS !== k) continue;
        const cambia = s % 2 === 1;
        const [a, b] = cambia ? [j, i] : [i, j];
        const r = dueloSimulado(eq[a]!, eq[b]!, 1000 + s * 7919 + i * 31 + j);
        res.push([a, b, r.ganador, r.ticks]);
      }
    }
  }
  mkdirSync(CARPETA, { recursive: true });
  writeFileSync(join(CARPETA, `fragmento-${k}.json`), JSON.stringify({ equipamientos: eq, semillas: SEMILLAS, resultados: res }));
}
