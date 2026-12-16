import armasJson from '../data/armas.json';
import escudosJson from '../data/escudos.json';
import reglasJson from '../data/reglas.json';
import asistenciaJson from '../data/asistencia.json';
import armadurasJson from '../data/armaduras.json';
import iaJson from '../data/ia.json';
import personalidadesJson from '../data/personalidades.json';
import type { TipoDanio, Zona } from '../core/comandos.ts';

export type Proteccion = 'ninguna' | 'acolchado' | 'malla' | 'placas';
export type Hueco = 'rendija' | 'axila' | 'ingle' | 'corva';
export const HUECOS: readonly Hueco[] = ['rendija', 'axila', 'ingle', 'corva'];
export type ClaseArma = 'una_mano' | 'dos_manos' | 'asta' | 'daga';
export interface TiemposAtaque { preparacion: number; golpe: number; recuperacion: number }
export interface GolpeArma { tipo: TipoDanio; danio: number }
export interface Agarre {
  nombre: string;
  corte?: GolpeArma;
  estocada?: GolpeArma;
  /** Metros que se suman o restan al alcance. */
  alcance?: number;
  precision?: number;
  /** Multiplicador de los tiempos de preparación. */
  tiempo?: number;
  aturde?: boolean;
  gancho?: boolean;
}
export interface Arma {
  nombre: string;
  clase: ClaseArma;
  peso: number;
  largoHoja: number;
  largoMango: number;
  /** Fracción de la hoja, desde la punta, que hace el daño completo (armas de cabeza). */
  cabeza: number;
  precision: number;
  desarme: number;
  empujeBloqueo: number;
  costeBloqueoRival: number;
  agarres: Record<string, Agarre>;
  variantes?: Record<string, { nombre: string } & Record<string, Partial<Agarre> | string>>;
  tiempos: { corte: TiemposAtaque; estocada: TiemposAtaque };
  estamina: { corte: number; estocada: number };
  receta?: Record<string, string | number>;
  oculta?: boolean;
}
export interface Escudo {
  nombre: string; peso: number; anguloExtra: number; costeBloqueo: number; ventanaParadaExtra: number;
  cubre: Zona[]; probCubrir: number; golpe: { alcance: number; danio: number; estaminaRival: number };
}
export interface Armadura { nombre: string; peso: number; zonas: Record<Zona, Proteccion[]>; huecos: Hueco[] }
export type ModoAsistencia = 'asistido' | 'clasico' | 'maestro';
export interface Asistencia { nombre: string; direccionBloqueo: 'auto' | 'manual'; indicador: 'siempre' | 'inicio' | 'ninguno'; fijarAuto: boolean; ventanaParadaTicks: number }
export type Dificultad = 'escudero' | 'caballero' | 'campeon' | 'maestro_armas';
export interface PerfilIA {
  nombre: string; reaccionMs: number; probBloqueo: number; probParada: number; probFinta: number; agresividad: number;
  errorDireccion: number; errorTiempo: number; olvido: number; adaptacion: number; anticipacion: number; usaHuecos: number;
}
export type Personalidad = 'equilibrado' | 'agresivo' | 'defensivo' | 'contragolpeador' | 'fintador' | 'bruto' | 'paciente';
export interface PerfilPersonalidad {
  nombre: string; atacar: number; bloquear: number; contraatacar: number; rodear: number; retroceder: number; patear: number;
  finta: number; estocada: number; distancia: number; paciencia: number; remata: number; paradas?: number;
}

export type Reglas = typeof reglasJson;
export const REGLAS: Reglas = reglasJson;
const sinNotas = <T>(o: object): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_'))) as Record<string, T>;
export const ARMAS = sinNotas<Arma>(armasJson);
/** Las armas que se pueden elegir (sin los puños). */
export const ARMAS_DEMO = Object.keys(ARMAS).filter((k) => !ARMAS[k]!.oculta);
export const ESCUDOS = sinNotas<Escudo>(escudosJson);
export const ASISTENCIA = asistenciaJson as Record<ModoAsistencia, Asistencia>;
export const ARMADURAS = sinNotas<Armadura>(armadurasJson);
export const PERFILES_IA = sinNotas<PerfilIA>(iaJson) as Record<Dificultad, PerfilIA>;
export const PERSONALIDADES = sinNotas<PerfilPersonalidad>(personalidadesJson) as Record<Personalidad, PerfilPersonalidad>;

/** Reglas configurables de una partida (sección 12). */
export type CondicionVictoria = 'muerte' | 'rendicion' | 'primeraSangre';
export interface ReglasPartida {
  asaltos: number;
  tiempoAsaltoSeg: number;
  danio: number;
  victoria: CondicionVictoria;
  remates: boolean;
  sangre: boolean;
}
export const REGLAS_PARTIDA_BASE: ReglasPartida = {
  asaltos: reglasJson.partida.asaltos, tiempoAsaltoSeg: reglasJson.partida.tiempoAsaltoSeg, danio: reglasJson.partida.danio,
  victoria: reglasJson.partida.victoria as CondicionVictoria, remates: reglasJson.partida.remates, sangre: reglasJson.partida.sangre,
};

/** Arma con la variante de cabeza aplicada (por ejemplo, el hacha de armas con hoja de hacha en vez de martillo). */
export function armaConVariante(id: string, variante?: string): Arma {
  const base = ARMAS[id];
  if (!base) throw new Error(`Arma desconocida: ${id}`);
  const v = variante ? base.variantes?.[variante] : undefined;
  if (!v) return base;
  const agarres = structuredClone(base.agarres);
  for (const [k, cambios] of Object.entries(v)) {
    if (k === 'nombre' || typeof cambios === 'string' || !agarres[k]) continue;
    Object.assign(agarres[k]!, cambios);
  }
  return { ...base, agarres };
}

/** Golpe que hace un arma con su agarre actual: tipo de daño y daño base. */
export function golpeDe(arma: Arma, agarre: string, tipo: 'corte' | 'estocada'): GolpeArma {
  const a = arma.agarres[agarre] ?? arma.agarres.normal!;
  return a[tipo] ?? arma.agarres.normal![tipo]!;
}
