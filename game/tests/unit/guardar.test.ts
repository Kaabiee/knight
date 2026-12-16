import { describe, expect, it } from 'vitest';
import { resolverRutaSegura } from '../../../tools/vite-plugin-guardar.ts';

describe('plugin "guardar" del Taller', () => {
  const raiz = '/proyecto';
  it('permite escribir en las carpetas del Taller y de assets', () => {
    expect(resolverRutaSegura(raiz, 'game/public/assets/armas/espada.glb')).toBe('/proyecto/game/public/assets/armas/espada.glb');
    expect(resolverRutaSegura(raiz, 'docs/rendimiento.md')).toBe('/proyecto/docs/rendimiento.md');
  });
  it('no deja salir del proyecto', () => {
    expect(() => resolverRutaSegura(raiz, '../fuera.txt')).toThrow();
    expect(() => resolverRutaSegura(raiz, 'game/public/assets/../../../../etc/passwd')).toThrow();
    expect(() => resolverRutaSegura(raiz, '/etc/passwd')).toThrow();
  });
  it('no deja tocar el código, git ni node_modules', () => {
    expect(() => resolverRutaSegura(raiz, 'game/src/main.ts')).toThrow();
    expect(() => resolverRutaSegura(raiz, '.git/config')).toThrow();
    expect(() => resolverRutaSegura(raiz, 'game/public/assets/node_modules/x.js')).toThrow();
  });
});
