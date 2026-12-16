# Rendimiento

Medición automática con Playwright y Brave (`npm run rendimiento`): 60 s por escena tras 3 s de calentamiento. FPS limitados por la pantalla (60 Hz) en modo ventana.

> Ojo: el plan pide medir después de 20 minutos de juego por el calor de la MacBook Air. Estas mediciones automáticas son "en frío": sirven para comparar fase a fase.

| Fecha | Fase | Escena | Motor | FPS medio | FPS peor 1 % | Pico (ms) | GPU (ms) | Llamadas | Triángulos | Memoria JS |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-15 18:37 | F0/F1 | Esfera de acero (F0) | WebGPU | 60.0 | 56.2 | 18.3 | 4.94 | 9 | 70.433 | 40 MB |
| 2026-12-15 18:38 | F0/F1 | Duelo en gris (F1) | WebGPU | 60.0 | 55.2 | 20.9 | 3.81 | 58 | 12.169 | 58 MB |
