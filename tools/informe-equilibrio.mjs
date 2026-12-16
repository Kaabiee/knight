// Junta los fragmentos del simulador de equilibrio (F6) y escribe docs/equilibrio.md.
// Lo lanza `npm run equilibrio` después de jugar los duelos.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..');
const carpeta = join(tmpdir(), 'liza-equilibrio');
const armas = JSON.parse(readFileSync(join(raiz, 'game/src/data/armas.json'), 'utf8'));
const NOMBRE_ARMADURA = { sin_armadura: 'Sin armadura', maniqui_gambeson: 'Acolchado', maniqui_malla: 'Malla', maniqui_placas: 'Placas' };
const LIMITE = 0.65;

let equipamientos = null, semillas = 0;
const resultados = [];
for (let k = 0; k < 8; k++) {
  const f = join(carpeta, `fragmento-${k}.json`);
  if (!existsSync(f)) { console.error(`Falta ${f}: ejecuta antes los fragmentos (npm run equilibrio).`); process.exit(1); }
  const d = JSON.parse(readFileSync(f, 'utf8'));
  equipamientos = d.equipamientos;
  semillas = d.semillas;
  resultados.push(...d.resultados);
}

const nombre = (e) => `${armas[e.arma].nombre}${e.escudo ? ' y escudo' : ''}`;
const pct = (x) => `${Math.round(x * 100)} %`;
// Victorias contando el empate como medio.
function tasa(filtro) {
  const acc = new Map();
  for (const [a, b, g, ticks] of resultados) {
    if (!filtro(a, b)) continue;
    for (const [yo, otro, lado] of [[a, b, 0], [b, a, 1]]) {
      const s = acc.get(yo) ?? { v: 0, n: 0, ticks: 0 };
      s.n++;
      s.ticks += ticks;
      if (g === lado) s.v += 1;
      else if (g < 0) s.v += 0.5;
      acc.set(yo, s);
      void otro;
    }
  }
  return acc;
}

const total = resultados.length;
const empates = resultados.filter((r) => r[2] < 0).length;
const armaduras = Object.keys(NOMBRE_ARMADURA);
const listaArmas = [...new Set(equipamientos.map((e) => e.arma))];

// 1. Cada arma contra las demás, con la misma armadura los dos (lo que se elige de verdad: ves la armadura del rival).
const mismaArmadura = tasa((a, b) => equipamientos[a].armadura === equipamientos[b].armadura);
let maxMisma = { t: 0, e: null };
const filas = listaArmas.map((arma) => {
  const celdas = armaduras.map((arm) => {
    const i = equipamientos.findIndex((e) => e.arma === arma && e.armadura === arm);
    const s = mismaArmadura.get(i);
    const t = s ? s.v / s.n : 0;
    if (t > maxMisma.t) maxMisma = { t, e: equipamientos[i] };
    return t;
  });
  return { arma, celdas };
});

// 2. Cada combinación de arma y armadura contra todas (aquí pesa también la armadura).
const general = tasa(() => true);
const generalOrden = [...general.entries()].map(([i, s]) => ({ e: equipamientos[i], t: s.v / s.n })).sort((x, y) => y.t - x.t);

// 3. Duración media por armadura.
const duracion = armaduras.map((arm) => {
  const rs = resultados.filter(([a, b]) => equipamientos[a].armadura === arm && equipamientos[b].armadura === arm);
  return rs.length ? rs.reduce((s, r) => s + r[3], 0) / rs.length / 60 : 0;
});

const cumple = maxMisma.t <= LIMITE;
const mejores = (col) => [...filas].sort((x, y) => y.celdas[col] - x.celdas[col]).slice(0, 3).map((f) => `${armas[f.arma].nombre} (${pct(f.celdas[col])})`).join(', ');

const md = `# Informe del simulador de equilibrio

Generado por \`npm run equilibrio\` (F6). Juega duelos de IA contra IA, de nivel Campeón y a un asalto, entre cada par de combinaciones de arma y armadura: ${equipamientos.length} combinaciones, ${semillas} semillas por par y cambio de lado en cada semilla.

- **Duelos jugados:** ${total} (${empates} empates por tiempo, el ${pct(empates / total)}).
- **Criterio de F6:** ninguna arma gana más del ${pct(LIMITE)} de sus duelos contra rivales con la misma armadura.
- **Resultado:** ${cumple ? '✅ cumple' : '❌ no cumple'}. El máximo es ${pct(maxMisma.t)} (${maxMisma.e ? `${nombre(maxMisma.e)} con ${NOMBRE_ARMADURA[maxMisma.e.armadura].toLowerCase()}` : '—'}).

## Victorias de cada arma con la misma armadura los dos

Cada celda es el porcentaje de duelos que gana esa arma contra las otras siete, con los dos luchadores vestidos igual. El empate cuenta como medio.

| Arma | ${armaduras.map((a) => NOMBRE_ARMADURA[a]).join(' | ')} |
|---|${armaduras.map(() => '---:').join('|')}|
${filas.map((f) => `| ${nombre(equipamientos.find((e) => e.arma === f.arma))} | ${f.celdas.map((t) => (t > LIMITE ? `**${pct(t)}**` : pct(t))).join(' | ')} |`).join('\n')}
| *Duración media* | ${duracion.map((s) => `${s.toFixed(0)} s`).join(' | ')} |

**Las mejores armas en cada caso:**
${armaduras.map((a, k) => `- ${NOMBRE_ARMADURA[a]}: ${mejores(k)}.`).join('\n')}

## Cada combinación contra todas

Aquí también cuenta la armadura: un caballero en placas contra uno sin armadura gana casi siempre, y así debe ser. Por eso el criterio de F6 se mide con la misma armadura los dos (antes del combate ves la armadura del rival y eliges el arma).

| # | Arma | Armadura | Victorias |
|---:|---|---|---:|
${generalOrden.map((x, k) => `| ${k + 1} | ${nombre(x.e)} | ${NOMBRE_ARMADURA[x.e.armadura]} | ${pct(x.t)} |`).join('\n')}
`;

writeFileSync(join(raiz, 'docs/equilibrio.md'), md);
console.log(`\nInforme de equilibrio: ${total} duelos · máximo con la misma armadura ${pct(maxMisma.t)} · ${cumple ? 'cumple' : 'NO cumple'} el criterio del ${pct(LIMITE)}.`);
for (const [k, a] of armaduras.entries()) console.log(`  ${NOMBRE_ARMADURA[a].padEnd(13)} ${mejores(k)}`);
console.log('Escrito en docs/equilibrio.md');
