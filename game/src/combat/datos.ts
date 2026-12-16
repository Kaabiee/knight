import armasJson from '../data/armas.json';
import reglasJson from '../data/reglas.json';
import asistenciaJson from '../data/asistencia.json';
import armadurasJson from '../data/armaduras.json';
import iaJson from '../data/ia.json';
import type { TipoDanio, Zona } from '../core/comandos.ts';

export type Proteccion = 'ninguna' | 'acolchado' | 'malla' | 'placas';
export interface TiemposAtaque { preparacion: number; golpe: number; recuperacion: number }
export interface Arma {
  nombre: string; clase: string; peso: number; largoHoja: number; largoMango: number;
  danio: Record<TipoDanio, number>;
  tiempos: { corte: TiemposAtaque; estocada: TiemposAtaque };
  estamina: { corte: number; estocada: number };
  empujeBloqueo: number;
}
export interface Armadura { nombre: string; peso: number; zonas: Record<Zona, Proteccion[]>; huecos: Zona[] }
export type ModoAsistencia = 'asistido' | 'clasico' | 'maestro';
export interface Asistencia { nombre: string; direccionBloqueo: 'auto' | 'manual'; indicador: 'siempre' | 'inicio' | 'ninguno'; fijarAuto: boolean; ventanaParadaTicks: number }
export type Dificultad = 'escudero' | 'caballero' | 'campeon' | 'maestro_armas';
export interface PerfilIA { nombre: string; reaccionMs: number; probBloqueo: number; probParada: number; probFinta: number; agresividad: number; errorDireccion: number }

export type Reglas = typeof reglasJson;
export const REGLAS: Reglas = reglasJson;
export const ARMAS = armasJson as Record<string, Arma>;
export const ASISTENCIA = asistenciaJson as Record<ModoAsistencia, Asistencia>;
export const ARMADURAS = Object.fromEntries(Object.entries(armadurasJson).filter(([k]) => !k.startsWith('_'))) as Record<string, Armadura>;
export const PERFILES_IA = iaJson as Record<Dificultad, PerfilIA>;
