import type { Direccion, DireccionAtaque, TipoDanio, Zona } from '../core/comandos.ts';
import type { Vec3 } from '../core/eventos.ts';
import { localAMundo, v3 } from '../core/matematica.ts';
import type { Arma, Armadura, ModoAsistencia, TiemposAtaque } from './datos.ts';
import { poseGuardia, type PoseArma } from './poses.ts';

export type Estado =
  | 'libre' | 'preparacion' | 'golpe' | 'recuperacion' | 'rebote'
  | 'aturdido' | 'tambaleo' | 'patada' | 'esquiva' | 'caido';

export interface AtaqueEnCurso {
  dir: DireccionAtaque;
  tipo: TipoDanio;
  tiempos: TiemposAtaque;
  encadenado: number;
  desde?: PoseArma;
  acerto: boolean;
}

export interface Hoja { mango: Vec3; punta: Vec3 }

export interface Luchador {
  id: number;
  nombre: string;
  arma: Arma;
  armadura: Armadura;
  asistencia: ModoAsistencia;
  pos: Vec3;
  yaw: number;
  vel: Vec3;
  empuje: Vec3;
  prevPos: Vec3;
  prevYaw: number;
  vida: number;
  estamina: number;
  ticksDesdeGasto: number;
  estado: Estado;
  t: number;
  dur: number;
  ataque: AtaqueEnCurso | null;
  encadenarPedido: DireccionAtaque | null;
  bloqueando: boolean;
  bloqueoInicio: number;
  dirBloqueo: Direccion;
  dirComando: Direccion;
  contraHasta: number;
  esquivaDir: Vec3;
  patadaAcerto: boolean;
  pose: PoseArma;
  posePrev: PoseArma;
  hoja: Hoja;
  hojaPrev: Hoja;
  stats: { golpes: number; recibidos: number; bloqueos: number; paradas: number; fintas: number; patadas: number };
}

export function crearLuchador(id: number, nombre: string, arma: Arma, armadura: Armadura, asistencia: ModoAsistencia, vidaMax: number, estaminaMax: number): Luchador {
  const pose = poseGuardia();
  const hoja = { mango: v3(), punta: v3() };
  return {
    id, nombre, arma, armadura, asistencia,
    pos: v3(), yaw: 0, vel: v3(), empuje: v3(), prevPos: v3(), prevYaw: 0,
    vida: vidaMax, estamina: estaminaMax, ticksDesdeGasto: 999,
    estado: 'libre', t: 0, dur: 0, ataque: null, encadenarPedido: null,
    bloqueando: false, bloqueoInicio: -999, dirBloqueo: 'derecha', dirComando: 'derecha',
    contraHasta: -1, esquivaDir: v3(), patadaAcerto: false,
    pose, posePrev: pose, hoja, hojaPrev: { ...hoja },
    stats: { golpes: 0, recibidos: 0, bloqueos: 0, paradas: 0, fintas: 0, patadas: 0 },
  };
}

/** Hoja en coordenadas del mundo: desde la cruz hasta la punta. */
export function hojaMundo(pos: Vec3, yaw: number, pose: PoseArma, arma: Arma): Hoja {
  const cruz = { x: pose.mango.x + pose.dir.x * 0.06, y: pose.mango.y + pose.dir.y * 0.06, z: pose.mango.z + pose.dir.z * 0.06 };
  const L = arma.largoHoja + 0.06;
  const punta = { x: pose.mango.x + pose.dir.x * L, y: pose.mango.y + pose.dir.y * L, z: pose.mango.z + pose.dir.z * L };
  return { mango: localAMundo(pos, yaw, cruz), punta: localAMundo(pos, yaw, punta) };
}

export interface ZonaCuerpo { zona: Zona; a: Vec3; b: Vec3; r: number }

/** Volúmenes de impacto del maniquí (espacio local, origen en los pies). Las manos siguen al mango. */
export function zonasLocales(pose: PoseArma, patadaExtendida = 0): ZonaCuerpo[] {
  const m = pose.mango;
  const pie = { x: 0.11, y: 0.1 + 0.55 * patadaExtendida, z: 0.75 * patadaExtendida };
  return [
    { zona: 'cabeza', a: { x: 0, y: 1.66, z: 0.02 }, b: { x: 0, y: 1.72, z: 0.02 }, r: 0.13 },
    { zona: 'cuello', a: { x: 0, y: 1.48, z: 0 }, b: { x: 0, y: 1.54, z: 0 }, r: 0.075 },
    { zona: 'torso', a: { x: 0, y: 0.92, z: 0 }, b: { x: 0, y: 1.36, z: 0 }, r: 0.21 },
    { zona: 'brazos', a: { x: 0.24, y: 1.4, z: 0 }, b: { x: m.x + 0.05, y: m.y, z: m.z - 0.05 }, r: 0.065 },
    { zona: 'brazos', a: { x: -0.24, y: 1.4, z: 0 }, b: { x: m.x - 0.05, y: m.y, z: m.z - 0.05 }, r: 0.065 },
    { zona: 'manos', a: m, b: { x: m.x - pose.dir.x * 0.12, y: m.y - pose.dir.y * 0.12, z: m.z - pose.dir.z * 0.12 }, r: 0.06 },
    { zona: 'piernas', a: { x: -0.11, y: 0.05, z: 0 }, b: { x: -0.11, y: 0.88, z: 0 }, r: 0.09 },
    { zona: 'piernas', a: pie, b: { x: 0.11, y: 0.88, z: 0 }, r: 0.09 },
  ];
}

export function zonasMundo(pos: Vec3, yaw: number, pose: PoseArma, patadaExtendida = 0): ZonaCuerpo[] {
  return zonasLocales(pose, patadaExtendida).map((z) => ({ zona: z.zona, a: localAMundo(pos, yaw, z.a), b: localAMundo(pos, yaw, z.b), r: z.r }));
}

export const ESPEJO: Record<Direccion, Direccion> = { arriba: 'arriba', abajo: 'abajo', izquierda: 'derecha', derecha: 'izquierda' };
