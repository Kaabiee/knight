import type { Direccion, DireccionAtaque, TipoDanio, Zona } from '../core/comandos.ts';
import type { Vec3 } from '../core/eventos.ts';
import { localAMundo, v3 } from '../core/matematica.ts';
import { REGLAS, type Arma, type Armadura, type ClaseArma, type Escudo, type Hueco, type ModoAsistencia, type TiemposAtaque } from './datos.ts';
import { poseGuardia, type PoseArma } from './poses.ts';

export type Estado =
  | 'libre' | 'preparacion' | 'golpe' | 'recuperacion' | 'rebote'
  | 'aturdido' | 'tambaleo' | 'patada' | 'esquiva' | 'caido'
  | 'agarre' | 'cambioArma' | 'recogiendo'
  | 'rendido' | 'remate' | 'rematado';

/** Estados en los que el luchador ya no cuenta para ganar el asalto. */
export const FUERA_DE_COMBATE: readonly Estado[] = ['caido', 'rendido', 'rematado'];

export interface AtaqueEnCurso {
  dir: DireccionAtaque;
  /** Hacia dónde apunta la estocada (arriba: la rendija; abajo: la ingle; a los lados: las axilas). */
  apunte: Direccion;
  /** Tipo de daño con el agarre actual (el corte del martillo es contundente). */
  tipo: TipoDanio;
  danio: number;
  tiempos: TiemposAtaque;
  encadenado: number;
  desde?: PoseArma;
  acerto: boolean;
  aturde: boolean;
  gancho: boolean;
}

export interface Hoja { mango: Vec3; punta: Vec3 }
export type Activa = 'principal' | 'secundaria' | 'punos';

export interface Luchador {
  id: number;
  equipo: number;
  nombre: string;
  /** Arma en la mano ahora mismo (la principal, la secundaria o los puños). */
  arma: Arma;
  armaId: string;
  activa: Activa;
  /** Id del arma principal y de la secundaria; null si se perdió (desarme). */
  principal: string | null;
  secundaria: string | null;
  varianteArma?: string;
  agarre: string;
  escudo: Escudo | null;
  escudoId: string | null;
  armadura: Armadura;
  asistencia: ModoAsistencia;
  /** Poste de práctica: no muere (se cura solo). */
  inmortal: boolean;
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
  /** Con quién está en un remate (o -1). */
  pareja: number;
  /** Rival al que mira (el más cercano delante o el que le ataca). */
  rival: number;
  pose: PoseArma;
  posePrev: PoseArma;
  hoja: Hoja;
  hojaPrev: Hoja;
  stats: { golpes: number; recibidos: number; bloqueos: number; paradas: number; fintas: number; patadas: number; huecos: number; resbalones: number; choques: number; desarmes: number; danio: number };
}

export interface DatosLuchador {
  id: number; equipo: number; nombre: string; arma: Arma; armaId: string; secundaria: string | null; varianteArma?: string;
  escudo: Escudo | null; escudoId: string | null; armadura: Armadura; asistencia: ModoAsistencia; inmortal?: boolean;
}

export function crearLuchador(d: DatosLuchador, vidaMax: number, estaminaMax: number): Luchador {
  const pose = poseGuardia(d.arma.clase);
  const hoja = { mango: v3(), punta: v3() };
  return {
    id: d.id, equipo: d.equipo, nombre: d.nombre, arma: d.arma, armaId: d.armaId, activa: 'principal', principal: d.armaId, secundaria: d.secundaria,
    ...(d.varianteArma ? { varianteArma: d.varianteArma } : {}),
    agarre: 'normal', escudo: d.escudo, escudoId: d.escudoId, armadura: d.armadura, asistencia: d.asistencia, inmortal: !!d.inmortal,
    pos: v3(), yaw: 0, vel: v3(), empuje: v3(), prevPos: v3(), prevYaw: 0,
    vida: vidaMax, estamina: estaminaMax, ticksDesdeGasto: 999,
    estado: 'libre', t: 0, dur: 0, ataque: null, encadenarPedido: null,
    bloqueando: false, bloqueoInicio: -999, dirBloqueo: 'derecha', dirComando: 'derecha',
    contraHasta: -1, esquivaDir: v3(), patadaAcerto: false, pareja: -1, rival: -1,
    pose, posePrev: pose, hoja, hojaPrev: { ...hoja },
    stats: { golpes: 0, recibidos: 0, bloqueos: 0, paradas: 0, fintas: 0, patadas: 0, huecos: 0, resbalones: 0, choques: 0, desarmes: 0, danio: 0 },
  };
}

