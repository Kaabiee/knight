import type { Direccion, DireccionAtaque } from '../core/comandos.ts';
import type { CondicionVictoria, Dificultad, ModoAsistencia } from '../combat/datos.ts';
import type { PensamientoIA } from '../ai/duelo-ia.ts';
import type { DefinicionCaballero } from '../characters/equipo.ts';

export type Pantalla = 'cargando' | 'menu' | 'juego' | 'pausa' | 'fin' | 'armeria' | 'torneo' | 'ceremonia';
/** Modos de juego (F7). Los cinco primeros los juega el jugador; los otros dos solo se miran. */
export type ModoPartida = 'duelo' | 'equipos' | 'todos' | 'torneo' | 'entrenamiento' | 'espectador' | 'repeticion';
export type SubmodoEntrenamiento = 'tutorial' | 'poste' | 'maniqui' | 'libre';

export const MODOS_JUGADOR: ModoPartida[] = ['duelo', 'equipos', 'todos', 'torneo', 'entrenamiento'];
export const jugando = (m: ModoPartida) => MODOS_JUGADOR.includes(m);

const CLAVE = 'liza.opciones';
const opcionesBase = {
  asistencia: 'clasico' as ModoAsistencia,
  dificultad: 'caballero' as Dificultad,
  dificultadRival2: 'caballero' as Dificultad,
  camara: 'tercera' as 'primera' | 'tercera',
  armadura: 'maniqui_gambeson',
  /** Caballero del jugador y del rival (id de un guardado o de un prediseñado; 'azar' para el rival). */
  caballero: 'brigantina',
  caballeroRival: 'azar',
  /** Arma del jugador: la de su caballero (Armería) o una concreta. */
  arma: 'caballero',
  ambiente: 'atardecer' as string,
  fov: 82,
  sacudidas: true,
  volumen: 0.7,
  sensibilidad: 1,
  sangre: true,
  /** Reglas configurables (sección 12). */
  reglas: {
    asaltos: 3,
    tiempoAsaltoSeg: 0,
    danio: 1,
    victoria: 'muerte' as CondicionVictoria,
    remates: true,
    sangre: true,
  },
  /** Tamaño de los equipos (2 contra 2 en la liza, 3 contra 3 en el campo de la arena). */
  tamEquipo: 2,
  /** Rivales en todos contra todos (2 a 5). */
  rivalesTodos: 3,
  armasPermitidas: 'todas' as 'todas' | 'espadas' | 'asta' | 'contundentes',
  epoca: 'todas' as 'todas' | 'xiii' | 'xv',
  entrenamiento: { submodo: 'tutorial' as SubmodoEntrenamiento, armadura: 'maniqui_placas', direccion: 'derecha' as DireccionAtaque },
};
export type Opciones = typeof opcionesBase;
function cargar(): Opciones {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Opciones>;
    return {
      ...opcionesBase, ...guardado,
      reglas: { ...opcionesBase.reglas, ...(guardado.reglas ?? {}) },
      entrenamiento: { ...opcionesBase.entrenamiento, ...(guardado.entrenamiento ?? {}) },
    };
  } catch {
    return structuredClone(opcionesBase);
  }
}
export function guardarOpciones(o: Opciones): void {
  localStorage.setItem(CLAVE, JSON.stringify(o));
}

export interface HudLuchador { nombre: string; vida: number; estamina: number; estado: string; equipo: number; arma: string; yo?: boolean }

export interface CombateTorneo { a: number; b: number; ganador: number; marcador: string }
export interface ParticipanteTorneo { id: string; nombre: string; apodo: string; casa: string; jugador: boolean }

export const ui = $state({
  pantalla: 'cargando' as Pantalla,
  modo: 'duelo' as ModoPartida,
  backend: '',
  error: '',
  opciones: cargar(),
  hud: {
    jugador: { nombre: '', vida: 100, estamina: 100, estado: 'libre', equipo: 0, arma: '' } as HudLuchador,
    rival: { nombre: '', vida: 100, estamina: 100, estado: 'libre', equipo: 1, arma: '' } as HudLuchador,
    /** Todos los luchadores (modos por equipos y todos contra todos). */
    todos: [] as HudLuchador[],
    numEquipos: 2,
    victorias: [0, 0] as number[],
    asaltosParaGanar: 2,
    asalto: 1,
    tiempo: -1,
    miDir: 'derecha' as Direccion,
    bloqueando: false,
    dirRival: null as DireccionAtaque | null,
    contraataque: false,
    fijado: false,
    camara: 'tercera',
    ganador: -1,
    miEquipo: 0,
    capturado: false,
    usandoMando: false,
    agarre: '',
    /** Hay un rival rendido al alcance: ataca para rematar, G para perdonar. */
    rendidoCerca: false,
    /** Arma en el suelo al alcance (R para recogerla). */
    armaCerca: '',
  },
  radial: { abierto: false, opcion: 'arriba' as Direccion },
  mensaje: { texto: '', sub: '', id: 0 },
  depuracion: { panelIA: false, ia: null as PensamientoIA | null, iaSel: 1, camaraLenta: 1, hitboxes: false, libre: false },
  repeticion: { disponible: false, progreso: 0 },
  /** Caballeros guardados en este navegador (Armería). */
  caballeros: [] as DefinicionCaballero[],
  armeria: { ms: 0, editando: null as DefinicionCaballero | null },
  torneo: {
    participantes: [] as ParticipanteTorneo[],
    rondas: [] as CombateTorneo[][],
    ronda: 0,
    eliminado: false,
    campeon: -1,
  },
  entrenamiento: { paso: 0, total: 0, titulo: '', texto: '', hecho: false, ultimoGolpe: '' },
});

export const acciones = {
  empezar: (_modo: ModoPartida) => {},
  reanudar: () => {},
  revancha: () => {},
  verRepeticion: () => {},
  descargarRepeticion: () => {},
  menu: () => {},
  escenaPrueba: () => {},
  abrirArmeria: (_id?: string) => {},
  cerrarArmeria: () => {},
  armeriaMostrar: (_d: DefinicionCaballero) => {},
  armeriaEnfocar: (_e: string) => {},
  armeriaCarta: async (_d: DefinicionCaballero): Promise<void> => {},
  torneoNuevo: () => {},
  torneoSiguiente: () => {},
  entrenamientoSaltar: () => {},
};

export function avisar(texto: string, sub = ''): void {
  ui.mensaje = { texto, sub, id: ui.mensaje.id + 1 };
}
