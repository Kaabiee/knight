# LIZA DE ACERO — Plan maestro

> Título de trabajo (se puede cambiar). *Liza* es el campo cercado donde se celebraban los combates de los torneos medievales.

**Qué es:** un juego de combate medieval en 3D que se juega en el navegador. Un coliseo medieval en el centro, caballeros totalmente personalizables, combate en primera y tercera persona y gráficos lo más realistas que permita la web.
**Meta actual:** una demo jugable, sin historia.
**Fecha del plan:** 14 de diciembre de 2026 · **Actualizado:** 15 de diciembre de 2026 · **Versión:** 1.2

**Cambios en la 1.2:** repositorio en GitHub (sin Git LFS); optimización desde el primer día con presupuestos vigilados por pruebas; límite de espacio en disco para tu Mac (sección 18).

**Cambios en la 1.1:** todo el arte se crea en el navegador, sin Blender (el Taller, sección 4); Brave como navegador de desarrollo; equipo verificado; calendario recalculado de 12 meses a unas 22 semanas, con cada fase detallada (sección 19).

---

## Índice

0. Decisiones confirmadas
1. Visión
2. Alcance de la demo
3. Realismo en el navegador: qué se puede y cómo lo vamos a lograr
4. Tecnología
5. Dirección de arte
6. La arena: la Gran Liza de Varcastro
7. Caballeros y personalización: la Armería
8. Armaduras: plan de diseño por fases (A1–A13)
9. Armas
10. Sistema de combate
11. Inteligencia artificial
12. Modos de juego
13. Menú de inicio, interfaz y opciones
14. Música y sonido
15. Animación
16. Cámara de cine: modo foto, repeticiones y video
17. Arquitectura del código
18. Rendimiento, optimización y espacio en disco
19. Hoja de ruta (F0–F11 para la demo, unas 22 semanas; F12–F17 expansiones)
20. Cómo trabajaremos con Claude Code
21. Riesgos y cómo evitarlos
22. Fuentes de assets, licencias y costos
23. Primeros pasos

Apéndices: A. Glosario de armaduras · B. Glosario de heráldica · C. Referencias · D. Glosario técnico · E. Fuentes consultadas

---

## 0. Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Plataforma | Navegador web con WebGPU (Chrome, Edge, Brave, Safari y Firefox) |
| Motor | Three.js (no Unreal) |
| Herramientas de creación | **Todo en el navegador, sin Blender** ni otros programas de escritorio. Armaduras, armas y arena se generan con código en el Taller, una herramienta propia que se abre en el navegador (sección 4) |
| Navegador de desarrollo | Brave (motor Chromium); pruebas también en Safari |
| Equipo | Una persona + Claude Code |
| Computadora de desarrollo | MacBook Air M4, 16 GB de RAM, unos 106 GB libres (medido el 15 de diciembre de 2026) |
| Rivales en la demo | Caballeros controlados por IA. El online llega después, pero el código se prepara para red desde el primer día |
| Estilo de combate | Híbrido: base realista con controles accesibles y remates cinematográficos |
| Cámara | Primera y tercera persona, cambiables en cualquier momento |
| Historia | Ninguna por ahora |
| Prioridad visual | Realismo máximo, sobre todo en armaduras y reflejos |
| Calendario | Unas 20 semanas de trabajo más 2 de margen hasta la Demo 1.0 (sección 19) |
| Repositorio | GitHub: https://github.com/Kaabiee/knight, conectado por SSH (sección 20) |
| Optimización | Prioridad desde el primer día: presupuestos de rendimiento, descarga y espacio en disco vigilados por pruebas automáticas (sección 18) |

> Nota: en la petición original decía "almohadas"; se interpretó como **armaduras**.

---

## 1. Visión

**La idea en tres frases.** Entras por el rastrillo de un anfiteatro romano que un reino medieval convirtió en liza de torneos. Seis mil personas gritan y el sol de la tarde rebota en tu peto. Cada pieza de tu armadura la elegiste tú, y cada golpe que recibas quedará marcado en ella.

### Pilares

Toda decisión se compara contra estos cuatro pilares. Si algo no ayuda a ninguno, no entra.

1. **Que parezca filmado.** Luz, materiales, cámara y sonido con criterio de cine.
2. **Tu caballero es único.** Armadura pieza por pieza, heráldica propia y un desgaste que cuenta su historia.
3. **El acero pesa.** Cada arma se siente distinta, y la armadura importa según el tipo de golpe.
4. **La arena está viva.** El público reacciona; cambian la hora y el clima.

### Lo que NO es

- Fantasía: sin magia, sin monstruos, sin armaduras imposibles.
- Un juego de aporrear botones.
- Una pantalla llena de números y barras.

---

## 2. Alcance de la demo

| Entra en la Demo 1.0 | Queda para después |
|---|---|
| Menú de inicio 3D en tiempo real | Online (fase F12) |
| Un coliseo con 5 ambientes de hora y clima | Ejército contra ejército (F13) |
| 5 armaduras completas con piezas intercambiables | Caballos y justas (F14) |
| Editor de heráldica, colores, acabados y desgaste | Más arenas (F15) |
| 8 armas y 3 escudos | Versión de escritorio / Steam (F16) |
| Duelo 1 vs 1, 2 vs 2, 3 vs 3 y todos contra todos, contra IA | Historia / campaña (F17) |
| Torneo de 8 caballeros con final contra el Campeón | Progresión y desbloqueos |
| Entrenamiento con tutorial | Más armaduras (A3, A8, A13) |
| Modo foto, repeticiones y exportación de video | |
| Unas 10 piezas de música original, con música adaptativa en combate | |
| Primera y tercera persona | |

**Regla de oro del alcance:** es mejor tener 5 armaduras perfectas que 20 regulares. La demo debe verse terminada aunque sea pequeña.

---

## 3. Realismo en el navegador: qué se puede y cómo lo vamos a lograr

Hay que decirlo claro desde el principio:

- **Lo que no se puede:** un navegador en una MacBook Air no iguala en tiempo real a un juego AAA hecho en Unreal Engine 5 en una PC con tarjeta RTX. En la web no hay ray tracing por hardware, así que la luz y los reflejos se aproximan con otras técnicas.
- **Lo que sí se puede:** WebGPU ya funciona en todos los navegadores principales y da gráficos de nivel escritorio. Si concentramos el esfuerzo en una arena pequeña y pocas armaduras impecables, el resultado puede ser muy realista.

### Las técnicas que hacen la diferencia

| Técnica | Qué aporta |
|---|---|
| Luz de la arena precalculada con *path tracing* en el navegador (un *path tracer* propio en WebGPU) | Iluminación global de calidad de película, casi gratis en tiempo real |
| Cielos HDRI reales para cada ambiente | Luz ambiental y reflejos físicamente creíbles |
| Sondas de reflexión con corrección de paralaje + reflejos en pantalla (SSR) | El acero refleja las gradas, el cielo, las antorchas y al rival |
| Materiales físicos avanzados: anisotropía, *clearcoat*, iridiscencia, *sheen* | Acero pulido o cepillado, capa de aceite, pavonado azul, terciopelo y lana |
| Texturas escaneadas de piedra, arena y madera | Superficies del mundo real |
| Post-procesado de cine: TRAA, GTAO, profundidad de campo, *motion blur*, grano, LUT | Que la imagen deje de verse "de videojuego" |
| Animación capturada + física | Movimiento con peso e inercia |
| Sonido físico | La mitad del realismo |

### "Como si fuera un video"

El **modo cine** (sección 16) toma la repetición de un combate y la renderiza fuera de tiempo real: cada cuadro con calidad máxima, decenas de muestras y *motion blur* real. Luego la exporta como MP4. Ese video sí puede verse como algo filmado. También servirá para hacer el tráiler.

### Ventaja extra

Si algún día consigues una PC potente, el mismo juego se verá mejor ahí sin cambiar nada, con los ajustes Ultra y Cine.

---

## 4. Tecnología

| Capa | Elección | Por qué |
|---|---|---|
| Lenguaje | TypeScript | Detecta errores antes de ejecutar; Claude Code lo domina |
| Compilación | Vite | Servidor de desarrollo instantáneo |
| Motor 3D | Three.js con `WebGPURenderer` y TSL (el lenguaje de shaders de Three.js) | El ecosistema 3D web más grande; materiales físicos avanzados; `RenderPipeline` con SSR, TRAA y GTAO; si no hay WebGPU, cambia solo a WebGL2 |
| Física | Rapier (WebAssembly) | Rápida; trae controlador de personaje y articulaciones para *ragdoll*; tiene modo determinista, útil para repeticiones y online |
| Interfaz | HTML y CSS con Svelte | Menús elegantes, tipografía real y desarrollo rápido |
| Audio | Web Audio API con motor propio | Música adaptativa, sonido 3D (HRTF) y reverberación por convolución |
| Formato 3D | glTF 2.0 (`.glb`) + texturas KTX2 + compresión Meshopt | Estándar web; carga rápida y menos memoria |
| Arte 3D | **El Taller**: herramienta propia que corre en el navegador (ver abajo) | Sin programas de escritorio: el arte es código que Claude escribe y tú ajustas con controles deslizantes |
| Texturas | Procedurales en la GPU (TSL) y bibliotecas CC0 | Sin depender de suscripciones |
| Versiones | Git + GitHub (sin Git LFS) | Historial y respaldo en la nube. Lo pesado que se puede regenerar o descargar no se sube |
| Pruebas | Vitest (lógica) y Playwright con Brave (navegador) | Que nada se rompa sin darnos cuenta |
| Publicación | Sitio estático (Cloudflare Pages + R2) o itch.io | Gratis o muy barato para una demo |

**Plan B:** Babylon.js 9, un motor web más "completo" (física Havok integrada, inspector visual, iluminación por clústeres). Elegimos Three.js por su ecosistema, por la libertad para construir un combate a medida y porque permite añadir un *path tracer* para fotos fijas.

### El Taller: todo el arte se crea en el navegador

No usamos Blender ni ningún programa de escritorio para crear el arte. Todo se hace en **el Taller**, una parte del propio proyecto que se abre en el navegador (`localhost:5173/taller`) mientras desarrollamos. No se incluye en la demo publicada.

| Tarea | Cómo se hace en el Taller |
|---|---|
| Modelado de armaduras, armas y arena | Generadores procedurales en TypeScript. Cada pieza es una "receta" de código con parámetros que ajustas con controles deslizantes |
| Retoque y escultura | Ruido procedural (abolladuras, marcas de martillo) y un pincel de escultura sencillo |
| Desplegar UV | xatlas, compilado a WebAssembly |
| Horneado de mapas (normales, oclusión, curvatura y grosor) | Trazado de rayos en la GPU con WebGPU y three-mesh-bvh |
| Texturas | Generadas en la GPU con TSL: acero, cuero, tela, madera y pintura |
| Luz de la arena (*lightmaps* y sondas) | Un *path tracer* propio en WebGPU |
| Cuerpos humanos | Malla base y morphs de MakeHuman (CC0), cargados y ajustados en el navegador |
| Esqueleto y animaciones de prototipo | Mixamo, que es un servicio web |
| Captura de movimiento por video | MediaPipe Pose, que corre en el navegador: el video no sale de tu Mac |
| Limpieza de animación y *retargeting* | Editor de animación del Taller |
| Público (VAT) | Horneado en la GPU del navegador |
| Exportación | glTF con GLTFExporter, glTF-Transform (Meshopt) y codificador KTX2 en WebAssembly |
| Revisión | Sala de inspección |

- **Cómo se guardan los archivos:** el Taller los envía al servidor de desarrollo (un pequeño plugin de Vite) y este los escribe en la carpeta del proyecto. Así funciona igual en Brave y en Safari, sin depender de permisos especiales del navegador. Node.js solo sirve las páginas y guarda los archivos; todo el trabajo de creación ocurre en el navegador.
- **Trabajos largos:** los horneados de luz y la exportación de video pueden tardar horas. Se lanzan de noche con Playwright, que abre Brave sin ventana (probado: WebGPU funciona así en tu Mac). Van en pasadas que se pueden reanudar si se cortan.
- **Ventajas:** todo el arte es reproducible (código + parámetros + semilla). Claude crea y corrige piezas sin pasar por otro programa, y cambiar un detalle en todas las armaduras a la vez es cambiar una línea.
- **Desventajas:** hay que construir estas herramientas (repartido entre F2 y F4), y modelar por código piezas de calidad de museo es más difícil. Por eso F2 valida el método con una sola pieza antes de producir en serie.

### Navegadores

- WebGPU funciona en Chrome, Edge y Brave (los tres usan el motor Chromium), en Safari 26 o posterior y en Firefox 141 o posterior en Windows (145 o posterior en Mac con Apple Silicon).
- **Desarrollo principal en Brave** 1.101 (Chromium 159). Verificado el 15 de diciembre de 2026: WebGPU funciona sobre la GPU del M4 (Metal 3), también desde Playwright. Ofrece medición de tiempos de GPU (`timestamp-query`), `shader-f16`, `subgroups` y texturas comprimidas ASTC y BC.
- Pruebas también en Safari 27.3 (ya instalado). Chrome y Edge usan el mismo motor que Brave; Firefox se instala solo para las pruebas finales (F11).
- **Ajuste de Brave:** desactivar los Shields para `localhost`. Su protección contra el rastreo altera un poco las lecturas de imagen y audio, y estropearía capturas, fotos y videos exportados.
- Sin WebGPU, el juego arranca con WebGL2 en calidad Media.

### Funciones del navegador que usaremos

| Función | Para qué |
|---|---|
| Pointer Lock | Capturar el mouse para mirar y apuntar |
| Fullscreen + Keyboard Lock | Pantalla completa sin que `Esc` u otras teclas te saquen del juego (navegadores Chromium: Brave, Chrome y Edge) |
| Gamepad API | Controles de Xbox y PlayStation, con vibración |
| Web Audio | Todo el sonido |
| WebCodecs | Exportar video MP4 desde el modo cine |
| IndexedDB | Guardar caballeros y ajustes |
| Service Worker | Caché: la segunda carga es casi instantánea |
| Web Workers | Física e IA fuera del hilo principal |

---

## 5. Dirección de arte

- **Época:** Baja Edad Media, siglos XI al XV. Cada armadura representa una etapa.
- **Mundo:** el reino ficticio de Varcastro. No hay historia; el reino solo aporta nombres, colores y escudos.
- **Paleta:** piedra caliza cálida, arena ocre, madera envejecida y acero frío, con acentos de color en las telas heráldicas.
- **Luz:** siempre motivada por algo real (sol, cielo, fuego). Nada de luces de relleno falsas.
- **Imperfección:** nada perfectamente limpio, simétrico o nuevo, salvo el arnés de gala.
- **Concept art:** se explora rápido con generadores de imágenes con IA (ya tienes conectados Higgsfield y ElevenLabs) y se usa como guía, nunca como textura final sin revisión.

