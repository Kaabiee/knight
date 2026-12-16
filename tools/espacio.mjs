// Informe de espacio en disco (sección 18 del plan): avisa si el proyecto pasa de 10 GB
// o si a la Mac le quedan menos de 80 GB libres.
import { execFileSync } from 'node:child_process';
import { readdirSync, lstatSync, statfsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
const LIMITE_PROYECTO = 10 * 1024 ** 3;
const MINIMO_LIBRE = 80 * 1024 ** 3;

function tamano(ruta) {
  let total = 0;
  let st;
  try { st = lstatSync(ruta); } catch { return 0; }
  if (st.isSymbolicLink()) return 0;
  if (!st.isDirectory()) return st.size;
  for (const e of readdirSync(ruta)) total += tamano(join(ruta, e));
  return total;
}
const fmt = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${(b / 1024 ** 2).toFixed(1)} MB`);

const partes = [
  ['game/node_modules', 'dependencias (regenerable)'],
  ['game/dist', 'compilado (regenerable)'],
  ['game/.cache', 'cachés del Taller (regenerable)'],
  ['game/public/assets', 'assets del juego'],
  ['art', 'referencias y arte'],
  ['.git', 'historial de Git'],
];
const total = tamano(RAIZ);
console.log(`\nLiza de Acero · espacio en disco\n`);
for (const [ruta, desc] of partes) console.log(`  ${fmt(tamano(join(RAIZ, ruta))).padStart(10)}  ${ruta}  · ${desc}`);
console.log(`  ${'—'.repeat(10)}\n  ${fmt(total).padStart(10)}  proyecto completo (límite 10 GB)`);

const fs = statfsSync('/');
const libre = fs.bavail * fs.bsize;
console.log(`  ${fmt(libre).padStart(10)}  libres en la Mac (mínimo 80 GB)\n`);

let avisos = 0;
if (total > LIMITE_PROYECTO) { console.log('⚠️  El proyecto pasa de 10 GB: ejecuta `npm run limpiar`.'); avisos++; }
if (libre < MINIMO_LIBRE) { console.log('⚠️  Quedan menos de 80 GB libres en la Mac.'); avisos++; }
try {
  const grandes = execFileSync('git', ['-C', RAIZ, 'ls-files', '-z'], { encoding: 'utf8' })
    .split('\0').filter(Boolean)
    .map((f) => [f, tamano(join(RAIZ, f))]).filter(([, b]) => b > 50 * 1024 ** 2);
  for (const [f, b] of grandes) { console.log(`⚠️  Archivo grande en Git (${fmt(b)}): ${f}. GitHub rechaza más de 100 MB.`); avisos++; }
} catch {}
if (!avisos) console.log('✓ Todo dentro de los límites.');
process.exitCode = avisos ? 1 : 0;
