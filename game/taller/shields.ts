import { guardarArchivo } from './guardar.ts';

/**
 * Con los Shields activos (protección contra huellas digitales), Brave altera un poco los píxeles
 * que una página lee de un canvas. Pintamos un color liso y miramos si vuelve intacto.
 */
function canvasAlterado(): { alterados: number; total: number } {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128, 64, 32)';
  g.fillRect(0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data;
  let alterados = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] !== 128 || d[i + 1] !== 64 || d[i + 2] !== 32 || d[i + 3] !== 255) alterados++;
  return { alterados, total: d.length / 4 };
}

async function audioAlterado(): Promise<boolean> {
  const ctx = new OfflineAudioContext(1, 4096, 44100);
  const b = ctx.createBuffer(1, 4096, 44100);
  b.getChannelData(0).fill(0.5);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(ctx.destination);
  s.start();
  const r = (await ctx.startRendering()).getChannelData(0);
  return r.some((v) => Math.abs(v - 0.5) > 1e-6);
}

const canvas = canvasAlterado();
const audio = await audioAlterado();
const esBrave = !!(navigator as unknown as { brave?: unknown }).brave;
const activos = canvas.alterados > 0 || audio;
const res = document.querySelector('#resultado')!;
res.innerHTML = activos
  ? '<b class="mal">Los Shields siguen activos en localhost.</b> Haz clic en el león de la barra de direcciones y apágalos.'
  : '<b class="ok">Los Shields están desactivados en localhost.</b> Las capturas, fotos y videos saldrán limpios.';
document.querySelector('#detalle')!.textContent = `Brave: ${esBrave ? 'sí' : 'no'} · píxeles alterados: ${canvas.alterados} de ${canvas.total} · audio alterado: ${audio ? 'sí' : 'no'}`;
await guardarArchivo('game/.cache/shields.json', JSON.stringify({ fecha: new Date().toISOString(), esBrave, canvas, audio, activos, agente: navigator.userAgent }, null, 2)).catch(() => {});