### Las 10 reglas del realismo

Cada asset y cada escena pasan por esta lista:

1. **Escala real.** Un yelmo mide y pesa lo que mediría uno de verdad.
2. **Color base calibrado.** Sin negros ni blancos puros.
3. **La rugosidad cuenta la historia.** Brillante donde se toca y se pule; mate donde no.
4. **Ningún borde perfectamente afilado.** Biseles y rebordes enrollados.
5. **Desgaste con lógica.** Óxido en juntas y remaches, rayones donde pega el arma, barro abajo.
6. **Luz física** y exposición de cámara real.
7. **Cámara de cine.** Lentes de 24, 35, 50 y 85 mm, profundidad de campo, *motion blur* y grano leve.
8. **Movimiento con peso.** Nada flota ni cambia de dirección al instante.
9. **Aire visible.** Polvo, partículas y niebla en la distancia.
10. **Cada material suena distinto.**

---

## 6. La arena: la Gran Liza de Varcastro

### Concepto

Un anfiteatro romano en ruinas que el reino reconstruyó para sus torneos:

- Gradas bajas de piedra romana (travertino y ladrillo).
- Galerías superiores de madera medieval con toldos de lona.
- Un sector derrumbado, reparado con andamios y vigas.
- Palco real con dosel de terciopelo y estandartes de las casas.
- Dos portones con rastrillo en los extremos, por donde entran los combatientes.
- Túneles de preparación, donde está la armería.
- Muro del podio con escudos pintados de las casas nobles.
- Braseros, antorchas en soportes de hierro, estandartes y gallardetes al viento.
- Arena compactada con paja, huellas y marcas de arrastre.

### Medidas aproximadas

| Elemento | Medida |
|---|---|
| Arena (elipse) | 56 × 36 m |
| Muro del podio | 3.5 m de alto |
| Liza de duelo (vallas de madera movibles) | 24 × 16 m |
| Público visible | 6,000 a 8,000 personas |
| Altura total de la estructura | Unos 28 m |

Las vallas cambian según el modo: el duelo 1 vs 1 usa la liza cercada y los combates por equipos usan toda la elipse.

### Ambientes

| Ambiente | Luz | Lo que lo hace especial |
|---|---|---|
| Amanecer con niebla | Sol rasante, niebla volumétrica | Rayos de luz entre los arcos |
| Mediodía | Sol duro, sombras cortas | Polvo en el aire |
| Atardecer (el principal) | Hora dorada | El acero se tiñe de naranja |
| Noche | Antorchas, braseros y luna | Brasas flotando y sombras que bailan con el fuego |
| Lluvia | Cielo cubierto | Charcos con reflejos, acero mojado, barro |
| Nieve *(expansión)* | Luz difusa y fría | Vaho al respirar, nieve pisoteada |

### Público vivo

- **Tres niveles de detalle:** de cerca, personajes completos; a media distancia, instancias animadas con texturas de animación (VAT); a lo lejos, impostores planos.
- De 10 a 12 modelos base con variaciones de ropa y color.
- **Reacciones:** murmullo de fondo, vítores en los golpes fuertes, un "¡oooh!" en los bloqueos de último segundo, gente de pie en los remates y abucheos para quien huye. El audio va sincronizado con la animación.
- **Palco real:** el rey y los nobles son personajes completos.

### Cómo se construye

1. *Blockout* en gris para probar tamaños y cámaras.
2. Kit modular generado con código en el Taller (arcos, gradas, muros, vigas, toldos).
3. Materiales escaneados CC0 (Poly Haven, ambientCG).
4. Luz indirecta horneada en el navegador con el *path tracer* del Taller para cada ambiente, más un sol dinámico para las sombras de los personajes.
5. Sondas de reflexión por zona.
6. Huellas, marcas de arrastre y charcos dinámicos en el suelo.
7. Estandartes y toldos con viento; las banderas cercanas usan tela simulada.
8. Público y ambientes.
9. Fondo exterior (ciudad y campo) con HDRI y *matte painting*.

---

## 7. Caballeros y personalización: la Armería

La Armería es una sala 3D con antorchas, una mesa de trabajo y soportes de armaduras. Tu caballero gira en el centro mientras lo equipas.

### Cuerpo

- Base humana realista a partir de la malla base y los morphs de **MakeHuman** (CC0), que el Taller carga y ajusta en el navegador. El esqueleto se pone con Mixamo (servicio web) y pasa solo a todas las variantes, porque todas comparten la misma malla.
- Dos tipos de cuerpo, complexión (de delgado a fornido) y altura (±8%).
- **Rostro** (visible sin yelmo): de 8 a 12 rostros base con ajustes de mandíbula, nariz y cejas, además de cicatrices, barba, cabello, tono de piel y edad.

### Capas, de dentro hacia fuera

1. Camisa de lino
2. Gambesón o jubón acolchado
3. Malla: loriga, almófar, calzas
4. Placas o brigantina
5. Yelmo (con o sin visera) y gorjal o babera
6. Sobreveste, jupón o tabardo con heráldica; capa
7. Accesorios: cimera, penacho, cinturón, vaina, insignias

### Ranuras de equipo

| Ranura | Ejemplos |
|---|---|
| Yelmo | Nasal, gran yelmo, bacinete, almete, celada |
| Visera y cimera | Visera de cara de perro, cimera heráldica, penacho |
| Cuello | Almófar, camal, gorjal, babera |
| Torso acolchado | Gambesón, jubón armado |
| Torso de malla | Loriga, camisote |
| Torso de placas | Peto y espaldar, brigantina, cota de placas |
| Hombros | Hombreras, guardabrazos |
| Brazos | Brazales, codales, avambrazos |
| Manos | Guantes de cuero, manoplas, guanteletes |
| Cintura | Faldar, escarcelas, cinturón |
| Muslos | Quijotes, calzas de malla |
| Rodillas | Rodilleras |
| Espinillas | Grebas |
| Pies | Escarpes, botas |
| Sobreveste | Sobreveste, jupón, tabardo |
| Capa | Capa, manto |

**Reglas de compatibilidad** (para que todo sea creíble y nada atraviese otra pieza):

- Las placas exigen una capa acolchada debajo.
- El almete exige un gorjal compatible.
- La sobreveste larga cambia sola a su versión corta si llevas escarcelas grandes.
- Las partes del cuerpo que quedan tapadas se ocultan: así no atraviesan la armadura y la tarjeta gráfica trabaja menos.

### Acabados

| Material | Opciones |
|---|---|
| Acero | En blanco (pulido espejo), satinado, cepillado, ennegrecido, pavonado azul, de campaña (opaco con pátina) |
| Metal de adorno | Latón, dorado, cobre |
| Grabados | Vegetal, geométrico, heráldico, inscripción |
| Tela | Lana, lino, terciopelo, seda; tintes históricos: garanza (rojo), glasto (azul), gualda (amarillo), agallas (negro), grana (carmesí de lujo) |
| Cuero | Natural, teñido, repujado |
| Desgaste | Control deslizante: nuevo → de campaña → veterano → herrumbroso |

### Heráldica

- **Editor:** campo, particiones, piezas honorables, unas 40 figuras en la demo, esmaltes, metales y forros (glosario en el Apéndice B).
- Se aplica al escudo, la sobreveste, el estandarte, la cimera y las ailetas.
- Se genera como dibujo vectorial (SVG) convertido en textura, con la pintura envejecida encima: rayones y descascarillado.
- "Modo heraldista" opcional: avisa si rompes la regla de esmaltes (color sobre color o metal sobre metal).

### Datos que ve el jugador

Simples y honestos: protección por zona (cabeza, torso, brazos, piernas), peso total, movilidad, gasto de estamina, campo de visión del yelmo y ruido al moverse.

### Caballeros prediseñados

| Caballero | Época | Equipo | En la demo |
|---|---|---|---|
| El Normando | s. XI–XII | Loriga, yelmo nasal, escudo de cometa, lanza | Sí |
| El de la Brigantina | s. XIV | Bacinete de cara de perro, brigantina, hacha de armas | Sí |
| El Milanés | s. XV | Arnés milanés, almete, espada larga | Sí |
| El Gótico | s. XV | Arnés gótico, celada con babera, martillo de caballero | Sí |
| El Campeón de Varcastro | s. XV | Arnés de gala grabado y dorado (jefe final del torneo) | Sí |
| El Escudero | s. XIII–XIV | Mezcla barata de malla y placas sueltas, espada y broquel | Sí (combina piezas de otros) |
| El Caballero de la Cimera | s. XIII | Gran yelmo, sobreveste larga, espada y escudo | Expansión |
| El Mercenario | s. XIV–XV | Gambesón, capelina, alabarda | Expansión |

### Las cuatro casas (equipos y rivales de IA)

| Casa | Colores | Figura | Lema |
|---|---|---|---|
| Ardemar | Gules y oro | Sol naciente | "Ardo y no me consumo" |
| Brenhal | Azur y plata | Lobo | "Ni frío ni miedo" |
| Torrenegra | Sable y oro | Torre | "Firme como la piedra" |
| Verdalia | Sinople y plata | Ciervo | "Veloz y leal" |

### Guardado

- Hasta 12 caballeros guardados en el navegador.
- **Carta del caballero:** exporta tu caballero como una imagen PNG con sus datos dentro, para compartirla. Al importarla, el caballero aparece tal cual.

### Cómo funciona por dentro

- Cada pieza es un `.glb` con varios niveles de detalle. Las placas rígidas van unidas a un hueso; la malla y la tela se deforman con el mismo esqueleto.
- Cada pieza tiene una ficha de datos: ranura, época, cobertura por zona, peso, sonidos, compatibilidades y qué partes del cuerpo oculta.
- Un único **material maestro de armadura** (TSL) con parámetros: acabado, color de tela, desgaste, suciedad, sangre, humedad y grabado.
- Al salir de la Armería, las piezas se fusionan en menos objetos para que el combate corra mejor.
- Las miniaturas de cada pieza se renderizan solas.

---

## 8. Armaduras: plan de diseño por fases

Este es el corazón visual del proyecto. Todas las armaduras pasan por la misma cadena de producción, y cada una tiene su propia fase.

### 8.1 Cadena de producción de cada pieza

| # | Paso | Quién |
|---|---|---|
| 1 | Referencias reales: fotos de museo desde varios ángulos (Apéndice C) | Tú eliges, Claude organiza |
| 2 | Concept art: siluetas y vistas de frente, perfil y espalda | IA de imágenes + tu aprobación |
| 3 | Modelado paramétrico con código en el Taller: perfiles, superficies, rebordes enrollados, remaches, correas, hebillas, bisagras y estrías | Claude escribe la receta; tú ajustas con controles deslizantes |
| 4 | Retoque y escultura: abolladuras, marcas de martillo, asimetrías | Claude con ruido procedural; tú con el pincel de escultura del Taller, si quieres |
| 5 | Prueba de movimiento sobre el maniquí: hombros, codos y rodillas en todo su rango | Automática |
| 6 | Horneado de alta a baja resolución: normales, oclusión, curvatura y grosor | Automático en la GPU del navegador |
| 7 | Texturizado procedural en la GPU: acero base, marcas de forja, pulido direccional, microrrayones, pátina, óxido en juntas, aceite, suciedad en huecos; cuero con fibras y tela con pelusa | Claude |
| 8 | Exportación a glTF con KTX2 y Meshopt, en 3 niveles de detalle | Automática |
| 9 | Integración: ranura, huesos auxiliares para láminas articuladas, reglas de compatibilidad | Claude |
| 10 | Prueba automática de *clipping* recorriendo todas las animaciones | Automática |
| 11 | Sonido de la pieza: placas, malla, cuero | Claude + bibliotecas de sonido |
| 12 | Revisión en la **sala de inspección**: plataforma giratoria, varios HDRI, cámara macro, vista de malla y estadísticas | Tú apruebas |

### 8.2 Estándar de calidad: la prueba de los 30 cm

Una pieza está terminada cuando, en el modo foto y a 30 cm de distancia:

- Se ven marcas de martillo, microrrayones y remaches gastados.
- Las correas de cuero muestran fibras y bordes gastados.
- No se distinguen píxeles en las texturas.
- Los reflejos son coherentes con el ambiente.
- No atraviesa nada en ninguna animación.
- Puesta junto a una foto de museo de una pieza parecida, no desentona.

### 8.3 Las fases

#### A1 — Fundamentos del taller *(Demo · semanas 3–7)*

- **Objetivo:** que fabricar armaduras sea rápido y fiable.
- **Incluye:** maniquí humano con los tipos de cuerpo; sistema de ranuras y reglas; material maestro (acero, malla, cuero, tela, latón); sala de inspección; el Taller y su cadena automática Taller → glTF → juego.
- **Entregable:** gambesón, almófar y guantes de cuero funcionando en un caballero que camina.
- **Listo cuando:** cambiar una pieza tarda menos de 100 ms y nada atraviesa el cuerpo en 20 animaciones de prueba.

#### A2 — La era de la malla, s. XI–XII: "El Normando" *(Demo · semanas 6–10)*

- **Piezas:** loriga larga con mangas, almófar, calzas de malla, yelmo cónico con nasal (de una pieza y de segmentos remachados), gambesón largo, cinturón con tahalí y escudo de cometa.
- **Retos:** malla creíble (anillos remachados visibles de cerca, brillo anisotrópico y caída pesada de la loriga).

#### A3 — La era del gran yelmo, s. XIII: "El Caballero de la Cimera" *(Expansión)*

- **Piezas:** gran yelmo de techo plano y de "pan de azúcar", cimeras heráldicas, sobreveste larga, primeras rodilleras de placa y grebas, ailetas heráldicas y escudo triangular.
- **Retos:** sobreveste simulada encima de la malla; cimeras de madera y cuero pintado.

#### A4 — La transición, s. XIV: "El de la Brigantina" *(Demo · semanas 9–12)*

- **Piezas:** bacinete con visera de cara de perro y con visera *klappvisier*, camal de malla, brigantina forrada de terciopelo con remaches dorados, cota de placas, guanteletes de reloj de arena, brazales, codales y jupón acolchado.
- **Retos:** cientos de remaches sin hundir el rendimiento; el *sheen* del terciopelo; visera con bisagra animada (subirla cambia la vista en primera persona).

