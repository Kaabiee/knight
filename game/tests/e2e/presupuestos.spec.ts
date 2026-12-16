import { expect, test } from '@playwright/test';
import presupuestos from '../presupuestos.json' with { type: 'json' };
import { esperarListo } from './ayuda.ts';

/**
 * Presupuestos de la sección 18 del plan. Si un cambio se pasa de alguno, esta prueba falla
 * y el cambio no entra. Mide la versión compilada (vite build + vite preview).
 */
test('descarga, dibujo, memoria y tiempo por cuadro dentro del presupuesto', async ({ page }) => {
  await page.goto('/?stats');
  await esperarListo(page);
  const descargaMb = await page.evaluate(() =>
    performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'))
      .reduce((a, e) => a + ((e as PerformanceResourceTiming).encodedBodySize || (e as PerformanceResourceTiming).transferSize || 0), 0) / 1048576);
  const cargaMs = await page.evaluate(() => performance.now());

  await page.locator('[data-accion="espectador"]').click();
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const p = (window as unknown as { __liza: { panel: { grabarTiempos: boolean; tiemposCuadro: number[] } } }).__liza.panel;
    p.tiemposCuadro.length = 0;
    p.grabarTiempos = true;
  });
  await page.waitForTimeout(10_000);
  const r = await page.evaluate(() => {
    const l = (window as unknown as { __liza: { panel: { tiemposCuadro: number[] }; stats: { llamadas: number; triangulos: number; memoriaJsMb: number | null } } }).__liza;
    return { tiempos: [...l.panel.tiemposCuadro], ...l.stats };
  });
  const medio = r.tiempos.reduce((a, b) => a + b, 0) / r.tiempos.length;
  const orden = [...r.tiempos].sort((a, b) => a - b);
  const p99 = orden[Math.floor(orden.length * 0.99)] ?? 0;
  const informe = { descargaMb, cargaMs, llamadas: r.llamadas, triangulos: r.triangulos, memoriaJsMb: r.memoriaJsMb, cuadroMedioMs: medio, cuadroP99Ms: p99 };
  console.log(JSON.stringify(informe, null, 2));

  expect(descargaMb, 'descarga hasta el menú (MB)').toBeLessThan(presupuestos.descargaHastaMenuMb);
  expect(cargaMs, 'carga hasta el menú (ms)').toBeLessThan(presupuestos.cargaHastaMenuMs);
  expect(r.llamadas, 'llamadas de dibujo').toBeLessThan(presupuestos.llamadasDibujo);
  expect(r.triangulos, 'triángulos visibles').toBeLessThan(presupuestos.triangulosVisibles);
  if (r.memoriaJsMb !== null) expect(r.memoriaJsMb, 'memoria JS (MB)').toBeLessThan(presupuestos.memoriaPestanaMb);
  expect(medio, 'tiempo medio por cuadro (ms)').toBeLessThan(presupuestos.cuadroMedioMs);
  expect(p99, 'cuadro p99 (ms)').toBeLessThan(presupuestos.picoCuadroMs);
});
