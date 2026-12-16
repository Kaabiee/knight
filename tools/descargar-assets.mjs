// Descarga una sola vez los assets CC0, a la resolución que se usa (sección 18).
// Cada asset se anota en docs/licencias.md.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
const UA = { 'User-Agent': 'liza-de-acero-assets/0.1' };
const HDRIS = [
  { id: 'kloppenheim_06_puresky', res: '2k', destino: 'game/public/assets/hdri/kloppenheim_06_puresky_2k.hdr' },
  { id: 'studio_small_09', res: '1k', destino: 'game/public/assets/hdri/studio_small_09_1k.hdr' },
  { id: 'venice_sunset', res: '1k', destino: 'game/public/assets/hdri/venice_sunset_1k.hdr' },
];

for (const h of HDRIS) {
  const destino = join(RAIZ, h.destino);
  if (existsSync(destino)) { console.log(`  ya existe  ${h.destino}`); continue; }
  const info = await (await fetch(`https://api.polyhaven.com/files/${h.id}`, { headers: UA })).json();
  const url = info?.hdri?.[h.res]?.hdr?.url;
  if (!url) throw new Error(`Poly Haven no ofrece ${h.id} en ${h.res}`);
  const datos = Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, datos);
  console.log(`  descargado  ${h.destino} (${(datos.length / 1024 / 1024).toFixed(1)} MB)`);
}

// Modelo de MediaPipe Pose para la captura de movimiento del Taller (Apache-2.0). Solo desarrollo.
const MODELOS = [
  { url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task', destino: 'game/taller/modelos/pose_landmarker_full.task' },
];
for (const m of MODELOS) {
  const destino = join(RAIZ, m.destino);
  if (existsSync(destino)) { console.log(`  ya existe  ${m.destino}`); continue; }
  const datos = Buffer.from(await (await fetch(m.url, { headers: UA })).arrayBuffer());
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, datos);
  console.log(`  descargado  ${m.destino} (${(datos.length / 1024 / 1024).toFixed(1)} MB)`);
}