#### A5 — El arnés milanés, s. XV: "El Milanés" *(Demo · semanas 11–12)*

- **Piezas:** almete con rondela, peto y espaldar redondeados con refuerzo, hombreras grandes y asimétricas, codales con aletas, manoplas, faldar y escarcelas, quijotes, rodilleras, grebas y escarpes.
- **Retos:** acero pulido espejo (la gran prueba de los reflejos) y láminas que se deslizan en las articulaciones.

#### A6 — El arnés gótico, s. XV: "El Gótico" *(Demo · semanas 13–15)*

- **Piezas:** celada de cola larga con babera, placas acanaladas, bordes calados, escarpes puntiagudos y guanteletes de dedos articulados.
- **Retos:** las estrías (geometría + mapa de normales) y su brillo anisotrópico; siluetas afiladas que no parezcan de plástico.

#### A7 — Gala y torneo: "El Campeón de Varcastro" *(Demo: un conjunto, semanas 17–19; el resto en Expansión)*

- **Piezas:** arnés de gala grabado al ácido y dorado, pavonado azul, yelmo de justa de boca de sapo, tarja de justa, capa de terciopelo con armiño y cimera monumental.
- **Retos:** grabados como relieve fino, el contraste entre oro y acero, y el pavonado con iridiscencia (es interferencia de capa fina, igual que en el acero real).

#### A8 — Infantería y mercenarios *(Expansión, para los ejércitos)*

- **Piezas:** capelinas, cervelleras, gambesones teñidos, brigantinas sencillas y mezclas de piezas sueltas.
- **Retos:** mucha variedad con pocos recursos (combinaciones aleatorias + tintes) y versiones ligeras para cientos de soldados.

#### A9 — Escudos y heráldica *(Demo · escudos en las semanas 8–10; editor completo en la 16)*

- **Escudos:** cometa, triangular, rodela, broquel, pavés y tarja. Se construyen como los reales: tablas de madera, cuero o lienzo, yeso, pintura, refuerzos de hierro, umbo, correas y tiracol.
- **Editor de heráldica completo** (sección 7).
- **Retos:** pintura que se descascarilla con lógica y heráldica nítida a cualquier distancia.

#### A10 — Daño y desgaste dinámico *(Demo · semanas 14–15)*

- Rayones y abolladuras justo donde pegó el arma, chispas en los choques de acero, arena y barro que se acumulan en las piernas, sangre opcional, humedad con lluvia, una sobreveste que se rasga poco a poco y un yelmo que puede salir volando (opcional).
- Al terminar el combate, la armadura queda marcada. En la Armería puedes limpiarla o conservar las cicatrices.

#### A11 — El yelmo por dentro: primera persona y rostros *(Demo · semana 16)*

- Vista a través de la rendija del yelmo, con la geometría real en primer plano y un desenfoque suave. Opción de visera subida: más visión, menos protección.
- Respiración y sonido amortiguado dentro del yelmo; vaho con el frío.
- Rostros, cabello y barba; quitarse el yelmo en la ceremonia de victoria.

#### A12 — Pulido final *(Demo · semanas 20–21)*

- Niveles de detalle, compresión, presupuesto de memoria y carga progresiva.
- Animación de "vestir al caballero" en la Armería: las piezas se colocan y se ajustan las correas.
- Foley final de cada pieza.
- Fotos de catálogo de cada pieza con *path tracing* para las tarjetas del menú.

#### A13 — Bardas de caballo *(Expansión, junto con caballos y justas)*

- Testera, capizana, pechera, flanqueras y gualdrapa heráldica.

---

## 9. Armas

### Armas de la demo

| Arma | Peso real aprox. | Alcance | Velocidad | Fuerte contra | Débil contra | Especial |
|---|---|---|---|---|---|---|
| Espada de armas | 1.1 kg | Medio | Rápida | Sin armadura y malla (cortes); huecos (estocadas) | Placas | Se combina con escudo |
| Espada larga | 1.5 kg | Medio-largo | Rápida | Versátil | Placas, salvo a media espada | Media espada y golpe de pomo |
| Hacha de armas | 2.5 kg | Largo | Media | Placas (martillo y pico); huecos (punta) | Recuperación lenta | Tres caras: hacha o martillo, pico y punta |
| Maza de pestañas | 1.5 kg | Corto | Media | Placas y malla; aturde | Rivales con mucho alcance | Rompe guardias |
| Martillo de caballero | 1.3 kg | Corto | Rápida | Placas (el pico perfora) | Sin armadura | Cambia entre martillo y pico |
| Lanza | 2 kg | Muy largo | Rápida en estocada | Mantener la distancia | Combate pegado | Estocadas precisas a los huecos |
| Alabarda | 3 kg | Largo | Lenta | Casi todo: hacha, pico y punta | Distancia muy corta | Gancho para desequilibrar |
| Daga de rondel | 0.4 kg | Muy corto | Muy rápida | Huecos de la armadura en el cuerpo a cuerpo | Todo lo demás | Arma secundaria y remates |

### Escudos de la demo

| Escudo | Cobertura | Peso | Para qué |
|---|---|---|---|
| Cometa | Muy alta | Alto | Aguantar; cubre las piernas |
| Triangular | Alta | Medio | Equilibrado |
| Broquel | Baja | Muy bajo | Paradas rápidas y golpes con el escudo |

### Expansión

Hacha danesa, bracamante, mandoble, estoque, mangual, guja, pavés, arco largo y ballesta (los dos últimos, sobre todo para los ejércitos).

### Personalización de armas

Hoja (perfiles basados en la tipología de Oakeshott), guarda, empuñadura, pomo, acabados, grabados e inscripciones. La vaina se ve en la cadera.

### Física de las armas

- La hoja se rastrea en varios puntos en cada cuadro, con subpasos, para que ningún golpe rápido "atraviese" sin contar.
- Un golpe en ángulo contra placas resbala: menos daño, chispas y un sonido distinto.
- Si dos hojas chocan, rebotan las dos.
- Las armas caídas tienen física y se pueden recoger.

---

## 10. Sistema de combate

### 10.1 Filosofía híbrida

Fácil de aprender y difícil de dominar: realismo por dentro y controles accesibles por fuera, con remates cinematográficos como recompensa.

### 10.2 Controles

| Acción | Teclado y mouse | Control (Xbox / PlayStation) |
|---|---|---|
| Moverse / correr | `WASD` / `Shift` | Stick izquierdo / clic del stick |
| Mirar | Mouse | Stick derecho |
| Atacar (la dirección la marca el mouse) | Clic izquierdo | `RT` + dirección del stick derecho |
| Estocada | Rueda hacia arriba o `F` | `RB` |
| Bloquear / parar | Clic derecho | `LT` |
| Finta | `Q` | `LB` |
| Patada o golpe de escudo | `E` | `B` / `Círculo` |
| Esquiva o paso lateral | `Espacio` + dirección | `A` / `X` |
| Cambiar agarre (media espada, golpe de pomo) | `R` | `Y` / `Triángulo` |
| Arma secundaria | `X` | Cruceta abajo |
| **Primera / tercera persona** | `V` | Cruceta arriba |
| Subir o bajar la visera | `Z` | Cruceta izquierda |
| Órdenes a compañeros | `1`–`4` | Cruceta derecha (menú radial) |
| Saludo o gesto | `G` | Mantener cruceta derecha |
| Modo foto | `P` | `View` / `Share` |
| Pausa | `Esc` | `Menu` / `Options` |

Todas las teclas se pueden reasignar.

### 10.3 Ataques

- Cuatro direcciones (arriba, izquierda, derecha y abajo) más la estocada.
- Cada ataque tiene tres fases: **preparación** (se ve venir), **golpe** (ventana de daño) y **recuperación**. Los tiempos dependen del arma.
- Los ataques se encadenan durante la recuperación; cada golpe seguido cuesta más estamina.

### 10.4 Defensa

- **Bloqueo:** con escudo cubre un ángulo más amplio.
- **Parada:** bloquear justo a tiempo abre un contraataque rápido.
- **Finta:** cancelar un ataque durante la preparación; cuesta estamina.
- **Esquiva:** paso lateral o hacia atrás. Rodar solo es posible con armadura ligera.
- **Patada o empujón:** rompe la guardia de quien bloquea demasiado.

### 10.5 Tres modos de asistencia (el "híbrido")

| | Asistido | Clásico (por defecto) | Maestro |
|---|---|---|---|
| Bloqueo | Se orienta solo hacia el golpe | Dirección automática, pero hay que acertar el momento | Dirección y momento manuales |
| Indicador de dirección del rival | Siempre | Solo al inicio del golpe | Ninguno |
| Fijar objetivo | Automático | Opcional | Opcional |
| Ventana de parada | Amplia | Normal | Estrecha |

### 10.6 Estamina y peso

- Atacar, bloquear, fintar y correr gastan estamina, que se recupera respirando.
- Una armadura pesada protege más, pero cansa antes y recupera la estamina más despacio. No te vuelve exageradamente lento: con las armaduras reales uno se movía bien.
- Sin estamina, los bloqueos se rompen y los ataques salen lentos.

### 10.7 Daño por zonas y armadura

**Zonas:** cabeza, cuello, torso, brazos, manos y piernas. Cada pieza equipada cubre zonas concretas y deja huecos realistas (axilas, ingles, rendija del yelmo, corvas).

**Multiplicador de daño según el tipo de golpe y la protección:**

| Golpe \ Protección | Sin armadura | Acolchado | Malla | Placas o brigantina |
|---|---|---|---|---|
| Corte | 1.00 | 0.60 | 0.25 | 0.05 |
| Estocada | 1.00 | 0.70 | 0.50 | 0.10 (0.90 en un hueco) |
| Contundente | 0.80 | 0.60 | 0.70 | 0.45 + aturdimiento |

- Las capas se combinan: manda la más fuerte y las de debajo suman un poco.
- **Media espada:** sujetas la hoja con la mano izquierda para dirigir estocadas precisas a los huecos.
- **Golpe de pomo** (*mordschlag*): tomas la espada por la hoja y golpeas con la guarda como si fuera un martillo.
- De aquí nace la estrategia: contra placas sirven el martillo, la maza o la punta en los huecos; contra malla, la estocada; contra un rival sin armadura, el filo.

Los números exactos se ajustan con pruebas y viven en archivos de datos, no en el código.

### 10.8 Reacciones e impacto

- Una pausa de impacto de unos 50 ms en los golpes fuertes y una pequeña sacudida de cámara.
- Golpe en el yelmo: zumbido en los oídos y visión borrosa por un instante.
- Tambaleo, caída o desarme según la fuerza; *ragdoll* parcial al caer.
- Chispas, sonido según el material golpeado, vibración del control y marcas en la armadura (A10).

### 10.9 Rendición y remates

- Con poca vida, el caballero queda aturdido. Puedes **rematar** (con cámara cinematográfica) o **perdonar**.
- Reglas de torneo: a primera sangre, a rendición o a muerte.
- La sangre se activa o desactiva en las opciones.

### 10.10 Primera y tercera persona

| | Primera persona | Tercera persona |
|---|---|---|
| Cámara | En la cabeza, estabilizada; ves tus brazos, piernas y arma | Sobre el hombro, con cambio de hombro |
| Realismo extra | Vista por la rendija del yelmo (opcional); visera subida o bajada | Fijar objetivo opcional |
| Comodidad | Campo de visión ajustable de 70° a 100°, balanceo reducido, sacudidas desactivables | En 2 vs 2 y 3 vs 3 la cámara se aleja para ver al grupo |

- Se cambia con `V` en cualquier momento, incluso en pleno combate.
- Las mecánicas son idénticas en ambas cámaras: ninguna da ventaja.
- Los remates usan una cámara cinematográfica (desactivable).

### 10.11 Estrategia

- **Equipamiento:** ¿placas completas, o malla para ganar estamina? ¿Arma para placas o para malla? Ves la armadura del rival antes del combate y puedes cambiar de arma entre asaltos.
- **Equipos:** combinaciones como escudo + alabarda + espada larga.
- **Órdenes rápidas a tus compañeros de IA:** "¡Ataquen a ese!", "¡Defiéndanme!", "¡Agrúpense!" y "¡Por el herido!". Son la base de las órdenes de ejército de la expansión.

---

## 11. Inteligencia artificial

### Dificultades

| Nivel | Tiempo de reacción | Fintas | Paradas | Se adapta a ti |
|---|---|---|---|---|
| Escudero | ~450 ms | Nunca | Pocas | No |
| Caballero | ~320 ms | A veces | Algunas | Un poco |
| Campeón | ~220 ms | A menudo | Muchas | Sí |
| Maestro de armas | ~150 ms | Con astucia | Casi todas | Mucho |

### Personalidades

Agresivo, defensivo, contragolpeador, fintador, bruto (armas pesadas) y paciente (escudo y espera). Cada caballero del torneo combina una dificultad y una personalidad.

### Reglas de juego limpio

- La IA no lee tus botones: reacciona a lo que **ve** (tu animación de preparación) después de su tiempo de reacción.
- Se adapta contando qué direcciones usas más y ajustando sus bloqueos.
- Comete errores a propósito, según la dificultad.

### IA de equipo (2 vs 2 y 3 vs 3)

Repartirse objetivos, flanquear, proteger al compañero herido, concentrar ataques y obedecer tus órdenes rápidas.

### Implementación

IA por utilidad (cada opción recibe un puntaje) combinada con una máquina de estados; percepción con retraso; panel de depuración que muestra lo que está "pensando" cada caballero.

### IA de ejército *(expansión)*

Formaciones (línea, muro de escudos, cuña), movimiento por campos de flujo, un "nivel de detalle" para la IA (los soldados lejanos piensan menos) y cálculo en Web Workers.

---

## 12. Modos de juego

### Demo

| Modo | Descripción |
|---|---|
| Duelo 1 vs 1 | Al mejor de 1, 3 o 5 asaltos, en la liza cercada |
| Escaramuza 2 vs 2 | Tú y un compañero de IA contra dos rivales |
| Batalla 3 vs 3 | Equipos completos en toda la arena |
| Todos contra todos | Hasta 6 caballeros; gana el último en pie |
| Torneo | 8 caballeros: cuartos de final, semifinal y final contra el Campeón de Varcastro, con heraldo, presentaciones y ceremonia en el palco |
| Entrenamiento | Tutorial con el maestro de armas, poste de práctica, maniquí que ataca en la dirección que elijas y práctica libre con hitboxes visibles |
| Galería | Modo foto, repeticiones y exportación de video |

