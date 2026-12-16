# LIZA DE ACERO

Juego de combate medieval en 3D para el navegador: un coliseo, caballeros personalizables pieza por pieza y combate en primera y tercera persona, con gráficos lo más realistas que permita la web (Three.js + WebGPU).

**Estado:** F0 a F7 hechos por la parte de Claude. Hay 8 armas generadas por código a escala y peso reales (espadas con perfiles de Oakeshott, hacha de armas, maza, martillo, lanza, alabarda y daga de rondel), con agarres (media espada, golpe de pomo, pico), escudos embrazados, huecos de la armadura, golpes que resbalan, choques de hojas y desarmes. Se juega duelo al mejor de 1, 3 o 5, 2 contra 2, 3 contra 3, todos contra todos, el torneo de la Gran Liza (cuadro de 8, heraldo y ceremonia) y entrenamiento (tutorial con el maestro de armas, poste, maniquí y práctica libre), con reglas configurables, rendición y remates. Los duelos se libran en la Gran Liza de Varcastro (coliseo con público, 5 ambientes y lluvia). En la Armería se arma un caballero pieza por pieza y se le elige el arma.

El plan completo (visión, diseño, tecnología y hoja de ruta) está en [`plan.md`](plan.md).

## Arrancar

```sh
cd game
npm install
npm run dev        # http://localhost:5173
```

- `localhost:5173`: el juego (menú, Armería, duelo, equipos, todos contra todos, torneo, entrenamiento, IA contra IA y repeticiones). `?ambiente=amanecer`, `mediodia`, `atardecer`, `noche` o `lluvia` elige el ambiente; `?modo=duelo`, `equipos`, `todos`, `torneo` o `entrenamiento` entra directo en un modo; `?autopiloto` deja al jugador en manos de la IA (pruebas).
- `localhost:5173/?escena=arena`: la Gran Liza sola, con seis caballeros prediseñados y panel de ambientes (`&vista=general`, `palco`, `porton`, `derrumbe`, `caballeros`).
- `localhost:5173/?escena=prueba&stats`: escena de prueba (esferas de acero y muestrario de materiales).
- `localhost:5173/?escena=rincon`: prueba de realismo de F2 (el bacinete en un rincón de la arena al atardecer, con modo foto).
- `localhost:5173/taller/`: el Taller (fabricar, retocar, hornear y exportar el bacinete).
- `localhost:5173/taller/armas.html`: el Taller de armas (generador con perfiles de Oakeshott, guardas y pomos; masa y equilibrio calculados; exportación a .glb).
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
| `npm run equilibrio` | Simulador: miles de duelos de IA contra IA con cada arma y armadura; escribe `docs/equilibrio.md` (`SEMILLAS=16` para más duelos) |
| `npm run rendimiento` | 60 s por escena; añade una fila a `docs/rendimiento.md` |
| `npm run presupuestos` | Compila y comprueba los límites de la sección 18 del plan |
| `npm run espacio` | Informe de espacio en disco |
| `npm run limpiar` | Borra lo regenerable (cachés, compilados) |
| `npm run assets` | Descarga los assets CC0 (HDRI) y el modelo de MediaPipe |

## Dónde está cada cosa

- `game/src/modes/duelo.ts`: la simulación del combate de 2 a 6 caballeros (60 pasos fijos por segundo, determinista): agarres, huecos, resbalones, choques, desarmes, armas en el suelo, rendición y remates.
- `game/src/modes/partida.ts`, `torneo.ts` y `entrenamiento.ts`: los modos de juego, el torneo y el tutorial.
- `game/src/armas/`: el generador de armas (Oakeshott) y los escudos embrazados.
- `game/src/sim/` y `game/tests/equilibrio/`: el simulador de equilibrio.
- `game/src/data/*.json`: armas, escudos, reglas (matriz de daño, huecos, reglas de partida), armaduras, asistencia, IA, personalidades, torneo y controles. El combate se equilibra aquí, sin tocar código.
- `game/src/ai/duelo-ia.ts`: IA por utilidad con máquina de estados, percepción retrasada, 4 dificultades × 7 personalidades, adaptación a tus direcciones, juego en equipo y órdenes.
- `game/src/characters/` y `game/src/animation/`: cuerpo procedural, armero (todas las piezas por código), fichas y reglas del equipo (`data/piezas.json`, `equipo.ts`), rostros, guardado y carta PNG; animación por IK y ragdoll.
- `game/src/world/`: la arena, el público, los ambientes, las partículas y las huellas.
- `game/src/heraldica/`: blasones en SVG, regla de tinturas y texturas envejecidas.
- `game/src/modes/armeria.ts` y `game/src/ui/Armeria.svelte`: la Armería.
- `game/src/render/`, `camera/`, `audio/`, `ui/`: pipeline de render y materiales TSL, cámaras y modo foto, sonido e interfaz (Svelte).
- `game/taller/`: el Taller (recetas de armaduras, geometría, horneado, exportación y captura).
- `tools/`: plugin `guardar` de Vite y scripts de espacio, limpieza y descarga.
- `docs/`: `rendimiento.md` (historial de FPS), `equilibrio.md` (informe del simulador) y `licencias.md`.
