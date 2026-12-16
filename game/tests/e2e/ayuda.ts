import type { Page } from '@playwright/test';

/** Recoge errores de consola y de página (las advertencias no cuentan). */
export function vigilarConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

export async function esperarListo(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as { __liza?: { listo?: boolean } }).__liza?.listo === true, null, { timeout: 45_000 });
}

export type EstadoPrueba = { fase: string; tick: number; ganador: number; pantalla: string; vidas: number[]; modo: string } | null;
export function estado(page: Page): Promise<EstadoPrueba> {
  return page.evaluate(() => (window as unknown as { __liza: { estado: () => EstadoPrueba } }).__liza.estado());
}
