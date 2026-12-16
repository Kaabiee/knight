# Licencias de assets externos

Cada asset que no hacemos nosotros se anota aquí (regla de la sección 20 del plan).

| Asset | Fuente | Autor | Licencia | Dónde se usa | Cómo se obtiene |
|---|---|---|---|---|---|
| HDRI `kloppenheim_06_puresky` (2K, .hdr) | [Poly Haven](https://polyhaven.com/a/kloppenheim_06_puresky) | Greg Zaal y Jarod Guest | CC0 | Escena de prueba (F0) y cielo de mediodía de la arena (F4) | `npm run assets` (pesa 4 MB y se sube para que el juego arranque tras clonar) |
| HDRI `studio_small_09` (1K, .hdr) | [Poly Haven](https://polyhaven.com/a/studio_small_09) | Sergej Majboroda | CC0 | Sala de inspección y captura del Taller; reflejos de la Armería (F5) | `npm run assets` |
| HDRI `venice_sunset` (1K, .hdr) | [Poly Haven](https://polyhaven.com/a/venice_sunset) | Greg Zaal | CC0 | Rincón de la arena (F2), sala de inspección y cielo del atardecer de la arena (F4) | `npm run assets` |
| Modelo `pose_landmarker_full.task` | [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) | Google | Apache-2.0 | Captura de movimiento del Taller (solo desarrollo, no se sube) | `npm run assets` |

Todo el arte propio (bacinete, cuerpo de los caballeros, muro, materiales) sale de código del proyecto: no hay modelos ni texturas de terceros.

## Bibliotecas

| Biblioteca | Versión | Licencia |
|---|---|---|
| three.js | 0.187.0 | MIT |
| Rapier (`@dimforge/rapier3d-deterministic-compat`) | 0.21.0 | Apache-2.0 |
| Svelte | 5.61.1 | MIT |
| lil-gui (controles del Taller y del modo foto) | 0.21.0 | MIT |
| three-mesh-bvh (horneado en el Taller, solo desarrollo) | 0.10.1 | MIT |
| glTF-Transform y meshoptimizer (exportación del Taller, solo desarrollo) | 4.5.1 / 1.3.0 | MIT |
| MediaPipe Tasks Vision (captura del Taller, solo desarrollo) | 1.4.0 | Apache-2.0 |
| Vite, Vitest, TypeScript, Playwright (solo desarrollo) | ver `game/package.json` | MIT / Apache-2.0 |

## Sonido

Los sonidos de F1 se sintetizan en el navegador con Web Audio (`game/src/audio/sonidos.ts`): no hay archivos de audio de terceros.