**Reglas configurables:** número de asaltos, tiempo, daño, sangre, condición de victoria (primera sangre, rendición o muerte), armas permitidas y épocas de armadura (por ejemplo, "solo siglo XV").

### Rivales del torneo (demo)

| Caballero | Casa | Dificultad | Personalidad | Arma |
|---|---|---|---|---|
| Hugo de Brenhal | Brenhal | Escudero | Paciente | Espada de armas y escudo de cometa |
| Rodrigo el Bravo | Sin casa | Escudero | Agresivo | Maza de pestañas |
| Doña Ximena de Ardemar | Ardemar | Caballero | Fintadora | Espada larga |
| Bertrand de Verdalia | Verdalia | Caballero | Contragolpeador | Lanza |
| Don Aldric de Brenhal | Brenhal | Caballero | Defensivo | Espada y escudo triangular |
| Mosén Garcerán de Torrenegra | Torrenegra | Campeón | Bruto | Alabarda |
| Íñigo de Torrenegra | Torrenegra | Campeón | Fintador | Hacha de armas |
| **El Campeón de Varcastro** (final) | Corona | Maestro de armas | Contragolpeador | Espada larga y daga de rondel |

### Expansión

| Modo | Fase |
|---|---|
| Online: duelo y equipos | F12 |
| Rey de la arena (oleadas de rivales) | F12 |
| Batalla campal: ejército contra ejército (10 vs 10 → 50 vs 50 → 100 vs 100) | F13 |
| Asalto al portón | F13 |
| Justas a caballo | F14 |

---

## 13. Menú de inicio, interfaz y opciones

### Pantalla de título

La arena al amanecer, con niebla y en cámara lenta. Aparece el logo de LIZA DE ACERO y el texto "Presiona cualquier tecla". Esa pulsación desbloquea el audio y la pantalla completa (el navegador exige un gesto del jugador para ambas cosas).

### Menú principal

Tu caballero espera a contraluz en el túnel del rastrillo, con polvo flotando en la luz. Suena el tema principal. El menú aparece a la izquierda:

- **Combatir:** Duelo, Escaramuza 2 vs 2, Batalla 3 vs 3, Todos contra todos, Torneo
- **Armería**
- **Entrenamiento**
- **Galería**
- **Opciones**
- **Créditos**

Las transiciones son movimientos de cámara: al elegir "Armería", la cámara recorre el túnel hasta la armería, sin pantallas negras.

### Antes del combate

Elegir caballero, equipo, ambiente de la arena y reglas. Pantalla de carga con ilustraciones y consejos. Después, cinemática de entrada: el heraldo anuncia, suben los rastrillos y entran los caballeros.

### HUD

- Mínimo: vida y estamina en barras finas, contador de asaltos e indicador de dirección opcional.
- **Modo sin HUD** para la máxima inmersión: el cansancio se nota en la respiración y la visión, y las heridas en la cojera y el sonido.

### Opciones

| Sección | Ajustes |
|---|---|
| Gráficos | Calidad (Baja, Media, Alta, Ultra, Cine), escala de resolución dinámica, sombras, reflejos, niebla volumétrica, calidad de telas, densidad del público, profundidad de campo, *motion blur*, grano, campo de visión, límite de FPS |
| Audio | Volumen general, música, efectos, público y voces; sonido 3D |
| Controles | Reasignar teclas, sensibilidad, invertir el eje Y, control |
| Juego | Modo de asistencia, sangre, indicadores, cámara de remates |
| Accesibilidad | Subtítulos del heraldo, indicadores para daltonismo, reducir sacudidas, tamaño de texto |
| Idioma | Español e inglés |

### Estilo visual de la interfaz

- Elegante e histórica, pero moderna y limpia. Nada de pergaminos recargados.
- Tipografías con serifa de inspiración manuscrita para los títulos (por ejemplo, EB Garamond o Cormorant) y una sans legible para los textos pequeños; ambas gratis (licencia OFL).
- Colores: hierro, pergamino oscuro, oro apagado y rojo sangre. Iconos heráldicos y capitulares sutiles.

---

## 14. Música y sonido

### Dirección musical

Orquesta sobria con instrumentos medievales: zanfona, nyckelharpa, laúd, salterio, chirimía, gaita, tambores de marco y coro grave en latín. Épica, pero con peso; nada de fantasía heroica exagerada.

### Lista de pistas (demo)

| # | Pista | Momento | Carácter e instrumentos |
|---|---|---|---|
| 1 | "Varcastro" | Tema principal (menú) | Coro grave, chelos, zanfona, timbales lentos |
| 2 | "La Armería" | Personalización | Íntima: laúd, salterio, fuego crepitando |
| 3 | "El Rastrillo" | Entrada a la arena | Trompetas naturales, tambores, público |
| 4 | "Acero" | Combate (adaptativa) | 4 capas que se suman con la tensión |
| 5 | "Último asalto" | Asalto decisivo | Variante tensa de "Acero" |
| 6 | "Gloria" | Victoria | Remate corto + bucle |
| 7 | "Polvo" | Derrota | Remate corto y sombrío |
| 8 | "El Campeón" | Final del torneo | Tema del jefe |
| 9 | "Ceremonia" | Coronación en el palco | Solemne y triunfal |
| 10 | "Créditos" | Créditos | Reprise del tema principal |

### Música adaptativa

"Acero" está hecha de capas que entran y salen siguiendo el compás:

1. Percusión baja y bordón (siempre)
2. Cuerdas en ostinato (cuando empieza el intercambio de golpes)
3. Metales y coro (rachas de golpes, vida baja)
4. Clímax con tambores de guerra (último asalto, remate)

El motor programa los cambios con precisión de muestra, así que siempre entran a tiempo.

### Efectos de sonido

- **Choques de acero:** una matriz de arma × material golpeado × intensidad, con variaciones de tono y volumen para que nunca suene repetido.
- **Foley de armadura:** cada pieza suena según su material. Un caballero de placas suena distinto a uno de malla, y el sonido de los pasos depende de lo que lleves puesto.
- **Pasos** sobre arena, piedra, madera y charcos.
- **Dentro del yelmo:** tu respiración y el sonido exterior amortiguado.
- **Público dinámico:** capas de murmullo, vítores, abucheos, exclamaciones y aplausos que reaccionan al combate.
- **Heraldo:** anuncia a cada caballero por su nombre y su casa.
- **Ambiente:** viento, estandartes, pájaros, campanas lejanas, crepitar de antorchas.

### Técnica

Buses separados (música, efectos, público y voces); la música baja sola cuando habla el heraldo; sonido 3D con HRTF; reverberación por convolución distinta para la arena de piedra, los túneles y la armería; filtros de oclusión.

### De dónde sale el audio

| Recurso | Uso | Ojo con |
|---|---|---|
| ElevenLabs (ya lo tienes conectado) | Música, efectos y voz del heraldo | Revisar que tu plan permita uso comercial si algún día vendes el juego |
| Separación de pistas (por ejemplo, la de Higgsfield) | Sacar capas de una pista para la música adaptativa | Calidad variable; probar antes |
| Sonniss GDC Game Audio Bundle | Efectos profesionales | Gratis y libre de regalías |
| Freesound | Efectos sueltos | Cada sonido tiene su propia licencia CC |
| Grabación propia con el celular | Metal, cadenas, cuero, pasos en arena | Lo más auténtico, y gratis |
| Compositor contratado | Música final de alta calidad | Opcional, más adelante |

---

## 15. Animación

### Origen de las animaciones

1. **Prototipo:** Mixamo (gratis, es una página web) para caminar, correr y los primeros ataques.
2. **Captura propia por video:** te grabas con el celular haciendo los movimientos (con una espada de madera o un palo de escoba) y el Taller extrae el movimiento con MediaPipe Pose, dentro del navegador y sin subir el video a ningún servicio. Como alternativa hay servicios web como Rokoko Vision o DeepMotion. Claude la limpia en el editor de animación del Taller: suavizado, pies fijos en el suelo y *retargeting* al esqueleto del caballero.
3. **Paquetes comprados:** solo si incluyen archivos FBX o glTF y su licencia permite usarlos fuera de Unreal.
4. **Referencias de esgrima real:** tratados como el de Fiore dei Liberi y la tradición de Liechtenauer (Apéndice C), además de videos de esgrima histórica (HEMA).

### Sistemas

- Máquina de estados con mezclas: locomoción en 8 direcciones, con variantes para armadura ligera y pesada.
- Capas: el torso ataca mientras las piernas se mueven.
- Reacciones aditivas a los impactos.
- IK: pies bien apoyados en el suelo y las dos manos en las armas de dos manos.
- Capas procedurales: la cabeza sigue al rival, respiración, láminas que se mueven.
- *Ragdoll* parcial con Rapier para impactos y caídas.
- *Root motion* en los ataques para que el peso se sienta.
- Ajustes específicos para la primera persona, para evitar mareos.

### Clases de arma (para compartir animaciones)

| Clase | Armas |
|---|---|
| Una mano | Espada de armas, maza, martillo (con o sin escudo) |
| Dos manos | Espada larga (y el mandoble en la expansión) |
| Asta | Lanza, alabarda, hacha de armas |
| Daga | Daga de rondel |

### Lista de animaciones de la demo (aprox.)

| Grupo | Cantidad |
|---|---|
| Locomoción (caminar, correr, girar, arrancar y frenar; ligera y pesada) | ~40 |
| Ataques (5 direcciones × 4 clases × preparar, golpear y recuperar) | ~60 |
| Bloqueos, paradas, fintas y rebotes | ~30 |
| Reacciones a golpes (zona × fuerza) | ~25 |
| Caídas, derrotas y levantarse | ~12 |
| Remates en pareja | 6 |
| Saludos y gestos | 6 |
| Ceremonia, armería y vestirse | ~10 |

---

## 16. Cámara de cine: modo foto, repeticiones y video

### Modo foto

- Pausa y cámara libre.
- Lente: distancia focal de 14 a 200 mm, apertura de f/1.4 a f/22, enfoque automático o manual, exposición.
- LUTs de color, grano, viñeta y franjas de cine 2.39:1.
- Botón **"Foto fotorrealista"**: cambia a *path tracing* progresivo (con three-gpu-pathtracer) para fotos fijas de calidad casi de película. Exporta PNG de hasta 4K.

### Repeticiones

- Cada combate se graba solo (el estado del mundo, de 30 a 60 veces por segundo; ocupa poco).
- Visor con línea de tiempo, velocidad de 0.1× a 2× y cámaras libres o automáticas.

### Exportar video: "como si fuera un video"

1. Eliges la repetición y el tramo.
2. El **director automático** elige los planos (general, primer plano, sobre el hombro, cámara lenta en los golpes clave). También puedes colocar cámaras a mano.
3. El juego renderiza cada cuadro fuera de tiempo real: calidad máxima, de 16 a 64 muestras por cuadro y *motion blur* real (obturador a 180°).
4. Lo codifica a MP4 con WebCodecs: 1080p, 1440p o 4K, a 24, 30 o 60 fps.

Tiempo estimado en tu MacBook Air: un clip de 30 segundos a 24 fps (720 cuadros) tarda entre 10 y 40 minutos, según la calidad. Con este sistema se hará el tráiler de la demo.

---

## 17. Arquitectura del código

### Carpetas

```
knight/
├── plan.md                  ← este documento
├── README.md                ← portada del repositorio en GitHub
├── game/                    ← el juego (Vite + TypeScript)
│   ├── src/
│   │   ├── core/            bucle de juego, tiempo fijo, entidades, eventos, entrada, ajustes, guardado
│   │   ├── render/          renderer, post-procesado, materiales TSL, calidad, sondas
│   │   ├── world/           arena, ambientes, clima, público
│   │   ├── characters/      ensamblado del caballero, ranuras, personalización, telas
│   │   ├── combat/          ataques, defensa, estamina, impactos, daño, armas
│   │   ├── animation/       estados, mezclas, IK, capas procedurales, ragdoll
│   │   ├── ai/              IA de duelo, de equipo y (después) de ejército
│   │   ├── modes/           duelo, equipos, torneo, entrenamiento, reglas
│   │   ├── camera/          primera, tercera, cinematográfica, foto, repetición
│   │   ├── audio/           motor, música adaptativa, efectos, reverberación, público, heraldo
│   │   ├── ui/              Svelte: menús, armería, HUD, opciones, cargas
│   │   ├── replay/          grabación, reproducción, exportación de video
│   │   ├── net/             (vacío al inicio) interfaces para el online
│   │   └── data/            armas, piezas de armadura, casas, heráldica, reglas
│   ├── taller/              el Taller: herramientas de creación (solo en desarrollo, se abre en /taller)
│   │   ├── geometria/       superficies, rebordes, remaches, correas, bisagras, estrías, escultura
│   │   ├── armaduras/       la receta de cada pieza: código + parámetros + semilla
│   │   ├── armas/           hojas (tipología de Oakeshott), guardas, pomos, astas y cabezas
│   │   ├── arena/           kit modular procedural de la arena
│   │   ├── cuerpos/         MakeHuman: malla base, morphs, rostros, esqueleto
│   │   ├── texturas/        texturas procedurales en la GPU
│   │   ├── horneado/        normales, oclusión, curvatura; lightmaps y sondas (path tracer WebGPU)
│   │   ├── animacion/       captura con MediaPipe, limpieza, retargeting, VAT del público
│   │   ├── inspeccion/      sala de inspección y miniaturas
│   │   └── exportar/        glTF, Meshopt, KTX2, niveles de detalle y validación
│   ├── public/assets/       .glb, .ktx2, audio (resultados del Taller y descargas CC0)
│   └── tests/               Vitest y Playwright (con Brave)
├── tools/                   Node: plugin "guardar" de Vite y trabajos nocturnos con Playwright (horneados, video)
├── art/                     referencias y concept art (los videos de captura no se suben a GitHub)
└── docs/                    guía de estilo, licencias.md, rendimiento.md, notas de diseño
```

### Principios

