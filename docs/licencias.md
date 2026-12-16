# Licencias de assets externos

Cada asset que no hacemos nosotros se anota aquí (regla de la sección 20 del plan).

| Asset | Fuente | Autor | Licencia | Dónde se usa | Cómo se obtiene |
|---|---|---|---|---|---|
| HDRI `kloppenheim_06_puresky` (2K, .hdr) | [Poly Haven](https://polyhaven.com/a/kloppenheim_06_puresky) | Greg Zaal y Jarod Guest | CC0 | Escena de prueba (F0) y cielo provisional del duelo (F1) | `npm run assets` (no hace falta subirlo, pero pesa 4 MB y se sube para que el juego arranque tras clonar) |

## Bibliotecas

| Biblioteca | Versión | Licencia |
|---|---|---|
| three.js | 0.187.0 | MIT |
| Rapier (`@dimforge/rapier3d-deterministic-compat`) | 0.21.0 | Apache-2.0 |
| Svelte | 5.61.1 | MIT |
| Vite, Vitest, TypeScript, Playwright (solo desarrollo) | ver `game/package.json` | MIT / Apache-2.0 |

## Sonido

Los sonidos de F1 se sintetizan en el navegador con Web Audio (`game/src/audio/sonidos.ts`): no hay archivos de audio de terceros.
