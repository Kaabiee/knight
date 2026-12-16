import { expect, test, type Page } from '@playwright/test';
import { esperarListo, estado, vigilarConsola } from './ayuda.ts';

/**
 * F7: cada modo empieza y termina sin errores. El jugador lo lleva la IA (?autopiloto) y la
 * simulación corre diez veces más rápido (?velocidad=10).
 */
type Estado = { fase: string; pantalla: string; modo: string; luchadores: number; ganador: number; torneo: { ronda: number; eliminado: boolean; campeon: number }; tutorial: number };
const leer = (page: Page) => page.evaluate(() => (window as unknown as { __liza: { estado: () => Estado } }).__liza.estado());

async function abrir(page: Page, consulta: string, opciones: Record<string, unknown> = {}): Promise<string[]> {
  const errores = vigilarConsola(page);
  await page.addInitScript((o) => localStorage.setItem('liza.opciones', JSON.stringify(o)), { reglas: { asaltos: 1, tiempoAsaltoSeg: 40 }, ...opciones });
  await page.goto(`/?autopiloto&velocidad=10&sinpublico&${consulta}`);
  await esperarListo(page);
  return errores;
}

async function hastaElFin(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as { __liza: { estado: () => { pantalla: string } } }).__liza.estado().pantalla === 'fin', null, { timeout: 150_000 });
}

for (const [modo, opciones, luchadores] of [
  ['duelo', {}, 2],
  ['equipos', { tamEquipo: 2 }, 4],
  ['equipos', { tamEquipo: 3 }, 6],
  ['todos', { rivalesTodos: 3 }, 4],
] as const) {
  test(`${modo} (${luchadores} luchadores) empieza y termina sin errores`, async ({ page }) => {
    const errores = await abrir(page, `modo=${modo}`, opciones);
    await page.waitForFunction(() => ((window as unknown as { __liza: { estado: () => { tick: number } } }).__liza.estado()?.tick ?? 0) > 30);
    const e = await leer(page);
    expect(e.modo).toBe(modo);
    expect(e.luchadores).toBe(luchadores);
    await hastaElFin(page);
    expect((await leer(page)).ganador).toBeGreaterThanOrEqual(-1);
    await page.locator('[data-accion="menu"]').click();
    expect((await leer(page)).pantalla).toBe('menu');
    expect(errores).toEqual([]);
  });
}

test('entrenamiento: tutorial, poste, maniquí y práctica libre arrancan sin errores', async ({ page }) => {
  const errores = vigilarConsola(page);
  for (const submodo of ['tutorial', 'poste', 'maniqui', 'libre']) {
    await page.goto('/?autopiloto&velocidad=2&sinpublico');
    await page.evaluate((s) => localStorage.setItem('liza.opciones', JSON.stringify({ entrenamiento: { submodo: s, armadura: 'maniqui_placas', direccion: 'derecha' } })), submodo);
    await page.goto(`/?autopiloto&velocidad=2&sinpublico&modo=entrenamiento`);
    await esperarListo(page);
    await page.waitForFunction(() => ((window as unknown as { __liza: { estado: () => { tick: number } } }).__liza.estado()?.tick ?? 0) > 120, null, { timeout: 30_000 });
    const e = await leer(page);
    expect(e.modo).toBe('entrenamiento');
    expect(e.pantalla).toBe('juego');
    expect(e.tutorial >= 0).toBe(submodo === 'tutorial');
  }
  expect(errores).toEqual([]);
});

test('torneo: del sorteo a la ceremonia (o la eliminación) sin errores', async ({ page }) => {
  test.setTimeout(600_000);
  const errores = await abrir(page, 'modo=torneo');
  expect((await leer(page)).pantalla).toBe('torneo');
  for (let i = 0; i < 4; i++) {
    const e = await leer(page);
    if (e.torneo.campeon >= 0 || e.pantalla === 'ceremonia') break;
    await page.locator('[data-accion="siguiente"]').click();
    const tras = await leer(page);
    if (tras.torneo.campeon >= 0) break;
    await page.waitForFunction(() => {
      const p = (window as unknown as { __liza: { estado: () => { pantalla: string } } }).__liza.estado().pantalla;
      return p === 'torneo' || p === 'ceremonia';
    }, null, { timeout: 200_000 });
  }
  const fin = await leer(page);
  expect(fin.torneo.campeon).toBeGreaterThanOrEqual(0);
  expect(errores).toEqual([]);
});