1. **Simulación separada del dibujo.** La lógica corre a 60 pasos fijos por segundo y el dibujo interpola entre ellos. Esto hace posibles las repeticiones exactas y prepara el online.
2. **Todo pasa por "comandos".** El jugador, la IA y (en el futuro) la red producen el mismo tipo de órdenes. Por eso añadir el online no obliga a reescribir el combate.
3. **Datos fuera del código.** Armas, piezas, casas y reglas viven en archivos de datos, así que el juego se equilibra sin programar.
4. **Bus de eventos.** "Golpe", "parada" o "caída" avisan al audio, al público, a la cámara y a la interfaz sin que estos sistemas dependan unos de otros.
5. **Herramientas de depuración desde el día 1:** FPS y milisegundos de CPU y GPU, hitboxes y trayectorias de armas, panel de la IA, cámara libre, cámara lenta y paneles para ajustar materiales y luces en vivo.
6. **Pruebas automáticas:** fórmulas de daño y estamina con Vitest; con Playwright, que el juego cargue, el menú responda, un combate arranque y no haya errores en la consola.
7. **Optimizado desde el principio.** Presupuestos de rendimiento, descarga y disco vigilados por pruebas automáticas (sección 18).
8. **Arte reproducible.** Cada pieza sale de su receta (código + parámetros + semilla). Los `.glb` y las texturas son resultados que el Taller puede regenerar en cualquier momento.

---

## 18. Rendimiento, optimización y espacio en disco

**Regla:** el juego se optimiza desde el primer día, no al final. Cada límite de esta sección lo vigila una prueba automática, y ningún cambio entra si se pasa de alguno.

### Objetivos

| Ajuste | Resolución interna | FPS objetivo | Para qué |
|---|---|---|---|
| Media (WebGL2) | 900p dinámica | 60 | Navegadores sin WebGPU |
| Alta | 1080p dinámica | 60 en duelo, 45–60 en 3 vs 3 | **El objetivo principal en tu Mac** |
| Ultra | 1440p | 60 | PCs potentes |
| Cine | Nativa | 30 | Capturas y PCs potentes |
| Batería | 720p | 30 | Jugar sin cargador |

### Presupuestos del juego (se afinan en la fase F2)

| Recurso | Límite |
|---|---|
| Triángulos visibles | ~3 millones |
| Caballero | ~200,000 triángulos de cerca, ~60,000 a media distancia, ~15,000 lejos (hasta 1 millón en la sala de inspección) |
| Llamadas de dibujo | Menos de 800 |
| Tiempo por cuadro | 16.6 ms en Alta (60 FPS), sin picos de más de 33 ms en combate |
| Memoria de texturas | ~1.5 GB |
| Memoria total de la pestaña | Menos de 3 GB |
| Telas simuladas | 1 por caballero (6 en total) |
| Descarga hasta el menú | Menos de 80 MB (antes 150 MB) |
| Demo completa (en caché del navegador) | Menos de 500 MB (antes de 0.6 a 1 GB) |
| Carga hasta el menú | Menos de 10 s la primera vez con buena conexión; menos de 3 s las siguientes |

### Tácticas

- **Lo de siempre:** resolución dinámica, niveles de detalle, instancias para el público, texturas KTX2, física e IA en *workers*, shaders precompilados durante la carga (sin tirones), pausa automática al cambiar de pestaña y carga por partes (solo el ambiente y las armaduras que se usan).
- **Generación en el dispositivo:** como el arte es código, las piezas sencillas (remaches, anillos de malla, correas, hojas de armas, gradas repetidas) se pueden generar al cargar en vez de descargarse. Se decide pieza por pieza, midiendo el tiempo de carga contra el tamaño de descarga.
- **Caché del navegador ordenada:** al actualizar la demo se borran las versiones viejas. En Opciones se ve cuánto ocupa el juego y se puede borrar.

### Vigilancia automática

- **Prueba de rendimiento** con Playwright y Brave: una escena de combate después de un calentamiento. Mide FPS medio, FPS del peor 1 %, milisegundos de GPU, memoria y llamadas de dibujo.
- **Prueba de tamaño:** cuenta lo que se descarga hasta el menú y para la demo completa.
- Los resultados se guardan en `docs/rendimiento.md`, para ver la evolución fase a fase.

### Espacio en disco de tu Mac

Tienes unos 106 GB libres y la idea es no llenarlos.

| Límite | Valor |
|---|---|
| Carpeta del proyecto completa | Menos de 10 GB |
| Espacio libre que siempre debe quedar en la Mac | Más de 80 GB |

Cómo se logra:

- **Sin Git LFS:** así cada archivo pesado no se guarda dos veces.
- **Lo descargable, una sola vez:** HDRI y texturas CC0 se descargan con un script, a la resolución que se usa y no en los originales de 16K.
- **Lo regenerable no se acumula:** los archivos intermedios del Taller y de los horneados se borran al terminar; solo queda la versión final comprimida.
- **Videos de captura:** se borran (o los guardas tú fuera del proyecto) después de extraer el movimiento. Nunca se suben a GitHub.
- **Playwright usa Brave:** no descarga sus propios navegadores, que ocuparían cientos de MB.
- **Avisos:**
  - `npm run espacio` avisa si la carpeta pasa de 10 GB o si a la Mac le quedan menos de 80 GB.
  - `npm run limpiar` libera todo lo regenerable.
- **Videos del modo cine:** 30 segundos en 4K ocupan cientos de MB, así que se guardan en la carpeta que tú elijas.

### Cuidado con tu equipo

- La MacBook Air no tiene ventilador y en sesiones largas baja su rendimiento. Todas las pruebas de FPS se hacen después de 20 minutos de juego, no al arrancar.
- 16 GB de RAM alcanzan para el juego, el Taller y el editor de código. Los horneados largos conviene lanzarlos de noche, con lo demás cerrado.

---

## 19. Hoja de ruta

Recalculada el 15 de diciembre de 2026. Las semanas suponen **unas 20 horas tuyas por semana** dirigiendo, revisando y probando. Claude programa durante esas sesiones y también en tareas largas que dejas corriendo. Son estimaciones: se recalculan al terminar cada fase.

### Por qué ya no son 12 meses (y por qué tampoco son 2 semanas)

La versión 1.0 del plan ya contaba con Claude Code, pero usaba un ritmo conservador, de estudio independiente tradicional. Con el ritmo real de trabajo con IA:

- **Lo que la IA acelera mucho:** todo el código (juego, Taller, shaders, interfaz y pruebas). Lo que antes eran semanas ahora son días.
- **Lo que no se acelera:**
  - Tus revisiones y decisiones de arte.
  - Las sesiones de juego para afinar el combate.
  - La captura de movimiento.
  - El tiempo de cómputo: los horneados de luz y la exportación de video tardan horas en la Air.
  - Las pruebas con otras personas.
- **Lo que suma trabajo:** sin Blender hay que construir el Taller (sección 4), repartido entre F2 y F4. A cambio, todo el arte queda en código: se ajusta con controles deslizantes y se regenera cuando haga falta.

**Resultado:** unas 20 semanas de trabajo más 2 de margen, es decir, **unos 5 meses a 20 h por semana**. A 40 h por semana serían unos 3 meses; no es la mitad exacta porque los horneados y las pruebas con personas tardan lo mismo.

**Para ir más rápido:** recortar el alcance. Con 3 armaduras en vez de 5 y 3 ambientes en vez de 5 se ahorran unas 3 o 4 semanas.

**Primera medición real:** F0 y F1 se intentan en una o dos sesiones intensas. Con la velocidad real que salga se recalcula todo el calendario; si vamos más rápido de lo previsto, se acorta.

### Vista general

| Semana | Fase principal | Armaduras (en paralelo) | Lo que se puede ver o jugar |
|---|---|---|---|
| 1 | F0 Preparación · inicio de F1 | — | Esfera de acero pulido en Brave; primeros maniquíes |
| 2 | F1 Combate en gris | — | Dos maniquíes peleando en primera y tercera persona |
| 3–5 | F2 Prueba de realismo y Taller | A1 Taller · bacinete de prueba | Un yelmo que parece real en un rincón de la arena |
| 6–7 | F3 Personaje y animación | A1 (entregable) · A2 Normando | Un caballero de malla que camina, corre y pelea |
| 8–10 | F4 Arena | A2 (cierre) · A9 Escudos · A4 Brigantina | El coliseo con 5 ambientes y público |
| 11–12 | F5 Armería | A4 (cierre) · A5 Milanés | Personalizar al caballero y llevarlo a un duelo |
| 13 | F6 Armas y daño | A6 Gótico | 8 armas; el daño depende de la armadura |
| 14–15 | F7 IA y modos | A6 (cierre) · A10 Daño | Duelos, equipos y torneo contra la IA |
| 16 | F8 Menú e interfaz | A11 Yelmo por dentro · A9 (editor completo) | Menú 3D y opciones completas |
| 17 | F9 Música y sonido | A7 Campeón (inicio) | El combate se entiende con los ojos cerrados |
| 18–19 | F10 Cine | A7 Campeón | Modo foto, repeticiones, video y jefe final |
| 20–21 | F11 Optimización y pruebas | A12 Pulido | Demo casi terminada |
| 22 | Margen para imprevistos | | **Demo 1.0** |

Si empezamos en la segunda quincena de diciembre de 2026, la Demo 1.0 estaría lista hacia mayo de 2027.

### Cómo leer cada fase

- **(C)** lo hace Claude · **(T)** lo haces tú · **(C+T)** juntos.
- **Depende de:** qué tiene que estar listo antes.
- **Listo cuando:** la condición para dar la fase por terminada. Si no se cumple, no se avanza.
- **Riesgo y plan B:** lo que puede salir mal y qué hacemos entonces.

### Detalle de cada fase

#### F0 — Preparación · semana 1 · 2 a 3 días

**Objetivo:** dejar listos el equipo, el repositorio y una primera escena que demuestre que WebGPU rinde en tu Mac.
**Depende de:** nada.

**Equipo** (verificado el 15 de diciembre de 2026)
- [x] Node.js v24.13.0 y npm 11.6.2
- [x] Git 2.54.0
- [x] Playwright 1.59.1, instalado de forma global. Usa Brave, así que no hace falta descargar sus navegadores
- [x] Brave 1.101.63 (Chromium 159), con WebGPU funcionando sobre la GPU del M4 (Metal 3); probado también desde Playwright
- [x] Safari 27.3, para las pruebas en WebKit
- [x] Homebrew 7.0.21, para instalar lo que falte
- [x] Espacio en disco: 106 GB libres
- [x] Llave SSH de tu Mac conectada a GitHub
- [x] Repositorio en GitHub: https://github.com/Kaabiee/knight
- [x] Git LFS: ya no hace falta (sección 18, "Espacio en disco")
- [x] (T) Desactivar los Shields de Brave para `localhost` (ver sección 4, "Navegadores"). Hecho el 15 de diciembre de 2026; se comprueba en `localhost:5173/taller/shields.html`

**Repositorio y proyecto**
- [x] (C) Repositorio local con `.gitignore` inicial, conectado a GitHub por SSH; primer envío con el plan
- [x] (C) Ampliar el `.gitignore` cuando exista el proyecto: fuera lo regenerable, lo descargable y los videos de captura
- [x] (C) Estructura de carpetas de la sección 17
- [x] (C) Proyecto Vite + TypeScript estricto + Three.js (`WebGPURenderer`) + Rapier + Svelte, con la versión de Three.js fijada
- [x] (C) Plugin de Vite "guardar": permite que el Taller escriba archivos en el proyecto
- [x] (C) Playwright configurado con Brave y Vitest, con una primera prueba de cada uno
- [x] (C) Comandos `npm run dev`, `npm test` y `npm run build`
- [x] (C) Comandos `npm run espacio` (informe de espacio en disco) y `npm run limpiar` (borra cachés e intermedios)
- [x] (C) Prueba de presupuestos: falla si se pasa algún límite de rendimiento, descarga o memoria (sección 18)

**Escena de prueba**
- [x] (C) Esfera de acero pulido sobre un suelo, iluminada con un HDRI de Poly Haven, con tonemapping y exposición
- [x] (C) Panel de depuración: FPS, milisegundos de CPU y GPU, memoria, llamadas de dibujo y triángulos
- [x] (C) Cambio automático a WebGL2 cuando no hay WebGPU
- [x] (C) Medición automática con Playwright: 60 segundos de escena; FPS medio y del peor 1 % guardados en `docs/rendimiento.md`

**Referencias**
- [ ] (T) Juntar de 20 a 30 fotos de armaduras que te encanten en `art/referencias/` (museos del Apéndice C)
- [ ] (C) Ordenarlas por época y pieza, y armar una hoja de referencias por armadura

**Entregable:** la escena de prueba abierta en Brave, con el panel de depuración y un primer informe de FPS.
**Estado (15 de diciembre de 2026):** hecho por Claude en una sesión. Brave: 60 FPS medios, 56 en el peor 1 %, GPU 4.9 ms (`docs/rendimiento.md`). `npm test` pasa. Falta: tu prueba en Safari (abrir `localhost:5173/?escena=prueba&stats` y mirar el panel) y las fotos de referencia.
**Listo cuando:** la escena corre a 60 FPS en Brave y en Safari con WebGPU, `npm test` pasa y todo está subido a GitHub.
**Lo que pruebas tú:** abrir la escena, mover la cámara y confirmar que se ve fluida.

#### F1 — Prototipo de combate en gris · semanas 1–2 · unas 1.5 semanas

*Lo divertido primero: si pelear con cápsulas grises no engancha, ningún gráfico lo va a arreglar.*

**Objetivo:** comprobar que el combate es divertido y legible antes de invertir en arte.
**Depende de:** F0.

**Núcleo**
- [x] (C) Bucle de simulación a 60 pasos fijos por segundo, con el dibujo interpolado
- [x] (C) Sistema de comandos: el jugador, la IA y (en el futuro) la red producen las mismas órdenes
- [x] (C) Bus de eventos: golpe, parada, caída, etc.
- [x] (C) Entrada: teclado, mouse con Pointer Lock y control (Gamepad API); teclas reasignables desde un archivo de datos
- [x] (C) Armas, estamina y reglas en archivos de datos (JSON), no en el código

**Movimiento y cámara**
- [x] (C) Controlador de personaje de Rapier: caminar, correr, esquivar y chocar con las vallas
- [x] (C) Primera persona (cabeza estabilizada) y tercera persona (sobre el hombro, con cambio de hombro); se cambia al instante con `V`
- [x] (C) Fijar objetivo opcional

**Combate**
- [x] (C) Ataques en 4 direcciones más la estocada, con preparación, golpe y recuperación; encadenamiento
- [x] (C) Bloqueo, parada (con ventana de tiempo), finta y patada
- [x] (C) Estamina: gasto y recuperación
- [x] (C) Detección de impactos rastreando varios puntos de la hoja, con subpasos
- [x] (C) Daño por zonas con la matriz provisional de la sección 10.7
- [x] (C) Los 3 modos de asistencia: Asistido, Clásico y Maestro
- [x] (C) Pausa de impacto y pequeña sacudida de cámara
- [x] (C) Sonidos provisionales de golpe y bloqueo (sin sonido, el combate se lee peor)
- [x] (C) HUD provisional: vida, estamina e indicador de dirección

