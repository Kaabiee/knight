# Rendimiento

Medición automática con Playwright y Brave (`npm run rendimiento`): 60 s por escena tras 3 s de calentamiento. FPS limitados por la pantalla (60 Hz) en modo ventana.

> Ojo: el plan pide medir después de 20 minutos de juego por el calor de la MacBook Air. Estas mediciones automáticas son "en frío": sirven para comparar fase a fase.

| Fecha | Fase | Escena | Motor | FPS medio | FPS peor 1 % | Pico (ms) | GPU (ms) | Llamadas | Triángulos | Memoria JS |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-15 18:37 | F0/F1 | Esfera de acero (F0) | WebGPU | 60.0 | 56.2 | 18.3 | 4.94 | 9 | 70.433 | 40 MB |
| 2026-12-15 18:38 | F0/F1 | Duelo en gris (F1) | WebGPU | 60.0 | 55.2 | 20.9 | 3.81 | 58 | 12.169 | 58 MB |
| 2026-12-16 10:25 | F2/F3 | Esfera de acero (F0) | WebGPU | 60.0 | 52.9 | 19.0 | 4.21 | 32 | 142.640 | 48 MB |
| 2026-12-16 10:26 | F2/F3 | Duelo con caballeros (F3) | WebGPU | 60.0 | 53.3 | 19.1 | 8.46 | 111 | 39.120 | 77 MB |
| 2026-12-16 10:30 | F2/F3 | Rincón con bacinete (F2) | WebGPU | 57.4 | 24.4 | 48.7 | 30.46 | 52 | 364.514 | 412 MB |
| 2026-12-16 10:52 | F2/F3 | Duelo con caballeros (F3) (tras 20 min) | WebGPU | 60.0 | 53.4 | 19.0 | 11.80 | 111 | 39.120 | 71 MB |

**Nota F2/F3:** tras 20 minutos la GPU de la Air tarda un 40 % más por el calor (8.5 → 11.8 ms en el duelo), pero los FPS no bajan. El rincón de F2 no llega aún a 60 FPS estables: el bacinete tiene 320 000 triángulos (detalle de inspección) y falta su nivel de detalle para el juego (F11).
| 2026-12-16 14:52 | F5 | Esfera de acero (F0) | WebGPU | 60.0 | 53.4 | 19.3 | 7.22 | 32 | 142.640 | 60 MB |
| 2026-12-16 14:54 | F5 | Gran Liza con 6 caballeros y público (F4–F5) | WebGPU | 60.0 | 52.7 | 19.1 | 7.13 | 221 | 1.409.560 | 73 MB |
| 2026-12-16 14:55 | F5 | Rincón con bacinete (F2) | WebGPU | 60.0 | 50.3 | 31.3 | 9.06 | 52 | 364.514 | 460 MB |
| 2026-12-16 14:57 | F5 | Duelo en la Gran Liza con público (F4–F5) | WebGPU | 60.0 | 52.9 | 50.0 | 16.53 | 124 | 955.388 | 94 MB |
