// Borra todo lo regenerable: compilados, cachés del Taller e intermedios de horneados (sección 18).
// No toca node_modules salvo con --todo.
import { rmSync, existsSync, readdirSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
const todo = process.argv.includes('--todo');
const fijos = ['game/dist', 'game/.cache', 'game/node_modules/.vite', 'game/test-results', 'game/playwright-report', 'game/coverage'];
if (todo) fijos.push('game/node_modules');

function buscar(dir, nombres, hallados = []) {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === '.git') continue;
    const r = join(dir, e);
    if (!lstatSync(r).isDirectory()) continue;
    if (nombres.includes(e)) hallados.push(r); else buscar(r, nombres, hallados);
  }
  return hallados;
}

const borrar = [...fijos.map((f) => join(RAIZ, f)), ...buscar(RAIZ, ['cache', 'intermedios'])];
let n = 0;
for (const r of borrar) if (existsSync(r)) { rmSync(r, { recursive: true, force: true }); console.log(`  borrado  ${r.slice(RAIZ.length + 1)}`); n++; }
console.log(n ? `\n✓ ${n} carpetas regenerables borradas.` : '✓ No había nada que limpiar.');
if (!todo) console.log('  (node_modules se conserva; usa `npm run limpiar -- --todo` para borrarlo también)');
