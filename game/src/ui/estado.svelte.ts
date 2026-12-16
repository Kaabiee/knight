import type { Direccion, DireccionAtaque } from '../core/comandos.ts';
import type { Dificultad, ModoAsistencia } from '../combat/datos.ts';
import type { PensamientoIA } from '../ai/duelo-ia.ts';
import type { DefinicionCaballero } from '../characters/equipo.ts';

export type Pantalla = 'cargando' | 'menu' | 'juego' | 'pausa' | 'fin' | 'armeria';
export type ModoPartida = 'duelo' | 'espectador' | 'repeticion';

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
  ambiente: 'atardecer' as string,
  fov: 82,
  sacudidas: true,
  volumen: 0.7,
  sensibilidad: 1,
};
export type Opciones = typeof opcionesBase;
function cargar(): Opciones {
  try {
    return { ...opcionesBase, ...(JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Opciones>) };
  } catch {
    return { ...opcionesBase };
  }
}
export function guardarOpciones(o: Opciones): void {
  localStorage.setItem(CLAVE, JSON.stringify(o));
}

export interface HudLuchador { nombre: string; vida: number; estamina: number; estado: string }

export const ui = $state({
  pantalla: 'cargando' as Pantalla,
  modo: 'duelo' as ModoPartida,
  backend: '',
  error: '',
  opciones: cargar(),
  hud: {
    jugador: { nombre: '', vida: 100, estamina: 100, estado: 'libre' } as HudLuchador,
    rival: { nombre: '', vida: 100, estamina: 100, estado: 'libre' } as HudLuchador,
    victorias: [0, 0] as [number, number],
    asalto: 1,
    miDir: 'derecha' as Direccion,
    bloqueando: false,
    dirRival: null as DireccionAtaque | null,
    contraataque: false,
    fijado: false,
    camara: 'tercera',
    ganador: -1,
    capturado: false,
    usandoMando: false,
  },
  mensaje: { texto: '', sub: '', id: 0 },
  depuracion: { panelIA: false, ia: null as PensamientoIA | null, camaraLenta: 1, hitboxes: false, libre: false },
  repeticion: { disponible: false, progreso: 0 },
  /** Caballeros guardados en este navegador (Armería). */
  caballeros: [] as DefinicionCaballero[],
  armeria: { ms: 0, editando: null as DefinicionCaballero | null },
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
};

export function avisar(texto: string, sub = ''): void {
  ui.mensaje = { texto, sub, id: ui.mensaje.id + 1 };
}
