import { expect, test } from '@playwright/test';
import { esperarListo, estado, vigilarConsola } from './ayuda.ts';

test('la escena de prueba carga con WebGPU y sin errores', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/?escena=prueba&stats');
  await esperarListo(page);
  await page.waitForTimeout(1500);
  const stats = await page.evaluate(() => (window as unknown as { __liza: { stats: { backend: string; llamadas: number } } }).__liza.stats);
  expect(stats.backend).toBe('WebGPU');
  expect(stats.llamadas).toBeGreaterThan(0);
  expect(errores).toEqual([]);
});

test('el plan B con WebGL2 también arranca', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/?escena=prueba&stats&webgl=1');
  await esperarListo(page);
  await page.waitForTimeout(1000);
  const backend = await page.evaluate(() => (window as unknown as { __liza: { stats: { backend: string } } }).__liza.stats.backend);
  expect(backend).toBe('WebGL2');
  expect(errores).toEqual([]);
});

test('el menú responde y arranca un duelo', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/');
  await esperarListo(page);
  await page.locator('[data-accion="duelo"]').click();
  await page.waitForFunction(() => ((window as unknown as { __liza: { estado: () => { tick: number } } }).__liza.estado()?.tick ?? 0) > 10, null, { timeout: 15_000 });
  const e = await estado(page);
  expect(e?.modo).toBe('duelo');
  expect(e?.pantalla).toBe('juego');
  expect(e?.tick).toBeGreaterThan(10);
  expect(errores).toEqual([]);
});

test('un duelo completo de IA contra IA, sin errores en la consola', async ({ page }) => {
  const errores = vigilarConsola(page);
  // velocidad=10: la simulación corre 10 veces más rápido para acabar en segundos.
  await page.goto('/?velocidad=10');
  await esperarListo(page);
  await page.locator('[data-accion="espectador"]').click();
  await page.waitForFunction(() => (window as unknown as { __liza: { estado: () => { fase: string } } }).__liza.estado().fase === 'fin', null, { timeout: 90_000 });
  const e = await estado(page);
  expect(e?.ganador).toBeGreaterThanOrEqual(0);
  await page.waitForFunction(() => (window as unknown as { __liza: { estado: () => { pantalla: string } } }).__liza.estado().pantalla === 'fin', null, { timeout: 10_000 });
  // La repetición se puede ver y avanza.
  await page.locator('[data-accion="repeticion"]').click();
  await page.waitForTimeout(1000);
  expect((await estado(page))?.modo).toBe('repeticion');
  expect(errores).toEqual([]);
});

test('el rincón de la arena (F2) carga el bacinete del Taller sin errores', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/?escena=rincon&stats&sinpanel');
  await esperarListo(page);
  await page.waitForTimeout(4000);
  const stats = await page.evaluate(() => (window as unknown as { __liza: { stats: { llamadas: number; triangulos: number } } }).__liza.stats);
  expect(stats.llamadas).toBeGreaterThan(10);
  expect(stats.triangulos).toBeGreaterThan(100_000);
  expect(errores).toEqual([]);
});

test('la Gran Liza (F4) carga con público, ambientes y seis caballeros', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/?escena=arena&stats&sinpanel&vista=general');
  await esperarListo(page);
  await page.waitForTimeout(3000);
  for (const a of ['noche', 'lluvia', 'amanecer']) {
    await page.evaluate((n) => (window as unknown as { __liza: { ponerAmbiente: (n: string) => Promise<void> } }).__liza.ponerAmbiente(n), a);
    await page.waitForTimeout(800);
  }
  const stats = await page.evaluate(() => (window as unknown as { __liza: { stats: { llamadas: number; triangulos: number } } }).__liza.stats);
  expect(stats.llamadas).toBeLessThan(800);
  expect(stats.triangulos).toBeLessThan(3_000_000);
  expect(errores).toEqual([]);
});

test('la Armería (F5): cambiar piezas, guardar y usar el caballero en el duelo', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/');
  await esperarListo(page);
  await page.locator('[data-accion="armeria"]').click();
  await page.locator('[data-ranura="yelmo"]').waitFor();
  // Elegir la visera de perro obliga a llevar bacinete (regla de compatibilidad).
  await page.locator('[data-ranura="yelmo"]').selectOption('nasal');
  await page.locator('[data-ranura="visera"]').selectOption('visera_perro');
  await expect(page.locator('[data-ranura="yelmo"]')).toHaveValue('bacinete');
  await page.locator('[data-ranura="torsoPlacas"]').selectOption('peto');
  await page.waitForTimeout(500);
  // El caballero se rehace en menos de 100 ms.
  const ms = Number(await page.locator('[data-ms]').getAttribute('data-ms'));
  expect(ms).toBeLessThan(100);
  await page.locator('[data-accion="usar"]').click();
  await page.waitForFunction(() => (window as unknown as { __liza: { estado: () => { pantalla: string } } }).__liza.estado().pantalla === 'menu');
  await page.locator('[data-accion="duelo"]').click();
  await page.waitForFunction(() => ((window as unknown as { __liza: { estado: () => { tick: number } } }).__liza.estado()?.tick ?? 0) > 10, null, { timeout: 15_000 });
  const peto = await page.evaluate(() => {
    const p = (window as unknown as { __liza: { partida: { duelo: { luchadores: { armadura: { zonas: { torso: string[] } } }[] } } } }).__liza.partida;
    return p.duelo.luchadores[0]!.armadura.zonas.torso[0];
  });
  expect(peto).toBe('placas');
  expect(errores).toEqual([]);
});

test('el Taller genera, hornea y exporta el bacinete', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/taller/');
  await esperarListo(page);
  const r = await page.evaluate(async () => {
    const l = (window as unknown as { __liza: { construir: (h: boolean) => void; acciones: { exportar: () => Promise<{ bytes: number }> } } }).__liza;
    l.construir(true);
    return l.acciones.exportar();
  });
  expect(r.bytes).toBeGreaterThan(100_000);
  expect(errores).toEqual([]);
});

test('la captura de movimiento carga MediaPipe Pose', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/taller/captura.html');
  await esperarListo(page);
  const ok = await page.evaluate(async () => !!(await (window as unknown as { __liza: { prepararDetector: () => Promise<unknown> } }).__liza.prepararDetector()));
  expect(ok).toBe(true);
  expect(errores.filter((e) => !e.includes('404'))).toEqual([]);
});
