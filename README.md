# LIZA DE ACERO

Juego de combate medieval en 3D para el navegador: un coliseo, caballeros personalizables pieza por pieza y combate en primera y tercera persona, con gráficos lo más realistas que permita la web (Three.js + WebGPU).

**Estado:** F0 a F3 hechos por la parte de Claude. Dos caballeros animados (gambesón, malla o placas) pelean con espadas largas en la liza, contra la IA o entre ellos, con repeticiones exactas. El Taller fabrica armaduras con código; la primera es un bacinete con visera de cara de perro.

El plan completo (visión, diseño, tecnología y hoja de ruta) está en [`plan.md`](plan.md).

## Arrancar

```sh
cd game
npm install
npm run dev        # http://localhost:5173
```

- `localhost:5173`: el duelo (menú, duelo contra la IA, IA contra IA y repeticiones).
- `localhost:5173/?escena=prueba&stats`: escena de prueba (esferas de acero y muestrario de materiales).
- `localhost:5173/?escena=rincon`: prueba de realismo de F2 (el bacinete en un rincón de la arena al atardecer, con modo foto).
- `localhost:5173/taller/`: el Taller (fabricar, retocar, hornear y exportar el bacinete).
- `localhost:5173/taller/captura.html`: captura de movimiento por video (ver `docs/guion-captura.md`).
- `localhost:5173/taller/shields.html`: comprueba si los Shields de Brave alteran las capturas.

Añade `?calidad=media`, `alta` o `ultra` para cambiar la calidad gráfica.

Navegador recomendado: Brave, Chrome o Edge con WebGPU, o Safari 26+. Si no hay WebGPU, arranca con WebGL2 (`?webgl=1` lo fuerza).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Pruebas de lógica (Vitest) y de navegador (Playwright con Brave) |
| `npm run build` | Comprueba tipos y compila la demo en `game/dist` |
| `npm run rendimiento` | 60 s por escena; añade una fila a `docs/rendimiento.md` |
| `npm run presupuestos` | Compila y comprueba los límites de la sección 18 del plan |
| `npm run espacio` | Informe de espacio en disco |
| `npm run limpiar` | Borra lo regenerable (cachés, compilados) |
| `npm run assets` | Descarga los assets CC0 (HDRI) y el modelo de MediaPipe |

## Dónde está cada cosa

- `game/src/modes/duelo.ts`: la simulación del duelo (60 pasos fijos por segundo, determinista).
- `game/src/data/*.json`: armas, reglas, armaduras, asistencia, IA y controles. El combate se equilibra aquí, sin tocar código.
- `game/src/ai/duelo-ia.ts`: IA por utilidad con percepción retrasada.
- `game/src/characters/` y `game/src/animation/`: cuerpo procedural, armaduras, animación por IK y ragdoll.
- `game/src/render/`, `camera/`, `audio/`, `ui/`: pipeline de render y materiales TSL, cámaras y modo foto, sonido e interfaz (Svelte).
- `game/taller/`: el Taller (recetas de armaduras, geometría, horneado, exportación y captura).
- `tools/`: plugin `guardar` de Vite y scripts de espacio, limpieza y descarga.
- `docs/`: `rendimiento.md` (historial de FPS) y `licencias.md`.