/** ¿Usa el escudo en el brazo? Solo con armas de una mano, la daga o los puños. */
export function usaEscudo(l: Luchador): boolean {
  return !!l.escudo && (l.arma.clase === 'una_mano' || l.arma.clase === 'daga');
}

/** Peso que carga: la armadura y, si lo usa, el escudo (cansa antes y recupera más despacio). */
export function pesoCargado(l: Luchador): number {
  return l.armadura.peso + (usaEscudo(l) ? l.escudo!.peso : 0);
}

/** Alcance útil del arma en el agarre actual (de centro a centro), para la IA y las pruebas. */
export function alcanceArma(l: Luchador): number {
  const ag = l.arma.agarres[l.agarre];
  const brazo: Record<ClaseArma, number> = { una_mano: 0.62, dos_manos: 0.55, asta: 0.45, daga: 0.58 };
  return l.arma.largoHoja + brazo[l.arma.clase] + (ag?.alcance ?? 0);
}

/** Hoja en coordenadas del mundo: desde la cruz (o la mano delantera) hasta la punta. */
export function hojaMundo(pos: Vec3, yaw: number, pose: PoseArma, arma: Arma, agarre = 'normal'): Hoja {
  const cruz = { x: pose.mango.x + pose.dir.x * 0.06, y: pose.mango.y + pose.dir.y * 0.06, z: pose.mango.z + pose.dir.z * 0.06 };
  // A media espada la mano izquierda agarra la hoja: la punta queda más cerca.
  const L = arma.largoHoja + 0.06 + Math.min(0, arma.agarres[agarre]?.alcance ?? 0);
  const punta = { x: pose.mango.x + pose.dir.x * L, y: pose.mango.y + pose.dir.y * L, z: pose.mango.z + pose.dir.z * L };
  return { mango: localAMundo(pos, yaw, cruz), punta: localAMundo(pos, yaw, punta) };
}

export interface ZonaCuerpo { zona: Zona; a: Vec3; b: Vec3; r: number; hueco?: Hueco; desde?: 'frente' | 'detras' | 'todos' }

type DefHueco = { zona: string; lados?: boolean; a: number[]; b: number[]; r: number; desde: string };
const HUECOS_DEF = Object.entries(REGLAS.huecos).filter(([k]) => !k.startsWith('_')) as [Hueco, DefHueco][];

/** Volúmenes de impacto del cuerpo (espacio local, origen en los pies). Las manos siguen al mango. */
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

/** Volúmenes pequeños de los huecos de la armadura; `precision` agranda el radio (media espada, daga, lanza). */
export function huecosLocales(precision = 1): ZonaCuerpo[] {
  const res: ZonaCuerpo[] = [];
  for (const [h, d] of HUECOS_DEF) {
    const lados = d.lados ? [1, -1] : [1];
    for (const s of lados) {
      res.push({
        zona: d.zona as Zona, hueco: h, desde: d.desde as ZonaCuerpo['desde'], r: d.r * precision,
        a: { x: d.a[0]! * s, y: d.a[1]!, z: d.a[2]! }, b: { x: d.b[0]! * s, y: d.b[1]!, z: d.b[2]! },
      });
    }
  }
  return res;
}

export function zonasMundo(pos: Vec3, yaw: number, pose: PoseArma, patadaExtendida = 0): ZonaCuerpo[] {
  return zonasLocales(pose, patadaExtendida).map((z) => ({ zona: z.zona, a: localAMundo(pos, yaw, z.a), b: localAMundo(pos, yaw, z.b), r: z.r }));
}
export function huecosMundo(pos: Vec3, yaw: number, precision = 1): ZonaCuerpo[] {
  return huecosLocales(precision).map((z) => ({ ...z, a: localAMundo(pos, yaw, z.a), b: localAMundo(pos, yaw, z.b) }));
}

export const ESPEJO: Record<Direccion, Direccion> = { arriba: 'arriba', abajo: 'abajo', izquierda: 'derecha', derecha: 'izquierda' };
