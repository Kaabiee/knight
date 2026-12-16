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
  await page.waitForTimeout(800);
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
