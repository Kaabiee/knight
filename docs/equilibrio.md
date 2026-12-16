# Informe del simulador de equilibrio

Generado por `npm run equilibrio` (F6). Juega duelos de IA contra IA, de nivel Campeón y a un asalto, entre cada par de combinaciones de arma y armadura: 32 combinaciones, 32 semillas por par y cambio de lado en cada semilla.

- **Duelos jugados:** 15872 (0 empates por tiempo, el 0 %).
- **Criterio de F6:** ninguna arma gana más del 65 % de sus duelos contra rivales con la misma armadura.
- **Resultado:** ✅ cumple. El máximo es 64 % (Espada de armas y escudo con sin armadura).

## Victorias de cada arma con la misma armadura los dos

Cada celda es el porcentaje de duelos que gana esa arma contra las otras siete, con los dos luchadores vestidos igual. El empate cuenta como medio.

| Arma | Sin armadura | Acolchado | Malla | Placas |
|---|---:|---:|---:|---:|
| Espada de armas y escudo | 64 % | 54 % | 59 % | 48 % |
| Espada larga | 59 % | 53 % | 34 % | 61 % |
| Hacha de armas | 45 % | 60 % | 63 % | 54 % |
| Maza de pestañas | 33 % | 20 % | 60 % | 62 % |
| Martillo de caballero | 45 % | 58 % | 59 % | 63 % |
| Lanza | 50 % | 43 % | 26 % | 11 % |
| Alabarda | 50 % | 63 % | 64 % | 49 % |
| Daga de rondel | 53 % | 48 % | 35 % | 53 % |
| *Duración media* | 13 s | 26 s | 38 s | 65 s |

**Las mejores armas en cada caso:**
- Sin armadura: Espada de armas (64 %), Espada larga (59 %), Daga de rondel (53 %).
- Acolchado: Alabarda (63 %), Hacha de armas (60 %), Martillo de caballero (58 %).
- Malla: Alabarda (64 %), Hacha de armas (63 %), Maza de pestañas (60 %).
- Placas: Martillo de caballero (63 %), Maza de pestañas (62 %), Espada larga (61 %).

## Cada combinación contra todas

Aquí también cuenta la armadura: un caballero en placas contra uno sin armadura gana casi siempre, y así debe ser. Por eso el criterio de F6 se mide con la misma armadura los dos (antes del combate ves la armadura del rival y eliges el arma).

| # | Arma | Armadura | Victorias |
|---:|---|---|---:|
| 1 | Martillo de caballero | Placas | 88 % |
| 2 | Maza de pestañas | Placas | 86 % |
| 3 | Hacha de armas | Placas | 85 % |
| 4 | Espada de armas y escudo | Placas | 84 % |
| 5 | Espada larga | Placas | 83 % |
| 6 | Alabarda | Placas | 83 % |
| 7 | Daga de rondel | Placas | 82 % |
| 8 | Lanza | Placas | 69 % |
| 9 | Alabarda | Malla | 66 % |
| 10 | Martillo de caballero | Malla | 66 % |
| 11 | Hacha de armas | Malla | 65 % |
| 12 | Espada de armas y escudo | Malla | 64 % |
| 13 | Espada larga | Malla | 61 % |
| 14 | Maza de pestañas | Malla | 58 % |
| 15 | Daga de rondel | Malla | 58 % |
| 16 | Lanza | Malla | 51 % |
| 17 | Alabarda | Acolchado | 49 % |
| 18 | Espada de armas y escudo | Acolchado | 44 % |
| 19 | Martillo de caballero | Acolchado | 44 % |
| 20 | Hacha de armas | Acolchado | 43 % |
| 21 | Espada larga | Acolchado | 43 % |
| 22 | Daga de rondel | Acolchado | 40 % |
| 23 | Lanza | Acolchado | 35 % |
| 24 | Maza de pestañas | Acolchado | 34 % |
| 25 | Espada de armas y escudo | Sin armadura | 18 % |
| 26 | Alabarda | Sin armadura | 17 % |
| 27 | Espada larga | Sin armadura | 16 % |
| 28 | Martillo de caballero | Sin armadura | 15 % |
| 29 | Daga de rondel | Sin armadura | 15 % |
| 30 | Hacha de armas | Sin armadura | 15 % |
| 31 | Lanza | Sin armadura | 13 % |
| 32 | Maza de pestañas | Sin armadura | 11 % |