**IA, repeticiones y depuración**
- [x] (C) IA básica de duelo con percepción retrasada: reacciona a lo que ve, no a tus botones
- [x] (C) Grabar el combate (comandos + semilla) y reproducirlo idéntico
- [x] (C) Herramientas: hitboxes y trayectorias visibles, cámara lenta, cámara libre y panel de la IA

**Pruebas**
- [x] (C) Vitest: daño, estamina, ventanas de parada y que las repeticiones salgan idénticas
- [x] (C) Playwright: un duelo completo de IA contra IA sin errores en la consola
- [ ] (T) Sesiones cortas de juego, anotando lo que se siente mal
- [ ] (C) Ajustar tiempos y valores según tus notas

**Entregable:** un duelo jugable entre maniquíes, con repetición.
**Estado (15 de diciembre de 2026):** todo lo de Claude está hecho, en la misma sesión que F0: 25 pruebas de Vitest (daño, estamina, paradas, repeticiones idénticas) y 4 de Playwright (incluido un duelo completo de IA contra IA). Duelo en gris: 60 FPS, 58 llamadas de dibujo. Falta lo tuyo: jugar 10 duelos y anotar lo que se sienta mal; con eso se ajustan los tiempos (`game/src/data/*.json`).
**Listo cuando:** 10 duelos seguidos se sienten justos y legibles en las dos cámaras, y una repetición reproduce el combate exactamente.
**Riesgo y plan B:** que se sienta "flotante" o confuso. Se alargan las preparaciones, se exagera la anticipación visual y se ajustan las ventanas de parada antes de pasar a F2.

#### F2 — Prueba de realismo y Taller base · semanas 3–5 · unas 2.5 semanas

*Se validan el "look" y el método de crear arte sin Blender antes de producir en serie. Es la fase más importante y la más arriesgada.*

**Objetivo:** demostrar que una pieza hecha en el Taller se ve como una armadura real en la arena.
**Depende de:** F0. F1 puede seguir en paralelo.

**Pipeline de render**
- [x] (C) Exposición física (valores de cámara reales), tonemapping y gestión de color *(AgX; exposición en EV y focal/apertura reales en el modo foto)*
- [ ] (C) Sombras suaves del sol en cascadas y luz del cielo a partir del HDRI *(la luz del cielo sale del HDRI; las cascadas quedan para F4, con la arena entera)*
- [x] (C) Post-procesado: TRAA, GTAO, SSR (en Ultra), bloom, DOF, grano y gradación de color
- [ ] (C) *Motion blur*, LUT y SSR sin destellos en Alta (pendiente para F10–F11)
- [x] (C) Material maestro de armadura en TSL: acero (anisotropía, y *clearcoat* para la capa de aceite), latón, cuero y tela (*sheen*); parámetros de desgaste, suciedad y humedad
- [x] (C) Primeros presets de calidad: Media y Alta *(y Ultra)*

**El Taller, núcleo (fase A1)**
- [x] (C) Página `/taller` con escena de trabajo, controles deslizantes para cada parámetro y vista previa en vivo
- [x] (C) Biblioteca de geometría procedural:
  - Superficies: revolución, barridos, parches y grosor.
  - Bordes: rebordes enrollados, biseles y perforaciones.
  - Herrajes: remaches instanciados, correas, hebillas y bisagras.
- [x] (C) Variación controlada por semilla: abolladuras, marcas de martillo y asimetría
- [x] (C) Pincel de escultura básico (hundir, levantar y suavizar) para retoques a mano *(Alt + clic; las pinceladas se guardan en la receta)*
- [ ] (C) Despliegue de UV con xatlas (WebAssembly) *(no hace falta por ahora: las recetas generan sus propias UV y los materiales son procedurales)*
- [x] (C) Horneado de oclusión y curvatura *(por vértice, con rayos de three-mesh-bvh; las piezas tienen tanta resolución que no hace falta una textura aparte. Normales y grosor horneados a textura, cuando una pieza lo necesite)*
- [x] (C) Texturas procedurales en la GPU:
  - Acero: base, marcas de forja, pulido direccional y microrrayones.
  - Desgaste: pátina, óxido en las juntas, aceite y suciedad en los huecos.
- [x] (C) Exportación a glTF con Meshopt, guardada en el proyecto *(sin KTX2: no hay texturas, el material se recrea en TSL al cargar)*
- [x] (C) Sala de inspección: plataforma giratoria, varios HDRI, cámara macro, vista de malla y estadísticas

**Pieza de prueba: bacinete con visera de cara de perro**
- [ ] (T) Elegir de 3 a 5 fotos de museo de bacinetes como modelo
- [x] (C) Primera versión hecha con el Taller
- [ ] (C+T) Rondas de revisión junto a las fotos de museo hasta pasar la prueba de los 30 cm (sección 8.2)
- [x] (C) Visera con bisagra que sube y baja

**Un rincón de la arena**
- [x] (C) Un tramo de muro con arco y suelo de arena *(materiales procedurales en vez de escaneados: así no se descarga nada)*
- [ ] (C) *Path tracer* en WebGPU para hornear *lightmaps* y sondas de irradiancia; horneado del rincón al atardecer *(movido a F4: rinde más con la arena entera)*
- [ ] (C) Horneado nocturno con Playwright (Brave sin ventana), en pasadas que se pueden reanudar si se cortan *(F4, con el path tracer)*
- [ ] (C) Sonda de reflexión con corrección de paralaje *(F4)*

**Modo foto y medición**
- [x] (C) Modo foto básico: cámara libre, distancia focal, apertura, exposición y exportación a PNG
- [x] (C) Medir en la Air después de 20 minutos de uso y fijar los presupuestos definitivos de la sección 18 *(duelo tras 20 min: 60 FPS, GPU de 8.5 a 11.8 ms por el calor; se mantienen los presupuestos y queda un margen de unos 5 ms por cuadro para F4–F7)*

**Entregable:** una imagen y un clip de 10 segundos del yelmo en la arena al atardecer.
**Estado (16 de diciembre de 2026):** lo de Claude está hecho salvo lo que va marcado para F4 y F10–F11. Foto en `art/entregas/`; el clip de 10 s se queda en tu Mac (los videos no se suben). Rincón en Alta: 57 FPS de media, con bajones al 24 en el peor 1 %; falta un nivel de detalle para el yelmo (tiene 320 000 triángulos, pensados para la sala de inspección). Falta lo tuyo: elegir fotos de museo y hacer conmigo las rondas de revisión del bacinete hasta pasar la prueba de los 30 cm.
**Listo cuando:** puesto junto a la foto de un bacinete real de museo, se sostiene, y el rincón corre a 60 FPS en calidad Alta.
**Riesgo y plan B:** que el modelado por código no alcance la calidad de museo. Opciones:
- Partir de una base 3D generada con IA (con la licencia revisada) y refinarla en el Taller.
- Simplificar la geometría y apoyarse más en los mapas horneados.

#### F3 — Personaje y animación base · semanas 6–7 · unas 2 semanas

**Objetivo:** un caballero humano que se mueve con peso en las dos cámaras.
**Depende de:** F1 (combate) y F2 (material y Taller).

**Cuerpo**
- [x] (C) Cuerpo base *(cambio: generado por código, con esqueleto y pieles, en vez de MakeHuman; ver la nota de abajo)*
- [x] (C) Controles para los dos tipos de cuerpo, la complexión y la altura *(en `/taller/captura.html`)*
- [ ] (T) ~~Subir una vez la malla base a Mixamo~~ *(ya no hace falta: el esqueleto se genera con el cuerpo)*
- [x] (C) Pasar el esqueleto y los pesos a todas las variantes de cuerpo; todas comparten la misma malla, así que se transfieren solos
- [ ] (C) Ocultar las partes del cuerpo que tapa la armadura *(en F5 se omiten la cara y el pelo bajo yelmos cerrados; el resto del cuerpo, pendiente)*

**Animación**
- [x] (C) Animaciones de prototipo *(cambio: procedurales, calculadas a partir del estado del combate, sin Mixamo)*
- [x] (C) *Retargeting* al esqueleto del caballero en el Taller *(de las capturas de MediaPipe)*
- [x] (C) Locomoción en 8 direcciones con mezclas según la velocidad *(las variantes por peso de la armadura, pendientes)*
- [x] (C) Capas: el torso ataca mientras las piernas se mueven; reacciones aditivas a los golpes
- [x] (C) IK de pies y de las dos manos en las armas de dos manos
- [x] (C) Capas procedurales: la cabeza sigue al rival y se nota la respiración
- [ ] (C) *Root motion* en los ataques *(la simulación sigue mandando en la posición; se revisa con las capturas reales)*
- [x] (C) Sincronizar las animaciones con los tiempos del combate de F1 (preparación, golpe y recuperación)

**Captura por video, en el navegador**
- [x] (C) Herramienta de captura en el Taller con MediaPipe Pose: carga un video y extrae el movimiento en 3D
- [x] (C) Editor de limpieza: suavizado, pies fijos en el suelo, recorte y bucles
- [x] (C) Guion de la primera sesión (`docs/guion-captura.md`)
- [ ] (T) Grabarte con el celular haciendo de 5 a 10 movimientos

**Primera persona y física**
- [x] (C) Cuerpo completo visible en primera persona, con ajustes contra el mareo
- [x] (C) *Ragdoll* parcial con Rapier en las caídas *(en un mundo de física aparte, solo visual: no afecta a las repeticiones)*

**Armaduras (A1 → A2)**
- [x] (C) Gambesón, almófar y guantes de cuero (entregable de A1) en el caballero que camina
- [x] (C) Primeras piezas de A2: loriga, calzas de malla y yelmo nasal

**Entregable:** un caballero con gambesón y malla que camina, corre y pelea en el duelo de F1.
**Estado (16 de diciembre de 2026):** hecho por la parte de Claude, con un cambio de método: el cuerpo, el esqueleto y las animaciones se generan con código, sin MakeHuman ni Mixamo. Así no dependes de cuentas externas y no hay problema de licencias con el repositorio público. MakeHuman o Mixamo pueden volver si hace falta más calidad. El duelo con dos caballeros corre a 60 FPS (GPU 8.5 ms). Pendiente: ocultar lo que tapa la armadura, *root motion*, variantes por peso y comprobar que nada atraviesa el cuerpo en 20 animaciones (eso, con tus capturas reales). Falta lo tuyo: grabar la primera sesión siguiendo el guion.
**Listo cuando:** el caballero con armadura A1/A2 se mueve con peso en las dos cámaras y nada atraviesa el cuerpo en 20 animaciones de prueba.
**Riesgo y plan B:** que la captura por video salga con ruido. Se limpia más, se usa Mixamo para lo que no salga bien y se refuerzan las capas procedurales.

#### F4 — La arena · semanas 8–10 · unas 3 semanas

**Objetivo:** la Gran Liza de Varcastro completa, con 5 ambientes y público.
**Depende de:** F2 (render y horneado).

**Estructura**
- [x] (C) *Blockout* gris con las medidas de la sección 6 y pruebas de cámara *(se pasó directo a la geometría final con esas medidas: elipse de 56 × 36 m; vistas en `?escena=arena&vista=…`)*
- [ ] (T) Aprobar las proporciones y las cámaras
- [x] (C) Kit modular procedural *(cambio: en código, `world/arena.ts`, barriendo perfiles alrededor de la elipse; sin interfaz en el Taller)*:
  - Estructura: arcos, gradas romanas, galerías de madera, vigas y toldos.
  - Lugares clave: palco real, rastrillos y túneles.
- [x] (C) Sector derrumbado, reparado con andamios y vigas
- [x] (C) Materiales de travertino, ladrillo, madera, arena y lona *(cambio: procedurales en TSL, sin texturas; Poly Haven no respondía y así no pesan nada)*
- [ ] (C) Niveles de detalle e instancias para todo el kit *(instancias hechas: braseros, escudos, público en una llamada; faltan los niveles de detalle)*
- [x] (C) Fondo exterior: cielo (HDRI o cielo procedural) y silueta de colinas y torres en el horizonte *(falta el matte painting)* · (T) aprobar el concept art (generado con IA)

**Luz y atmósfera**
- [ ] (C) Hornear los 5 ambientes, uno por noche, con el *path tracer* *(por ahora los 5 ambientes son dinámicos: cielo, sol, niebla y oclusión horneada en los vértices; el path tracer queda pendiente)*
- [x] (C) Sol dinámico para las sombras de los personajes, coherente con cada ambiente
- [ ] (C) Sondas de reflexión por zona *(hay una global: el cielo de cada ambiente en un cubemap)*
- [x] (C) Niebla, polvo, brasas y partículas *(niebla exponencial, no volumétrica)*
- [x] (C) Antorchas y braseros con fuego animado y luz que parpadea (ambiente de noche)

**Suelo y detalles**
- [x] (C) Huellas dinámicas *(las marcas de arrastre, pendientes)*
- [x] (C) Estandartes y toldos con viento *(en el shader; la tela simulada de las banderas cercanas, pendiente)*
- [ ] (C) Vallas de la liza que cambian según el modo

**Clima**
- [x] (C) Lluvia: gotas, charcos con reflejos, acero mojado (parámetro de humedad del material) y barro

**Público**
- [x] (C) Público con variaciones de ropa y color *(cambio: figuras procedurales con tintes de época, unas 4700 en una sola llamada de dibujo, sin MakeHuman)*
- [x] (C) Animaciones del público *(cambio: animación por vértices en la GPU con TSL en lugar de VAT; mismo coste, sin texturas)*
- [ ] (C) Los 3 niveles de detalle: personajes completos, instancias e impostores *(por ahora un solo nivel, de unos 130 triángulos por espectador)*
- [x] (C) Reacciones conectadas al bus de eventos *(golpes, paradas, caídas y final del combate; con murmullo sonoro)*
- [x] (C) El rey y los nobles en el palco

**Armaduras en paralelo:** cierre de A2; escudos de cometa, triangular y broquel (A9); A4 Brigantina.

**Entregable:** la arena completa en los 5 ambientes.
**Estado (16 de diciembre de 2026):** hecho por la parte de Claude, con cambios de método: geometría, materiales, público y cielo son procedurales (nada que descargar) y los 5 ambientes son dinámicos en vez de horneados. La arena con 6 caballeros y público corre a 60 FPS (GPU de 11 a 14 ms, unas 400 llamadas, 1,7 M triángulos). Pendiente: path tracer y horneado nocturno, sondas por zona, niveles de detalle e impostores, tela simulada, marcas de arrastre, matte painting y vallas por modo (F7). Falta lo tuyo: aprobar proporciones, cámaras y el concept art.
**Listo cuando:** los 5 ambientes alcanzan los FPS objetivo con 6 caballeros en la arena.
**Riesgo y plan B:** que un horneado no quepa en una noche. Se hornea por zonas y con menos muestras más eliminación de ruido.

