import { describe, expect, it } from 'vitest';
import { limpiar, MP, type CuadroCrudo, type Punto } from '../../taller/animacion/captura.ts';

/** Persona sintética en el formato de MediaPipe (y hacia abajo), con ruido. */
function cuadros(n: number, ruido = 0.01): CuadroCrudo[] {
  const r = () => (Math.random() - 0.5) * ruido;
  return Array.from({ length: n }, (_, k) => {
    const P: Punto[] = Array.from({ length: 33 }, () => [0, 0, 0]);
    const s = Math.sin(k / 5);
    const set = (i: number, x: number, y: number, z = 0) => (P[i] = [x + r(), y + r(), z + r()]);
    set(MP.caderaI, 0.1, 0); set(MP.caderaD, -0.1, 0);
    set(MP.hombroI, 0.19, -0.5); set(MP.hombroD, -0.19, -0.5);
    set(MP.codoI, 0.25, -0.25); set(MP.codoD, -0.25, -0.25); set(MP.munecaI, 0.28, 0); set(MP.munecaD, -0.28, 0);
    set(MP.rodillaI, 0.1, 0.42, -0.1 * s); set(MP.rodillaD, -0.1, 0.42, 0.1 * s);
    set(MP.tobilloI, 0.1, 0.85); set(MP.tobilloD, -0.1, 0.85); set(MP.puntaI, 0.1, 0.9, -0.15); set(MP.puntaD, -0.1, 0.9, -0.15);
    set(MP.nariz, 0, -0.68, -0.1); set(MP.orejaI, 0.07, -0.66); set(MP.orejaD, -0.07, -0.66);
    return { t: k / 30, puntos: k % 17 === 5 ? null : P }; // algún cuadro sin detección
  });
}

describe('limpieza de capturas de movimiento', () => {
  it('recorta, descarta cuadros sin cuerpo y pone la cadera a su altura sobre el suelo', () => {
    const c = limpiar(cuadros(60), 30, { suavizado: 2, inicio: 0.25, fin: 0.75, bucle: false, pisarSuelo: true });
    expect(c.cuadros.length).toBeGreaterThan(20);
    expect(c.cuadros.length).toBeLessThan(35);
    const alto = c.cuadros[0]!.cadera[1];
    expect(alto).toBeGreaterThan(0.8);
    expect(alto).toBeLessThan(1.0);
  });
  it('el brazo colgando apunta hacia abajo y el muslo también', () => {
    const c = limpiar(cuadros(30, 0), 30, { suavizado: 0, inicio: 0, fin: 1, bucle: false, pisarSuelo: true });
    expect(c.cuadros[0]!.dirs.antebrazo_d![1]).toBeLessThan(-0.9);
    expect(c.cuadros[0]!.dirs.muslo_i![1]).toBeLessThan(-0.9);
    // La columna apunta hacia arriba.
    expect(c.cuadros[0]!.dirs.columna1![1]).toBeGreaterThan(0.9);
  });
  it('el suavizado reduce el temblor', () => {
    const temblor = (s: number) => {
      const c = limpiar(cuadros(60, 0.08), 30, { suavizado: s, inicio: 0, fin: 1, bucle: false, pisarSuelo: false });
      let suma = 0;
      for (let k = 1; k < c.cuadros.length; k++) suma += Math.abs(c.cuadros[k]!.dirs.brazo_d![0] - c.cuadros[k - 1]!.dirs.brazo_d![0]);
      return suma;
    };
    expect(temblor(4)).toBeLessThan(temblor(0) * 0.6);
  });
});
