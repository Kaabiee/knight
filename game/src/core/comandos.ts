export type Direccion = 'arriba' | 'izquierda' | 'derecha' | 'abajo';
export type DireccionAtaque = Direccion | 'estocada';
export type TipoDanio = 'corte' | 'estocada' | 'contundente' | 'perforante';
export const TIPOS_DANIO: readonly TipoDanio[] = ['corte', 'estocada', 'contundente', 'perforante'];
export type Zona = 'cabeza' | 'cuello' | 'torso' | 'brazos' | 'manos' | 'piernas';
export const ZONAS: readonly Zona[] = ['cabeza', 'cuello', 'torso', 'brazos', 'manos', 'piernas'];
export const DIRECCIONES: readonly Direccion[] = ['arriba', 'izquierda', 'derecha', 'abajo'];

/**
 * Una orden por luchador y por paso de simulación. El jugador, la IA y (en el futuro) la red
 * producen exactamente esto, así que el combate no sabe quién lo controla.
 */
export interface Comando {
  /** Movimiento deseado en el marco del luchador: mx = derecha, mz = adelante. Entre -1 y 1. */
  mx: number;
  mz: number;
  /** Orientación deseada (radianes, mundo). */
  yaw: number;
  correr: boolean;
  /** Pulsaciones de este paso. */
  atacar: boolean;
  estocada: boolean;
  finta: boolean;
  patada: boolean;
  esquivar: boolean;
  /** Cambiar agarre (media espada, pomo, pico) o recoger un arma del suelo. */
  agarre: boolean;
  /** Sacar o guardar el arma secundaria. */
  secundaria: boolean;
  /** Saludo; ante un rival rendido, perdonarlo. */
  gesto: boolean;
  /** Mantenido. */
  bloquear: boolean;
  /** Dirección que marca el ratón o el stick: decide hacia dónde se ataca y (en Maestro) se bloquea. */
  dir: Direccion;
}

export function comandoVacio(yaw = 0): Comando {
  return { mx: 0, mz: 0, yaw, correr: false, atacar: false, estocada: false, finta: false, patada: false, esquivar: false, agarre: false, secundaria: false, gesto: false, bloquear: false, dir: 'derecha' };
}

// Forma compacta para grabar repeticiones: [mx, mz, yaw, bits, dir]
const DIR_IDX: Record<Direccion, number> = { arriba: 0, izquierda: 1, derecha: 2, abajo: 3 };
export type ComandoCompacto = [number, number, number, number, number];

export function compactar(c: Comando): ComandoCompacto {
  const bits =
    (c.correr ? 1 : 0) | (c.atacar ? 2 : 0) | (c.estocada ? 4 : 0) | (c.finta ? 8 : 0) |
    (c.patada ? 16 : 0) | (c.esquivar ? 32 : 0) | (c.bloquear ? 64 : 0) |
    (c.agarre ? 128 : 0) | (c.secundaria ? 256 : 0) | (c.gesto ? 512 : 0);
  return [c.mx, c.mz, c.yaw, bits, DIR_IDX[c.dir]];
}

export function expandir(k: ComandoCompacto): Comando {
  const [mx, mz, yaw, b, d] = k;
  return {
    mx, mz, yaw,
    correr: !!(b & 1), atacar: !!(b & 2), estocada: !!(b & 4), finta: !!(b & 8),
    patada: !!(b & 16), esquivar: !!(b & 32), bloquear: !!(b & 64),
    agarre: !!(b & 128), secundaria: !!(b & 256), gesto: !!(b & 512),
    dir: DIRECCIONES[d] ?? 'derecha',
  };
}
