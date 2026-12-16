import { expect, test } from '@playwright/test';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { esperarListo } from './ayuda.ts';

const INFORME = resolve(import.meta.dirname, '../../../docs/rendimiento.md');
const SEGUNDOS = Number(process.env.SEGUNDOS ?? 60);
/** Calentamiento antes de medir (el plan pide 20 min en la Air sin ventilador: CALENTAR=1200). */
const CALENTAR = Number(process.env.CALENTAR ?? 3);

type Panel = { grabarTiempos: boolean; tiemposCuadro: number[] };
type Stats = { gpuMs: number | null; llamadas: number; triangulos: number; memoriaJsMb: number | null; backend: string };

async function medir(page: import('@playwright/test').Page, url: string, nombre: string) {
  await page.goto(url);
  await esperarListo(page);
  await page.waitForTimeout(CALENTAR * 1000); // calentamiento: shaders compilados, cachés llenas y, si se pide, la Mac caliente
  await page.evaluate(() => {
    const p = (window as unknown as { __liza: { panel: Panel } }).__liza.panel;
    p.tiemposCuadro.length = 0;
    p.grabarTiempos = true;
  });
  await page.waitForTimeout(SEGUNDOS * 1000);
  const { tiempos, stats } = await page.evaluate(() => {
    const l = (window as unknown as { __liza: { panel: Panel; stats: Stats } }).__liza;
    return { tiempos: [...l.panel.tiemposCuadro], stats: { ...l.stats } };
  });
  const orden = [...tiempos].sort((a, b) => b - a);
  const medio = tiempos.reduce((a, b) => a + b, 0) / tiempos.length;
  const peor1 = orden.slice(0, Math.max(1, Math.floor(orden.length / 100)));
  const fila = {
    nombre,
    fpsMedio: 1000 / medio,
    fpsPeor1: 1000 / (peor1.reduce((a, b) => a + b, 0) / peor1.length),
    picoMs: orden[0] ?? 0,
    gpuMs: stats.gpuMs,
    llamadas: stats.llamadas,
    triangulos: stats.triangulos,
    memoria: stats.memoriaJsMb,
    backend: stats.backend,
    cuadros: tiempos.length,
  };
  if (!existsSync(INFORME)) {
    writeFileSync(INFORME, `# Rendimiento\n\nMedición automática con Playwright y Brave (\`npm run rendimiento\`): ${SEGUNDOS} s por escena tras un calentamiento. FPS limitados por la pantalla (60 Hz) en modo ventana.\n\n> Ojo: el plan pide medir después de 20 minutos de juego por el calor de la MacBook Air. Estas mediciones automáticas son "en frío": sirven para comparar fase a fase.\n\n| Fecha | Fase | Escena | Motor | FPS medio | FPS peor 1 % | Pico (ms) | GPU (ms) | Llamadas | Triángulos | Memoria JS |\n|---|---|---|---|---|---|---|---|---|---|---|\n`);
  }
  const f = (n: number | null, d = 1) => (n === null ? '—' : n.toFixed(d));
  appendFileSync(INFORME, `| ${new Date().toLocaleString('sv-SE').slice(0, 16)} | ${process.env.FASE ?? 'F1'} | ${fila.nombre}${CALENTAR >= 600 ? ` (tras ${Math.round(CALENTAR / 60)} min)` : ''} | ${fila.backend} | ${f(fila.fpsMedio)} | ${f(fila.fpsPeor1)} | ${f(fila.picoMs)} | ${f(fila.gpuMs, 2)} | ${fila.llamadas} | ${fila.triangulos.toLocaleString('es')} | ${f(fila.memoria, 0)} MB |\n`);
  console.log(JSON.stringify(fila));
  return fila;
}

test.use({ headless: false });

test('escena de prueba F0: 60 s', async ({ page }) => {
  const r = await medir(page, '/?escena=prueba&stats&girar', 'Esfera de acero (F0)');
  expect(r.fpsMedio).toBeGreaterThan(55);
});

test('duelo IA contra IA: 60 s', async ({ page }) => {
  const r = await medir(page, '/?stats&modo=espectador', 'Duelo con caballeros (F3)');
  expect(r.fpsMedio).toBeGreaterThan(55);
});

test('la Gran Liza F4 con seis caballeros: 60 s', async ({ page }) => {
  const r = await medir(page, '/?escena=arena&stats&sinpanel&vista=caballeros', 'Gran Liza con 6 caballeros y público (F4–F5)');
  expect(r.fpsMedio).toBeGreaterThan(50);
});

test('rincón de la arena F2: 60 s', async ({ page }) => {
  const r = await medir(page, '/?escena=rincon&stats&girar&sinpanel', 'Rincón con bacinete (F2)');
  expect(r.fpsMedio).toBeGreaterThan(50);
});
