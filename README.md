# LIZA DE ACERO

Juego de combate medieval en 3D para el navegador: un coliseo, caballeros personalizables pieza por pieza y combate en primera y tercera persona, con gráficos lo más realistas que permita la web (Three.js + WebGPU).

**Estado:** F0 (preparación) y F1 (prototipo de combate en gris) hechos. Dos maniquíes pelean con espadas largas en una liza, contra la IA o entre ellos, con repeticiones exactas.

El plan completo (visión, diseño, tecnología y hoja de ruta) está en [`plan.md`](plan.md).

## Arrancar

```sh
cd game
npm install
npm run dev        # http://localhost:5173
```

- `localhost:5173`: el duelo (menú, duelo contra la IA, IA contra IA y repeticiones).
- `localhost:5173/?escena=prueba&stats`: escena de prueba de F0 (esfera de acero con HDRI y panel de rendimiento).
- `localhost:5173/taller/`: el Taller (de momento, solo la prueba de guardado).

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
| `npm run assets` | Descarga los assets CC0 (HDRI) |

## Dónde está cada cosa

- `game/src/modes/duelo.ts`: la simulación del duelo (60 pasos fijos por segundo, determinista).
- `game/src/data/*.json`: armas, reglas, armaduras, asistencia, IA y controles. El combate se equilibra aquí, sin tocar código.
- `game/src/ai/duelo-ia.ts`: IA por utilidad con percepción retrasada.
- `game/src/render/`, `camera/`, `audio/`, `ui/`: dibujo, cámaras, sonido e interfaz (Svelte).
- `tools/`: plugin `guardar` de Vite y scripts de espacio, limpieza y descarga.
- `docs/`: `rendimiento.md` (historial de FPS) y `licencias.md`.