#### F5 — Armería y personalización · semanas 11–12 · unas 2 semanas

**Objetivo:** que puedas crear un caballero único en menos de 5 minutos y llevarlo a un duelo.
**Depende de:** F3 (cuerpo) y F4 (túneles).

**Escena**
- [x] (C) Sala de la Armería: antorchas, mesa de trabajo, soportes y el caballero girando en el centro
- [ ] (C) Transición de cámara desde el túnel del rastrillo *(pendiente: ahora se entra desde el menú)*

**Sistema de ranuras**
- [x] (C) Las 16 ranuras, cada pieza con su ficha de datos: ranura, época, cobertura, peso, ruido, compatibilidades y partes del cuerpo que oculta *(`data/piezas.json`, 55 piezas; los sonidos por pieza llegan con el audio de F8)*
- [x] (C) Reglas de compatibilidad de la sección 7 y prueba automática de *clipping* *(capas apiladas por grosor; la prueba recorre 5184 combinaciones)*
- [x] (C) Cambiar una pieza en menos de 100 ms *(de 6 a 18 ms en el navegador)*
- [ ] (C) Miniaturas de cada pieza renderizadas solas *(pendiente: la lista usa nombres y época)*

**Interfaz**
- [x] (C) Ranuras, acabados, colores de tela (tintes históricos) y desgaste (de nuevo a herrumbroso)
- [x] (C) Datos honestos: protección por zona, peso, movilidad, gasto de estamina, campo de visión y ruido *(calculados con las mismas fórmulas del combate)*
- [x] (C) Caballeros prediseñados como punto de partida *(7)*

**Heráldica (primera versión)**
- [x] (C) Campo, particiones, piezas honorables, unas 20 figuras (40 al completar A9), esmaltes y metales *(21 figuras, 7 particiones, 10 piezas, modo heraldista)*
- [x] (C) Generación en SVG convertida en textura, con la pintura envejecida encima
- [x] (C) Aplicación al escudo y a la sobreveste *(y a estandartes y escudos de la arena)*
- [x] (C) Las 4 casas como plantillas

**Rostro**
- [x] (C) De 8 a 12 rostros base con morphs (mandíbula, nariz, cejas), tono de piel, edad y cicatrices *(12 bases procedurales)*
- [x] (C) Cabello y barba

**Guardado**
- [x] (C) Hasta 12 caballeros guardados en IndexedDB
- [x] (C) Carta del caballero: PNG con los datos dentro, para exportar e importar *(bloque iTXt en UTF-8; también se importa arrastrándola)*

**Rendimiento**
- [x] (C) Fusión de piezas *(cambio: el caballero se genera ya fundido, una malla con pieles y una llamada por material)*

**Armaduras en paralelo:** cierre de A4; A5 Milanés.

**Entregable:** la Armería completa conectada al duelo.
**Estado (16 de diciembre de 2026):** hecho por la parte de Claude. Todas las piezas se generan por código sobre el cuerpo (sin modelos externos salvo el bacinete del Taller), y el duelo usa la armadura calculada a partir del equipo. Las piezas son de calidad de prototipo, no de museo: A4 y A5 tienen ya su versión procedural, a pulir en el Taller. Pendiente: transición desde el túnel, miniaturas, sonidos por pieza y un nivel de detalle para el bacinete del Taller (320 000 triángulos). Falta lo tuyo: crear tu caballero y decirme qué piezas desentonan.
**Listo cuando:** creas un caballero único en menos de 5 minutos, lo guardas, lo exportas como carta y lo llevas a un duelo.
**Riesgo y plan B:** demasiadas combinaciones que se atraviesan. Se endurecen las reglas de compatibilidad y la prueba automática recorre todas las combinaciones de cada ranura.

#### F6 — Armas y sistema de daño · semana 13 · 1 a 1.5 semanas

**Objetivo:** que cada arma se sienta distinta y que la armadura importe según el tipo de golpe.
**Depende de:** F3 (animación) y F5 (fichas de armadura).

**Armas**
- [x] (C) Generador de armas en el Taller: hojas con perfiles de la tipología de Oakeshott, guardas, empuñaduras, pomos, astas y cabezas
- [x] (C) Las 8 armas de la demo con la escala y el peso reales
- [x] (C) Personalización básica: hoja, guarda, pomo y acabados
- [x] (C) Vaina en la cadera
- [x] (C) Animaciones por clase de arma: una mano, dos manos, asta y daga

**Daño**
- [x] (C) Matriz definitiva por tipo de golpe y protección, en archivos de datos
- [x] (C) Huecos de la armadura: axilas, ingles, rendija del yelmo y corvas
- [x] (C) Media espada y golpe de pomo; cambio de cara en el hacha y el martillo
- [x] (C) Golpes que resbalan en las placas, choques de hojas, desarmes y armas caídas que se pueden recoger

**Respuesta**
- [x] (C) Chispas, sonidos provisionales según el material y vibración del control

**Equilibrio**
- [x] (C) Simulador: miles de duelos de IA contra IA con cada combinación de arma y armadura, con un informe de victorias
- [ ] (T) Probar cada arma contra cada armadura

**Armaduras en paralelo:** A6 Gótico.

**Entregable:** las 8 armas jugables y el informe del simulador.
**Listo cuando:** se nota que contra placas conviene el martillo o la punta, y contra malla la estocada, y en el simulador ninguna combinación gana más del 65 % de los duelos.
**Riesgo y plan B:** un arma que lo domina todo. Se ajustan los números en los archivos de datos y se repite el simulador.

#### F7 — IA y modos de juego · semanas 14–15 · unas 2 semanas

**Objetivo:** todos los modos de la demo jugables contra la IA.
**Depende de:** F6.

**IA de duelo**
- [x] (C) IA por utilidad con máquina de estados y percepción retrasada
- [x] (C) 4 dificultades × 6 personalidades, con errores a propósito según la dificultad
- [x] (C) Adaptación: cuenta qué direcciones usas más y ajusta sus bloqueos
- [x] (C) Panel de depuración de la IA

**IA de equipo**
- [x] (C) Reparto de objetivos, flanqueo, protección del compañero herido y ataques concentrados
- [x] (C) Órdenes rápidas: teclas `1`–`4` y menú radial

**Modos**
- [x] (C) Duelo al mejor de 1, 3 o 5 asaltos
- [x] (C) 2 vs 2, 3 vs 3 y todos contra todos
- [x] (C) Reglas configurables (sección 12)
- [x] (C) Rendición y remates con cámara cinematográfica (versión provisional)
- [x] (C) Torneo: cuadro de 8 con los rivales de la sección 12, heraldo con voz provisional, presentaciones y ceremonia provisional

**Entrenamiento**
- [x] (C) Tutorial paso a paso con el maestro de armas
- [x] (C) Poste de práctica, maniquí que ataca en la dirección elegida y práctica libre con hitboxes visibles

**Pruebas**
- [x] (C) Playwright: cada modo arranca y termina sin errores
- [ ] (T) Una persona que no conoce el juego hace el tutorial y juega un duelo

**Armaduras en paralelo:** cierre de A6; A10 Daño y desgaste dinámico.

**Entregable:** todos los modos jugables, incluido el torneo completo.
**Listo cuando:** alguien que no conoce el juego termina el tutorial sin ayuda y gana un duelo en dificultad Escudero.
**Riesgo y plan B:** una IA injusta o tonta. Se ajusta con el panel de depuración y repeticiones de los combates problemáticos.

#### F8 — Menú, interfaz y opciones · semana 16 · 1 semana

**Objetivo:** que el juego se sienta como un producto terminado desde la primera pantalla.
**Depende de:** F4 (arena) y F7 (modos).

**Menús**
- [ ] (C) Pantalla de título: la arena al amanecer con niebla; "Presiona cualquier tecla" desbloquea el audio y la pantalla completa
- [ ] (C) Menú principal en el túnel del rastrillo
- [ ] (C) Transiciones de cámara entre menús, sin pantallas negras
- [ ] (C) Antes del combate: elegir caballero, equipo, ambiente y reglas
- [ ] (C) Pantallas de carga con ilustraciones y consejos; carga por partes

**Interfaz y opciones**
- [ ] (C) HUD definitivo y modo sin HUD
- [ ] (C) Opciones completas (tabla de la sección 13), guardadas en IndexedDB
- [ ] (C) Accesibilidad: subtítulos, indicadores para daltonismo, reducir sacudidas y tamaño de texto
- [ ] (C) Español e inglés
- [ ] (C) Navegación completa con teclado, mouse y control
- [ ] (T) Elegir las tipografías y aprobar el estilo

**Técnico**
- [ ] (C) Service Worker: la segunda carga es casi instantánea
- [ ] (C) Pantalla completa con Keyboard Lock

**Armaduras en paralelo:** A11 Yelmo por dentro; editor de heráldica completo (A9).

**Entregable:** el flujo completo, del título al combate y de vuelta.
**Listo cuando:** todo se puede navegar con teclado, mouse y control, en los dos idiomas.

#### F9 — Música y sonido · semana 17 · 1 semana

**Objetivo:** que con los ojos cerrados se entienda lo que pasa en el combate.
**Depende de:** F7. El sonido provisional de F1 a F8 se sustituye aquí.

**Motor**
- [ ] (C) Buses (música, efectos, público y voces), sonido 3D con HRTF, reverberación por convolución para la arena, los túneles y la Armería, y oclusión
- [ ] (C) Música adaptativa con cambios a tiempo con el compás

**Música**
- [ ] (C) Generar con ElevenLabs de 3 a 4 versiones de cada una de las 10 pistas
- [ ] (T) Elegir las pistas
- [ ] (C) Capas de "Acero" para la música adaptativa (generadas por separado o separadas de la pista)

**Efectos**
- [ ] (C) Matriz de choques (arma × material × intensidad) con variaciones
- [ ] (C) Foley de cada pieza de armadura y pasos según la superficie y lo que lleves puesto
- [ ] (C) Público dinámico, ambiente y sonido dentro del yelmo
- [ ] (C) Voz del heraldo con los nombres y las casas (ElevenLabs)
- [ ] (T) Opcional: grabar con el celular metal, cadenas y cuero
- [ ] (C) Anotar cada sonido en `docs/licencias.md`

**Entregable:** todo el audio definitivo integrado.
**Listo cuando:** con los ojos cerrados se entiende lo que pasa en el combate.

#### F10 — Cine · semanas 18–19 · unas 2 semanas

**Objetivo:** fotos y videos que parezcan filmados, y las cinemáticas de la demo.
**Depende de:** F1 (repeticiones), F2 (*path tracer*) y F9 (música).

- [ ] (C) Modo foto completo: de 14 a 200 mm, de f/1.4 a f/22, LUT, viñeta y franjas de cine 2.39:1
- [ ] (C) "Foto fotorrealista" con el *path tracer*, en PNG de hasta 4K
- [ ] (C) Visor de repeticiones: línea de tiempo, velocidad de 0.1× a 2× y cámaras libres o automáticas
- [ ] (C) Director automático de planos y cámaras colocadas a mano
- [ ] (C) Render fuera de tiempo real (de 16 a 64 muestras por cuadro, *motion blur* con obturador a 180°) y exportación a MP4 con WebCodecs, lanzable de noche con Playwright
- [ ] (C) Cinemáticas: intro, entrada a la arena y ceremonia de victoria quitándose el yelmo
- [ ] (C+T) Tráiler de la demo: guion, planos con el director automático y música

**Armaduras en paralelo:** A7 Campeón de Varcastro (jefe final).

**Entregable:** el tráiler de la demo.
**Listo cuando:** alguien ajeno al proyecto confunde un clip exportado con un video filmado.

#### F11 — Optimización, pruebas y lanzamiento · semanas 20–21 · unas 2 semanas

**Objetivo:** publicar una demo estable.
**Depende de:** todas las anteriores.

**Rendimiento**
- [ ] (C) Perfilado de CPU, GPU y memoria; ajuste de los presets de calidad
- [ ] (C) Resolución dinámica afinada y shaders precompilados durante la carga
- [ ] (C) Prueba de calor automatizada con Playwright: 30 minutos seguidos en la Air
- [ ] (C) Descarga hasta el menú por debajo de 150 MB

**Navegadores**
- [ ] (C) Brave (motor Chromium, cubre también Chrome y Edge) y Safari 27
- [ ] (T) Instalar Firefox para probarlo · opcional: Chrome y Edge

**Pruebas con personas**
- [ ] (C) Formulario de opiniones y registro automático de errores
- [ ] (T) Conseguir de 5 a 10 personas que prueben la demo
- [ ] (C) Correcciones

**Lanzamiento**
- [ ] (C) Versión de producción publicada en Cloudflare Pages o itch.io
- [ ] (C) Página de la demo con capturas y tráiler
- [ ] (C) `docs/licencias.md` completo y créditos

**Armaduras en paralelo:** A12 Pulido final.

**Entregable:** la Demo 1.0 publicada.
**Listo cuando:** la demo carga, se juega y se cierra sin errores en los navegadores probados.

### Expansiones (después de la demo)

| Fase | Contenido | Duración estimada |
|---|---|---|
| F12 Online | Servidor autoritativo, predicción en el cliente, compensación de latencia y emparejamiento; duelos y equipos online | 4–6 semanas |
| F13 Ejércitos | Campo de batalla fuera de la ciudad, de 10 vs 10 a 100 vs 100 con IA, formaciones, órdenes, armadura A8, arcos y ballestas | 6–8 semanas |
| F14 Caballos y justas | Caballos (animación y física), lanza de justa y bardas A13 | 6–8 semanas |
| F15 Más arenas | Patio de castillo, liza en campo abierto y arena nevada | 2–3 semanas cada una |
| F16 Escritorio | Versión instalable (Tauri o Electron, que envuelven el mismo juego web) y posible publicación en Steam | 1–2 semanas |
| F17 Historia | Cuando lo decidas | — |

---

## 20. Cómo trabajaremos con Claude Code

### Quién hace qué

