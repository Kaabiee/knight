# LIZA DE ACERO

Juego de combate medieval en 3D para el navegador: un coliseo, caballeros personalizables pieza por pieza y combate en primera y tercera persona, con gráficos lo más realistas que permita la web (Three.js + WebGPU).

**Estado:** F0 a F5 hechos por la parte de Claude. Los duelos se libran en la Gran Liza de Varcastro (coliseo con público, 5 ambientes y lluvia). En la Armería se arma un caballero pieza por pieza (16 ranuras, acabados, tintes, heráldica y rostro), se guarda, se exporta como carta PNG y se lleva al duelo. El Taller fabrica armaduras con código; la primera es un bacinete con visera de cara de perro.

El plan completo (visión, diseño, tecnología y hoja de ruta) está en [`plan.md`](plan.md).

## Arrancar

```sh
cd game
npm install
npm run dev        # http://localhost:5173
```

- `localhost:5173`: el juego (menú, Armería, duelo contra la IA, IA contra IA y repeticiones). `?ambiente=amanecer`, `mediodia`, `atardecer`, `noche` o `lluvia` elige el ambiente.
- `localhost:5173/?escena=arena`: la Gran Liza sola, con seis caballeros prediseñados y panel de ambientes (`&vista=general`, `palco`, `porton`, `derrumbe`, `caballeros`).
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
- `game/src/characters/` y `game/src/animation/`: cuerpo procedural, armero (todas las piezas por código), fichas y reglas del equipo (`data/piezas.json`, `equipo.ts`), rostros, guardado y carta PNG; animación por IK y ragdoll.
- `game/src/world/`: la arena, el público, los ambientes, las partículas y las huellas.
- `game/src/heraldica/`: blasones en SVG, regla de tinturas y texturas envejecidas.
- `game/src/modes/armeria.ts` y `game/src/ui/Armeria.svelte`: la Armería.
- `game/src/render/`, `camera/`, `audio/`, `ui/`: pipeline de render y materiales TSL, cámaras y modo foto, sonido e interfaz (Svelte).
- `game/taller/`: el Taller (recetas de armaduras, geometría, horneado, exportación y captura).
- `tools/`: plugin `guardar` de Vite y scripts de espacio, limpieza y descarga.
- `docs/`: `rendimiento.md` (historial de FPS) y `licencias.md`.
