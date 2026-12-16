import controlesJson from '../data/controles.json';
import type { Direccion } from './comandos.ts';

export type Accion = Exclude<keyof typeof controlesJson, '_nota'>;
type Mapa = Record<Accion, string[]>;

const CLAVE_GUARDADO = 'liza.controles';

/** Carga las teclas: las del archivo de datos, con las que el jugador haya reasignado encima. */
function cargarMapa(): Mapa {
  const base = Object.fromEntries(Object.entries(controlesJson).filter(([k]) => k !== '_nota')) as Mapa;
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_GUARDADO) ?? '{}') as Partial<Mapa>;
    return { ...base, ...guardado };
  } catch {
    return base;
  }
}

/**
 * Entrada de teclado, ratón (con Pointer Lock) y control (Gamepad API).
 * Acumula las pulsaciones entre pasos de simulación para que ninguna se pierda.
 */
export class Entrada {
  mapa: Mapa = cargarMapa();
  sensibilidad = 0.0022;
  /** Giro acumulado de la vista (radianes). */
  yaw = 0;
  pitch = -0.08;
  /** Dirección de ataque o guardia que marca el ratón o el stick derecho. */
  dir: Direccion = 'derecha';
  bloqueado = false;
  /** Vector reciente del ratón (decae): decide la dirección. */
  private vecX = 0;
  private vecY = 0;
  private mantenidas = new Set<string>();
  private pulsadas = new Set<string>();
  private oyentesPulsacion = new Map<Accion, () => void>();
  private gamepadPrev: boolean[] = [];
  usandoMando = false;