| Claude Code | Tú |
|---|---|
| Escribe todo el código (TypeScript, shaders TSL, interfaz) | Diriges el arte: apruebas cada pieza y cada escena |
| Programa el Taller y genera con él armaduras, armas y la arena; lanza los horneados | Pruebas cómo se siente el combate |
| Abre el juego en Brave (con Playwright), lee la consola, mide los FPS y hace capturas para revisar | Grabas tus movimientos para la captura por video |
| Escribe las pruebas automáticas | Eliges música, voces y concept art |
| Mantiene este plan al día y marca las casillas | Tomas las decisiones finales |

### Rutina de cada sesión

1. Elegir una tarea del plan.
2. Claude la implementa.
3. Claude abre el juego, revisa errores y FPS, y hace capturas.
4. Tú lo pruebas y das tu opinión.
5. Se guarda en Git y se sube a GitHub.
6. Se marca la casilla en `plan.md`.

### Reglas

- Cada semana hay algo nuevo que se puede ver o jugar.
- La versión principal nunca se queda rota.
- Se miden los FPS después de cada cambio visual.
- Ningún cambio entra si rompe un presupuesto de rendimiento, descarga o espacio (sección 18).
- Cada asset externo se anota en `docs/licencias.md`.

### Repositorio en GitHub

- **Dirección:** https://github.com/Kaabiee/knight, con `main` como rama principal.
- **Conexión:** por SSH. La llave de tu Mac ya está autorizada en GitHub, así que Claude puede subir los cambios sin pedirte contraseñas.
- **Visibilidad:** hoy el repositorio es **público**. Recomendación: hacerlo privado antes de F3 (en GitHub: *Settings → General → Danger Zone → Change visibility*). Motivos:
  - Las animaciones de Mixamo no se pueden redistribuir sueltas.
  - El uso de la música y las voces de ElevenLabs depende de tu plan.
  Si prefieres que siga público, esos archivos se quedan fuera del repositorio y solo se guardan en tu Mac.
- **Ramas:** `main` siempre funciona. Cada tarea grande se hace en su propia rama y se une a `main` cuando pasan las pruebas.
- **Límites de GitHub:** rechaza archivos de más de 100 MB y conviene que el repositorio no pase de 1 GB. Por eso no se suben videos ni archivos regenerables.
- **Más adelante:** Cloudflare Pages puede publicar la demo sola cada vez que se actualiza `main`.

---

## 21. Riesgos y cómo evitarlos

| Riesgo | Cómo lo evitamos |
|---|---|
| El realismo del navegador no llega al de Unreal | Expectativas claras, luz horneada, materiales escaneados y el modo cine para lograr lo de "como un video" |
| El proyecto crece demasiado | Alcance cerrado para la demo; los ejércitos y el online van después |
| La MacBook Air se calienta y baja de FPS | Resolución dinámica, preset Batería y pruebas largas |
| Descargas demasiado pesadas | KTX2, Meshopt, carga por partes y caché |
| Diferencias entre navegadores | Pruebas en los cuatro desde F0; WebGL2 como respaldo |
| Cambios en las APIs de Three.js (WebGPU sigue evolucionando) | Fijar la versión y actualizar a propósito, con pruebas |
| Animaciones de baja calidad sin un estudio de captura | Captura por video, limpieza, capas procedurales y física |
| Armaduras que se atraviesan | Reglas de compatibilidad y prueba automática de *clipping* |
| Un combate que no se siente bien | Se prueba en gris (F1) antes de invertir en arte |
| Problemas de licencias | Solo fuentes con licencia clara, registradas en `docs/licencias.md` |
| Cansancio de trabajar solo | Hitos cortos y visibles; el plan muestra el avance |
| Sin Blender, modelar armaduras de calidad de museo por código es más difícil | Biblioteca de geometría sólida desde F2, pincel de escultura en el Taller y una pieza de prueba (el bacinete) que valida el método antes de producir en serie. Plan B: base generada con IA 3D (con licencia revisada) y retocada en el Taller |
| Brave altera las lecturas de imagen y audio (protección contra el rastreo) | Shields desactivados para `localhost`; pruebas finales también en otros navegadores |
| Horneados largos en la Air: calor y pestañas que se pausan en segundo plano | Horneados de noche con Playwright sin ventana, en pasadas que se pueden reanudar |
| Llenar el disco de la Mac | Límite de 10 GB para el proyecto, limpieza automática de intermedios y aviso con `npm run espacio` (sección 18) |
| Repositorio público con archivos que no se pueden redistribuir | Hacerlo privado antes de F3, o dejar fuera las animaciones de Mixamo y el audio de licencia dudosa |

---

## 22. Fuentes de assets, licencias y costos

| Fuente | Qué ofrece | Licencia |
|---|---|---|
| Poly Haven | HDRIs, texturas y modelos | CC0 (libre) |
| ambientCG | Materiales PBR | CC0 |
| MakeHuman | Malla base y morphs de cuerpos y rostros | CC0 |
| MediaPipe | Captura de movimiento en el navegador | Apache 2.0 |
| xatlas, three-mesh-bvh, glTF-Transform, Basis Universal | Herramientas del Taller (UV, rayos, exportación, KTX2) | MIT / Apache 2.0 |
| Mixamo | Animaciones de prototipo | Gratis para juegos; no se pueden redistribuir sueltas |
| Fab | Modelos y animaciones | Revisar cada una: muchos paquetes solo vienen para Unreal |
| Sonniss GDC Bundle | Efectos de sonido | Libre de regalías |
| Freesound | Efectos de sonido | Cada uno con su licencia CC |
| Google Fonts | Tipografías | OFL (libre) |
| ElevenLabs / Higgsfield | Música, voces, concept art | Según tu plan; revisar el uso comercial |
| Escaneos 3D de museos | Referencias de armaduras reales | Revisar cada uno; algunos son CC0 |

**Regla:** si la licencia no está clara, el asset no entra al juego.

### Costos

- **Gratis:** Three.js, Rapier, Svelte, Vite, Node.js, Git, Playwright, Brave, MakeHuman, MediaPipe, las bibliotecas del Taller, Poly Haven, ambientCG, Mixamo, Google Fonts y el hosting básico de la demo.
- **Opcional:** créditos de ElevenLabs y Higgsfield, planes de pago de las herramientas de captura por video, paquetes de assets, un dominio propio y un compositor profesional.

---

## 23. Primeros pasos

1. [ ] Leer este plan y anotar lo que quieras cambiar.
2. [x] Instalar las herramientas. Ya tienes Node.js, Git, Playwright, Brave y Safari, y tu llave SSH está conectada a GitHub (verificado el 15 de diciembre de 2026). Git LFS ya no hace falta.
3. [x] Crear el repositorio en GitHub: https://github.com/Kaabiee/knight
4. [x] Desactivar los Shields de Brave para `localhost`.
5. [x] Pedirle a Claude Code: "Empieza la fase F0".
6. [ ] Juntar de 20 a 30 fotos de armaduras que te encanten (museos del Apéndice C) en `art/referencias/`.
7. [ ] Elegir tu ambiente favorito de la arena (sugerencia: el atardecer); será la primera prueba de realismo.

---

## Apéndice A — Glosario de armaduras (español ↔ inglés)

Útil para buscar referencias en internet.

| Español | Inglés | Qué es |
|---|---|---|
| Yelmo | Helm | Casco cerrado en general |
| Yelmo nasal | Nasal helm | Casco cónico con protector de nariz (s. XI–XII) |
| Gran yelmo | Great helm | Casco cilíndrico cerrado (s. XIII) |
| Bacinete | Bascinet | Casco del s. XIV, a menudo con visera |
| Visera de cara de perro | Hounskull / pig-faced visor | Visera puntiaguda del bacinete |
| Almete | Armet | Casco cerrado italiano (s. XV) |
| Celada | Sallet | Casco con cola larga (s. XV) |
| Capelina | Kettle hat | Casco de ala ancha |
| Cervellera | Cervelliere | Casquete de hierro |
| Almófar | Mail coif | Capucha de malla |
| Camal | Aventail / camail | Malla que cuelga del bacinete |
| Gorjal | Gorget | Protección del cuello |
| Babera | Bevor | Protección de la barbilla y el cuello |
| Loriga / cota de malla | Hauberk / mail | Túnica de anillos de hierro |
| Gambesón / perpunte | Gambeson / aketon | Prenda acolchada |
| Brigantina | Brigandine | Placas remachadas dentro de una prenda de tela |
| Cota de placas | Coat of plates | Antecesora de la brigantina |
| Peto | Breastplate | Placa del pecho |
| Espaldar | Backplate | Placa de la espalda |
| Hombrera / guardabrazo | Spaulder / pauldron | Protección del hombro |
| Brazal | Rerebrace | Brazo superior (a veces, todo el brazo) |
| Avambrazo | Vambrace | Antebrazo |
| Codal | Couter | Codo |
| Guantelete / manopla | Gauntlet / mitten gauntlet | Mano |
| Faldar | Fauld | Láminas bajo el peto |
| Escarcela | Tasset | Placas que cuelgan del faldar |
| Quijote | Cuisse | Muslo |
| Rodillera | Poleyn | Rodilla |
| Greba | Greave | Espinilla |
| Escarpe | Sabaton | Pie |
| Sobreveste | Surcoat | Túnica sobre la armadura |
| Jupón | Jupon | Sobreveste ajustada y acolchada (s. XIV) |
| Ailetas | Ailettes | Placas heráldicas en los hombros (s. XIII–XIV) |
| Rastrillo | Portcullis | Reja levadiza del portón |

## Apéndice B — Glosario de heráldica

| Término | Significado |
|---|---|
| Esmaltes | Colores: gules (rojo), azur (azul), sinople (verde), sable (negro), púrpura (morado) |
| Metales | Oro (amarillo) y plata (blanco) |
| Forros | Armiño y veros (patrones de piel) |
| Regla de esmaltes | No poner color sobre color ni metal sobre metal |
| Particiones | Partido (vertical), cortado (horizontal), tronchado y tajado (diagonales), cuartelado (en cuatro) |
| Piezas honorables | Palo, faja, banda, barra, cruz, sotuer (aspa), cheurón, jefe, bordura |
| Muebles | Figuras: león, águila, lobo, ciervo, torre, flor de lis, estrella, creciente, venera, rosa... |

## Apéndice C — Referencias

**Museos con colecciones de armaduras** (tienen fotos de alta calidad en sus sitios web):

- Real Armería, Palacio Real de Madrid
- Royal Armouries, Leeds (Reino Unido)
- Metropolitan Museum of Art, Nueva York (Arms and Armor)
- Wallace Collection, Londres
- Kunsthistorisches Museum, Viena (Hofjagd- und Rüstkammer)
- Musée de l'Armée, París
- Museo Stibbert, Florencia
- Armería del castillo de Churburg (Sluderno, Italia): armaduras reales de los siglos XIV y XV

**Tratados de combate medieval** (para que las animaciones sean creíbles):

- Fiore dei Liberi, *Fior di Battaglia* (hacia 1400–1410)
- La tradición de Johannes Liechtenauer (siglos XIV–XV)
- Hans Talhoffer, *Fechtbücher* (siglo XV)
- *Le Jeu de la Hache* (siglo XV), sobre el hacha de armas

## Apéndice D — Glosario técnico

| Término | Qué significa |
|---|---|
| WebGPU | La tecnología moderna del navegador para gráficos 3D avanzados |
| WebGL2 | La tecnología anterior; más limitada, sirve de respaldo |
| Three.js | La biblioteca con la que dibujamos el 3D en el navegador |
| TSL | El lenguaje de Three.js para escribir materiales y efectos |
| Shader | Pequeño programa que corre en la tarjeta gráfica y decide el color de cada píxel |
| PBR | Materiales basados en física: reaccionan a la luz como los reales |
| HDRI | Foto panorámica del cielo con toda su luz; ilumina la escena y se refleja en ella |
| *Path tracing* | Simula los rayos de luz rebotando, como la luz real. Muy lento para tiempo real |
| Luz horneada (*lightmap*) | Luz calculada de antemano con *path tracing* y guardada en texturas |
| SSR | Reflejos calculados con lo que hay en pantalla |
| Sonda de reflexión | Foto de 360° de un punto de la escena que usan los metales para reflejar el entorno |
| TRAA | Suavizado de bordes que combina varios cuadros seguidos |
| GTAO | Sombras suaves en rincones y pliegues |
| DOF | Profundidad de campo: desenfoque de lo que está fuera de foco |
| LUT | Tabla de color para darle a la imagen un "look" de película |
| LOD | Niveles de detalle: versiones más simples de un modelo para cuando está lejos |
| VAT | Animación guardada en una textura; permite animar a miles de personas del público |
| glTF / .glb | Formato estándar de modelos 3D para la web |
| KTX2 | Formato de textura comprimida que ocupa menos memoria |
| *Ragdoll* | Cuerpo que cae con física, como un muñeco de trapo |
| IK | Cinemática inversa: ajusta brazos y piernas para que toquen donde deben |
| *Root motion* | La animación desplaza al personaje por el mundo, no solo en su sitio |
| Captura de movimiento | Grabar los movimientos reales de una persona y pasarlos a un personaje 3D |
| Hitbox | Volumen invisible que detecta dónde pega un golpe |
| *Clipping* | Cuando una pieza 3D atraviesa a otra |
| Llamada de dibujo | Cada orden de dibujo que se envía a la tarjeta gráfica; demasiadas frenan el juego |
| Web Worker | Hilo extra del navegador para hacer cálculos sin trabar la imagen |
| CC0 | Licencia libre: se puede usar para todo sin pedir permiso |
| El Taller | Las herramientas propias del proyecto para crear el arte dentro del navegador |
| Procedural | Generado con código y parámetros en vez de modelado a mano |
| Morph | Deformación guardada de una malla (por ejemplo, "más fornido"); se mezclan con controles deslizantes |
| Horneado (*baking*) | Calcular algo costoso una sola vez (luz, detalle, animación) y guardarlo en texturas |
| Semilla | Número que fija los valores "aleatorios" para que el resultado se repita igual |
| GitHub | Servicio en la nube que guarda el repositorio: el historial de todos los cambios del proyecto |
| Presupuesto | Límite fijo de un recurso (FPS, memoria, descarga, disco) que una prueba automática vigila |

## Apéndice E — Fuentes consultadas (diciembre de 2026)

- WebGPU en los navegadores principales: https://web.dev/blog/webgpu-supported-major-browsers
- Post-procesado con WebGPURenderer (manual de Three.js): https://threejs.org/manual/en/webgpu-postprocessing.html
- Versiones de Three.js: https://github.com/mrdoob/three.js/releases
- Anuncio de Babylon.js 9.0 (plan B): https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0/

---

*Este plan es un documento vivo: se actualiza al terminar cada fase.*