  constructor(private readonly lienzo: HTMLElement) {
    window.addEventListener('keydown', this.alBajar);
    window.addEventListener('keyup', this.alSubir);
    window.addEventListener('blur', () => this.mantenidas.clear());
    lienzo.addEventListener('mousedown', this.alRatonBajar);
    window.addEventListener('mouseup', this.alRatonSubir);
    window.addEventListener('mousemove', this.alMover);
    lienzo.addEventListener('wheel', this.alRueda, { passive: false });
    lienzo.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.bloqueado = document.pointerLockElement === this.lienzo;
      if (!this.bloqueado) this.mantenidas.clear();
    });
  }

  capturarRaton(): void {
    if (document.pointerLockElement === this.lienzo) return;
    // Sin un gesto del jugador el navegador lo rechaza: no es un error, solo se espera al clic.
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    try {
      const r = this.lienzo.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void> | undefined;
      r?.catch?.(() => {
        try {
          (this.lienzo.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
        } catch { /* sin captura hasta el próximo clic */ }
      });
    } catch { /* idem */ }
  }

  /** Llama a `fn` cada vez que se pulsa la acción (para acciones de interfaz: cámara, pausa, depuración). */
  alPulsar(accion: Accion, fn: () => void): void {
    this.oyentesPulsacion.set(accion, fn);
  }

  private codigoAAcciones(codigo: string): Accion[] {
    return (Object.keys(this.mapa) as Accion[]).filter((a) => this.mapa[a].includes(codigo));
  }

  private presionar(codigo: string): void {
    if (!this.mantenidas.has(codigo)) {
      this.pulsadas.add(codigo);
      for (const a of this.codigoAAcciones(codigo)) this.oyentesPulsacion.get(a)?.();
    }
    this.mantenidas.add(codigo);
  }

  private alBajar = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    const acciones = this.codigoAAcciones(e.code);
    if (acciones.length && (this.bloqueado || acciones.some((a) => a.startsWith('dep') || a === 'camara'))) e.preventDefault();
    if (e.code === 'Tab') e.preventDefault();
    this.usandoMando = false;
    this.presionar(e.code);
  };
  private alSubir = (e: KeyboardEvent): void => {
    this.mantenidas.delete(e.code);
  };
  private alRatonBajar = (e: MouseEvent): void => {
    if (!this.bloqueado) return;
    e.preventDefault();
    this.usandoMando = false;
    this.presionar(`Raton${e.button}`);
  };
  private alRatonSubir = (e: MouseEvent): void => {
    this.mantenidas.delete(`Raton${e.button}`);
  };
  private alRueda = (e: WheelEvent): void => {
    if (!this.bloqueado) return;
    e.preventDefault();
    const c = e.deltaY < 0 ? 'RuedaArriba' : 'RuedaAbajo';
    this.pulsadas.add(c);
    for (const a of this.codigoAAcciones(c)) this.oyentesPulsacion.get(a)?.();
  };
  private alMover = (e: MouseEvent): void => {
    if (!this.bloqueado) return;
    this.yaw -= e.movementX * this.sensibilidad;
    this.pitch = Math.max(-1.2, Math.min(1.0, this.pitch - e.movementY * this.sensibilidad));
    this.vecX += e.movementX;
    this.vecY += e.movementY;
    this.actualizarDireccion();
  };

  private actualizarDireccion(): void {
    const m = Math.hypot(this.vecX, this.vecY);
    if (m < 14) return;
    if (Math.abs(this.vecX) > Math.abs(this.vecY)) this.dir = this.vecX > 0 ? 'derecha' : 'izquierda';
    else this.dir = this.vecY < 0 ? 'arriba' : 'abajo';
  }

  /** Lo llama cada cuadro: decae el vector del ratón y lee el control. */
  actualizar(dt: number): void {
    const k = Math.exp(-dt / 0.09);
    this.vecX *= k;
    this.vecY *= k;
    this.leerMando(dt);
  }

  mantenida(a: Accion): boolean {
    return this.mapa[a].some((c) => this.mantenidas.has(c));
  }
  /** ¿Se pulsó desde el último paso? (consume la pulsación) */
  pulsada(a: Accion): boolean {
    return this.mapa[a].some((c) => this.pulsadas.has(c));
  }
  /** Al final de cada paso de simulación. */
  consumir(): void {
    this.pulsadas.clear();
  }

  eje(): { x: number; z: number } {
    let x = (this.mantenida('derecha') ? 1 : 0) - (this.mantenida('izquierda') ? 1 : 0);
    let z = (this.mantenida('adelante') ? 1 : 0) - (this.mantenida('atras') ? 1 : 0);
    if (this.ejeMando.x !== 0 || this.ejeMando.z !== 0) { x = this.ejeMando.x; z = this.ejeMando.z; }
    return { x, z };
  }

  // --- Control (Gamepad API, mapeo estándar de Xbox / PlayStation) ---
  private ejeMando = { x: 0, z: 0 };
  private static readonly BOTONES: Record<number, string> = {
    0: 'Mando:A', 1: 'Mando:B', 2: 'Mando:X', 3: 'Mando:Y', 4: 'Mando:LB', 5: 'Mando:RB', 6: 'Mando:LT', 7: 'Mando:RT',
    8: 'Mando:View', 9: 'Mando:Menu', 10: 'Mando:L3', 11: 'Mando:R3', 12: 'Mando:Arriba', 13: 'Mando:Abajo', 14: 'Mando:Izquierda', 15: 'Mando:Derecha',
  };
  private static readonly ACCIONES_MANDO: Partial<Record<Accion, string>> = {
    esquivar: 'Mando:A', patada: 'Mando:B', finta: 'Mando:LB', estocada: 'Mando:RB', bloquear: 'Mando:LT', atacar: 'Mando:RT',
    correr: 'Mando:L3', camara: 'Mando:Arriba', pausa: 'Mando:Menu', fijar: 'Mando:R3', hombro: 'Mando:Derecha',
    agarre: 'Mando:Y', secundaria: 'Mando:Izquierda', gesto: 'Mando:Abajo', radial: 'Mando:X',
  };

  private leerMando(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = [...pads].find((p) => p && p.connected);
    if (!pad) { this.ejeMando = { x: 0, z: 0 }; return; }
    for (const [a, b] of Object.entries(Entrada.ACCIONES_MANDO) as [Accion, string][]) if (!this.mapa[a].includes(b)) this.mapa[a] = [...this.mapa[a], b];
    const zm = (v: number) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    const lx = zm(pad.axes[0] ?? 0), ly = zm(pad.axes[1] ?? 0), rx = zm(pad.axes[2] ?? 0), ry = zm(pad.axes[3] ?? 0);
    this.ejeMando = { x: lx, z: -ly };
    if (lx || ly || rx || ry) this.usandoMando = true;
    this.yaw -= rx * 3.2 * dt;
    this.pitch = Math.max(-1.2, Math.min(1.0, this.pitch - ry * 2.2 * dt));
    if (Math.hypot(rx, ry) > 0.5) {
      if (Math.abs(rx) > Math.abs(ry)) this.dir = rx > 0 ? 'derecha' : 'izquierda';
      else this.dir = ry < 0 ? 'arriba' : 'abajo';
    }
    pad.buttons.forEach((b, i) => {
      const nombre = Entrada.BOTONES[i];
      if (!nombre) return;
      const ahora = b.pressed || b.value > 0.5;
      if (ahora && !this.gamepadPrev[i]) { this.usandoMando = true; this.presionar(nombre); }
      if (!ahora && this.gamepadPrev[i]) this.mantenidas.delete(nombre);
      this.gamepadPrev[i] = ahora;
    });
  }

  /** Vibración del control en los golpes (si el control la admite). */
  vibrar(fuerza: number, ms: number): void {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
    const act = (pad as unknown as { vibrationActuator?: { playEffect: (t: string, o: object) => Promise<unknown> } })?.vibrationActuator;
    act?.playEffect('dual-rumble', { duration: ms, strongMagnitude: fuerza, weakMagnitude: fuerza * 0.6 }).catch(() => {});
  }
}
