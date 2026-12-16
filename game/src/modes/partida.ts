import * as THREE from 'three/webgpu';
import { IADuelo, NOMBRES_ORDENES, type Orden } from '../ai/duelo-ia.ts';
import { Sonidos } from '../audio/sonidos.ts';
import { Heraldo } from '../audio/heraldo.ts';
import { Camaras } from '../camera/camaras.ts';
import { BucleFijo } from '../core/bucle.ts';
import { comandoVacio, type Comando, type Direccion } from '../core/comandos.ts';
import { Entrada } from '../core/entrada.ts';
import type { EventoJuego, Vec3 } from '../core/eventos.ts';
import { difAngulo, yawHacia } from '../core/matematica.ts';
import { Rng } from '../core/rng.ts';
import { ARMAS, ASISTENCIA, PERFILES_IA, PERSONALIDADES, type Dificultad, type Personalidad } from '../combat/datos.ts';
import { crearRenderer } from '../render/renderer.ts';
import { PipelineRender, PRESETS, calidadInicial, type Calidad } from '../render/pipeline.ts';
import type { Armeria, Enfoque } from './armeria.ts';
import { listarGuardados, resolverDefinicion } from '../characters/almacen.ts';
import { PREDISENADOS, armaDe, armaduraDeEquipo, definicionDeClave, type DefinicionCaballero } from '../characters/equipo.ts';
import { descargar } from '../camera/modo-foto.ts';
import { Arena } from '../world/arena.ts';
import { AMBIENTES, ControlAmbiente, type NombreAmbiente } from '../world/ambientes.ts';
import { Huellas } from '../world/huellas.ts';
import { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import { cargarArmadura, type PiezaCargada } from '../characters/cargar-armadura.ts';
import { PanelDepuracion } from '../render/panel-depuracion.ts';
import { VistaDuelo } from '../render/vista-duelo.ts';
import { Grabador, Reproductor, type Grabacion } from '../replay/grabacion.ts';
import { acciones, avisar, jugando, ui, type ModoPartida } from '../ui/estado.svelte.ts';
import { Duelo, iniciarFisica, type ConfigDuelo, type ConfigLuchador } from './duelo.ts';
import { RONDAS, luchadorRival, presentacion, simularCombate, sortearCuadro, type RivalTorneo } from './torneo.ts';
import { REGLAS_TORNEO } from './torneo.ts';
import { PASOS_TUTORIAL, Tutorial, comandoManiqui, describirGolpe } from './entrenamiento.ts';

const NOMBRES_IA = ['Sir Aldric de Varcastro', 'Dama Ysolde', 'Sir Brannoc el Gris', 'Sir Corwen de las Marcas', 'Sir Ponce de Almenara', 'Dama Urraca', 'Sir Fadrique el Mozo', 'Sir Gonzalo de Torres'];
const ARMAS_GRUPO = {
  todas: ['espada_armas', 'espada_larga', 'hacha_armas', 'maza', 'martillo', 'lanza', 'alabarda', 'daga_rondel'],
  espadas: ['espada_armas', 'espada_larga', 'daga_rondel'],
  asta: ['hacha_armas', 'lanza', 'alabarda'],
  contundentes: ['maza', 'martillo', 'hacha_armas'],
};
const ARMAS_EPOCA = {
  todas: ARMAS_GRUPO.todas,
  xiii: ['espada_armas', 'hacha_armas', 'maza', 'lanza', 'daga_rondel'],
  xv: ['espada_larga', 'hacha_armas', 'martillo', 'alabarda', 'daga_rondel', 'maza'],
};
/** Orden de cada tecla 1–4 y de cada dirección del menú radial. */
const ORDENES_TECLA: Exclude<Orden, 'ninguna'>[] = ['atacar', 'defender', 'agrupar', 'herido'];
const ORDENES_RADIAL: Record<Direccion, Exclude<Orden, 'ninguna'>> = { arriba: 'atacar', abajo: 'defender', derecha: 'agrupar', izquierda: 'herido' };

/**
 * Une todo: simulación, IA, entrada, cámara, dibujo, sonido, interfaz, repeticiones y los modos de
 * juego (duelo, equipos, todos contra todos, torneo y entrenamiento). La simulación nunca sabe que
 * existe nada de esto.
 */
export class Partida {
  private renderer!: THREE.WebGPURenderer;
  private pipeline!: PipelineRender;
  private mats!: MaterialesArmadura;
  private bacinete: PiezaCargada | null = null;
  private escena = new THREE.Scene();
  private camaras!: Camaras;
  private entrada!: Entrada;
  private panel!: PanelDepuracion;
  private sonidos = new Sonidos();
  private heraldo = new Heraldo();
  private bucle!: BucleFijo;
  private duelo: Duelo | null = null;
  private vista: VistaDuelo | null = null;
  private ias: (IADuelo | null)[] = [];
  private grabador: Grabador | null = null;
  private reproductor: Reproductor | null = null;
  private ultimaGrabacion: Grabacion | null = null;
  private fijado = false;
  private modoCamaraJuego: 'primera' | 'tercera' = 'tercera';
  private velocidad = 1;
  private semillaBase = (Date.now() >>> 0) % 1_000_000;
  private desuscribir: (() => void) | null = null;
  private arena!: Arena;
  private ambiente!: ControlAmbiente;
  private huellas = new Huellas();
  private ambientePendiente: NombreAmbiente | null = null;
  private armeria: Armeria | null = null;
  private armeriaPendiente: DefinicionCaballero | null = null;
  private calidad: Calidad = 'alta';
  private canvas!: HTMLCanvasElement;
  /** El jugador lo maneja la IA (pruebas automáticas: ?autopiloto). */
  private autopiloto = false;
  /** Plano de cine del remate y presentación del torneo (marcas de tiempo en ms). */
  private cine: { hasta: number; a: number; b: number } | null = null;
  private introHasta = 0;
  private tutorial: Tutorial | null = null;
  private cuadro: (RivalTorneo | null)[] = [];
  private rivalTorneo: RivalTorneo | null = null;

  async iniciar(canvas: HTMLCanvasElement): Promise<void> {
    const params = new URLSearchParams(location.search);
    const lienzo = await crearRenderer(canvas);
    this.renderer = lienzo.renderer;
    ui.backend = lienzo.backend;
    this.camaras = new Camaras(window.innerWidth / window.innerHeight);
    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.camaras.camara.aspect = window.innerWidth / window.innerHeight;
      this.camaras.camara.updateProjectionMatrix();
      this.armeria?.ajustarTamano();
    });
    this.entrada = new Entrada(canvas);
    this.panel = new PanelDepuracion(this.renderer, lienzo.backend, lienzo.gpuTiempos);
    if (!params.has('stats')) this.panel.alternar();
    this.autopiloto = params.has('autopiloto');

    this.mats = new MaterialesArmadura();
    const calidad = (this.calidad = calidadInicial(lienzo.backend));
    this.canvas = canvas;
    this.pipeline = new PipelineRender(this.renderer, this.escena, this.camaras.camara, calidad);
    // La Gran Liza (F4): arena, público y ambiente (cielo, sol, niebla, fuegos, lluvia).
    this.arena = new Arena({ publico: !params.has('sinpublico') });
    this.escena.add(this.arena.grupo, this.huellas.malla);
    this.ambiente = new ControlAmbiente({
      renderer: this.renderer, escena: this.escena, arena: this.arena, pipeline: this.pipeline,
      humedadArmaduras: [this.mats.acero.u.humedad], sombras: PRESETS[calidad].sombras * 2,
    });
    const pedido = params.get('ambiente') as NombreAmbiente | null;
    if (pedido && AMBIENTES[pedido]) ui.opciones.ambiente = pedido;
    const [, , bacinete, , guardados] = await Promise.all([
      iniciarFisica(),
      this.ambiente.aplicar(ui.opciones.ambiente in AMBIENTES ? ui.opciones.ambiente as NombreAmbiente : 'atardecer'),
      cargarArmadura('/assets/armaduras/bacinete.glb', this.mats).catch(() => null),
      this.arena.listo(),
      listarGuardados(),
    ]);
    this.bacinete = bacinete;
    ui.caballeros = guardados;

    this.pipeline.ajustes.vineta.value = 0.22;
    this.panel.ponerExtra('Calidad', this.pipeline.calidad);
    this.velocidad = Number(params.get('velocidad') ?? 1) || 1;
    this.bucle = new BucleFijo(60, () => this.paso(), (alfa, dt) => this.dibujar(alfa, dt));
    this.configurarTeclas();
    this.configurarAcciones();

    // Escena de fondo del menú: dos caballeros de la IA peleando.
    this.nuevoDuelo('espectador', false);
    ui.pantalla = 'menu';

    const liza = ((window as unknown as { __liza: Record<string, unknown> }).__liza ??= {});
    Object.assign(liza, {
      escena: 'duelo',
      partida: this,
      empezar: (modo: ModoPartida) => acciones.empezar(modo),
      estado: () => this.estadoParaPruebas(),
    });
    this.renderer.setAnimationLoop((t) => this.bucle.cuadro(t));
    liza.listo = true;
    const modo = params.get('modo') as ModoPartida | null;
    if (modo === 'torneo') acciones.torneoNuevo();
    else if (modo && (jugando(modo) || modo === 'espectador')) acciones.empezar(modo);
  }

  private estadoParaPruebas() {
    const d = this.duelo;
    return d && {
      fase: d.fase, tick: d.tick, asalto: d.asalto, victorias: [...d.victorias], ganador: d.ganador, pantalla: ui.pantalla,
      vidas: d.luchadores.map((l) => l.vida), huella: d.huella(), modo: ui.modo, luchadores: d.luchadores.length,
      torneo: { ronda: ui.torneo.ronda, eliminado: ui.torneo.eliminado, campeon: ui.torneo.campeon },
      tutorial: this.tutorial?.paso ?? -1,
    };
  }

  private configurarAcciones(): void {
    acciones.empezar = (modo) => {
      this.sonidos.activar();
      this.nuevoDuelo(modo, true);
      ui.pantalla = 'juego';
      if (jugando(modo) && !this.autopiloto) this.entrada.capturarRaton();
    };
    acciones.reanudar = () => {
      ui.pantalla = 'juego';
      this.bucle.pausado = false;
      this.aplicarOpciones();
      if (jugando(ui.modo) && !this.autopiloto) this.entrada.capturarRaton();
    };
    acciones.revancha = () => {
      if (ui.modo === 'torneo') return acciones.menu();
      acciones.empezar(ui.modo === 'repeticion' ? 'duelo' : ui.modo);
    };
    acciones.menu = () => {
      document.exitPointerLock();
      this.heraldo.callar();
      this.bucle.pausado = false;
      this.cine = null;
      this.nuevoDuelo('espectador', false);
      ui.pantalla = 'menu';
    };
    acciones.verRepeticion = () => {
      if (!this.ultimaGrabacion) return;
      this.sonidos.activar();
      this.empezarRepeticion(this.ultimaGrabacion);
    };
    acciones.descargarRepeticion = () => {
      if (!this.ultimaGrabacion) return;
      const blob = new Blob([JSON.stringify(this.ultimaGrabacion)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `repeticion-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    };
    acciones.abrirArmeria = (id) => void this.abrirArmeria(id);
    acciones.cerrarArmeria = () => {
      this.armeria?.activar(false);
      ui.pantalla = 'menu';
    };
    acciones.armeriaMostrar = (d) => { this.armeriaPendiente = d; };
    acciones.armeriaEnfocar = (e) => this.armeria?.enfocar(e as Enfoque);
    acciones.armeriaCarta = async (d) => {
      if (!this.armeria) return;
      const { crearCarta } = await import('../characters/carta.ts');
      const retrato = await this.armeria.retrato();
      const blob = await crearCarta(d, retrato as unknown as CanvasImageSource);
      await descargar(`${d.nombre.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'caballero'}.png`, blob);
    };
    acciones.escenaPrueba = () => {
      location.search = '?escena=prueba';
    };
    acciones.torneoNuevo = () => this.torneoNuevo();
    acciones.torneoSiguiente = () => this.torneoSiguiente();
    acciones.entrenamientoSaltar = () => {
      if (this.tutorial && this.duelo) this.avanzarTutorial();
    };
  }

  private async abrirArmeria(id?: string): Promise<void> {
    if (!this.armeria) {
      const { Armeria } = await import('./armeria.ts');
      this.armeria = new Armeria(this.renderer, this.calidad, this.bacinete, this.canvas);
      await this.armeria.listo();
    }
    ui.armeria.editando = resolverDefinicion(id ?? ui.opciones.caballero, ui.caballeros);
    this.armeria.enfocar('completo', true);
    this.armeria.activar(true);
    ui.pantalla = 'armeria';
  }

  private configurarTeclas(): void {
    const e = this.entrada;
    e.alPulsar('camara', () => {
      if (ui.pantalla !== 'juego') return;
      if (jugando(ui.modo)) {
        this.modoCamaraJuego = this.modoCamaraJuego === 'primera' ? 'tercera' : 'primera';
        if (this.camaras.modo !== 'libre') this.camaras.modo = this.modoCamaraJuego;
      } else {
        const orden = ['espectador', 'tercera', 'primera'] as const;
        const i = orden.indexOf(this.camaras.modo as (typeof orden)[number]);
        this.camaras.modo = orden[(i + 1) % orden.length]!;
      }
    });
    e.alPulsar('hombro', () => (this.camaras.hombro *= -1));
    e.alPulsar('fijar', () => {
      if (!jugando(ui.modo)) return;
      this.fijado = !this.fijado;
    });
    e.alPulsar('pausa', () => this.pausar());
    e.alPulsar('depHitboxes', () => {
      ui.depuracion.hitboxes = !ui.depuracion.hitboxes;
      if (this.vista) this.vista.verDepuracion = ui.depuracion.hitboxes;
    });
    e.alPulsar('depCamaraLenta', () => {
      const pasos = [1, 0.5, 0.25, 0.1];
      ui.depuracion.camaraLenta = pasos[(pasos.indexOf(ui.depuracion.camaraLenta) + 1) % pasos.length]!;
      this.bucle.escalaTiempo = ui.depuracion.camaraLenta * this.velocidad;
    });
    e.alPulsar('depCamaraLibre', () => {
      ui.depuracion.libre = !ui.depuracion.libre;
      this.camaras.modo = ui.depuracion.libre ? 'libre' : jugando(ui.modo) ? this.modoCamaraJuego : 'espectador';
    });
    e.alPulsar('depPanelIA', () => (ui.depuracion.panelIA = !ui.depuracion.panelIA));
    e.alPulsar('depSiguienteIA', () => {
      // Recorre las IA de la partida para el panel de depuración.
      const ids = this.ias.map((ia, i) => (ia ? i : -1)).filter((i) => i >= 0);
      if (!ids.length) return;
      ui.depuracion.iaSel = ids[(ids.indexOf(ui.depuracion.iaSel) + 1) % ids.length]!;
    });
    e.alPulsar('depEstadisticas', () => this.panel.alternar());
    ORDENES_TECLA.forEach((o, k) => e.alPulsar(`orden${k + 1}` as 'orden1', () => this.ordenar(o)));
    document.addEventListener('pointerlockchange', () => {
      ui.hud.capturado = this.entrada.bloqueado;
      // Al soltar el ratón (Esc) se pausa la partida.
      if (!this.entrada.bloqueado && ui.pantalla === 'juego' && jugando(ui.modo) && !this.entrada.usandoMando && !this.autopiloto) this.pausar();
    });
    this.renderer.domElement.addEventListener('click', () => {
      if (ui.pantalla === 'juego' && jugando(ui.modo) && !this.autopiloto) this.entrada.capturarRaton();
    });
  }

  /** Órdenes rápidas al equipo (teclas 1–4 o menú radial con T). */
  private ordenar(orden: Exclude<Orden, 'ninguna'>): void {
    const d = this.duelo;
    if (!d || ui.modo !== 'equipos' || ui.pantalla !== 'juego') return;
    const yo = d.luchadores[0]!;
    const objetivo = yo.rival;
    let alguno = false;
    this.ias.forEach((ia, i) => {
      if (ia && i !== 0 && d.luchadores[i]!.equipo === yo.equipo) { ia.ordenar(orden, objetivo); alguno = true; }
    });
    if (alguno) avisar(NOMBRES_ORDENES[orden], orden === 'atacar' && objetivo >= 0 ? d.luchadores[objetivo]!.nombre : '');
  }

  private pausar(): void {
    if (ui.pantalla === 'juego') {
      if (!jugando(ui.modo)) return acciones.menu();
      ui.pantalla = 'pausa';
      this.bucle.pausado = true;
      document.exitPointerLock();
    } else if (ui.pantalla === 'pausa') {
      acciones.reanudar();
    }
  }

  private aplicarOpciones(): void {
    const o = ui.opciones;
    this.camaras.fovPrimera = o.fov;
    this.camaras.sacudidas = o.sacudidas;
    this.entrada.sensibilidad = 0.0022 * o.sensibilidad;
    this.sonidos.volumen = o.volumen;
    this.heraldo.volumen = o.volumen;
  }

  // --- Configuración de cada modo ---

  private armasPermitidas(): string[] {
    const o = ui.opciones;
    const lista = ARMAS_GRUPO[o.armasPermitidas].filter((a) => ARMAS_EPOCA[o.epoca].includes(a));
    return lista.length ? lista : ARMAS_GRUPO.todas;
  }

  private configJugador(equipo: number, forzarArma?: string): ConfigLuchador {
    const o = ui.opciones;
    const d = resolverDefinicion(o.caballero, ui.caballeros);
    const a = forzarArma ? { principal: forzarArma, secundaria: null, variante: undefined } : o.arma === 'caballero' ? armaDe(d) : { principal: o.arma, secundaria: null, variante: undefined };
    return {
      nombre: this.autopiloto ? 'Autopiloto' : 'Tú', arma: a.principal, secundaria: a.secundaria, varianteArma: a.variante,
      armadura: o.armadura, asistencia: o.asistencia, armaduraDatos: armaduraDeEquipo(d.equipo, d.nombre), definicion: d, equipo,
    };
  }

  /** Un caballero de la IA: prediseñado (o el rival elegido) con un arma permitida al azar. */
  private configIA(rng: Rng, equipo: number, usados: Set<string>, idDef?: string): ConfigLuchador {
    const pred = Object.keys(PREDISENADOS);
    const id = idDef ?? rng.elegir(pred);
    const d = resolverDefinicion(id, ui.caballeros);
    const propio = ui.caballeros.some((c) => c.id === d.id);
    const libres = NOMBRES_IA.filter((n) => !usados.has(n));
    const nombre = propio ? d.nombre : rng.elegir(libres.length ? libres : NOMBRES_IA);
    usados.add(nombre);
    const arma = propio && d.arma ? armaDe(d).principal : rng.elegir(this.armasPermitidas());
    return {
      nombre, arma, armadura: 'maniqui_gambeson', asistencia: 'clasico', equipo,
      armaduraDatos: armaduraDeEquipo(d.equipo, d.nombre), definicion: d,
    };
  }

  private configDuelo(modo: ModoPartida): ConfigDuelo {
    const o = ui.opciones;
    const semilla = (this.semillaBase = (this.semillaBase * 1103515245 + 12345) >>> 0);
    const rng = new Rng(semilla);
    const usados = new Set<string>();
    const reglas = { ...o.reglas };
    switch (modo) {
      case 'duelo':
        return { semilla, reglas, luchadores: [this.configJugador(0), this.configIA(rng, 1, usados, o.caballeroRival === 'azar' ? undefined : o.caballeroRival)] };
      case 'equipos': {
        const n = Math.max(2, Math.min(3, o.tamEquipo));
        const lista = [this.configJugador(0)];
        for (let i = 1; i < n; i++) lista.push(this.configIA(rng, 0, usados));
        for (let i = 0; i < n; i++) lista.push(this.configIA(rng, 1, usados));
        return { semilla, reglas, luchadores: lista, campo: n >= 3 ? 'arena' : 'liza' };
      }
      case 'todos': {
        const n = Math.max(2, Math.min(5, o.rivalesTodos));
        const lista = [this.configJugador(0)];
        for (let i = 1; i <= n; i++) lista.push(this.configIA(rng, i, usados));
        return { semilla, reglas, luchadores: lista, campo: 'arena' };
      }
      case 'torneo':
        return { semilla, reglas: { ...REGLAS_TORNEO, sangre: o.reglas.sangre }, luchadores: [this.configJugador(0), luchadorRival(this.rivalTorneo!, 1)] };
      case 'entrenamiento': {
        const e = o.entrenamiento;
        const tutorial = e.submodo === 'tutorial';
        const armadura = tutorial ? 'maniqui_placas' : e.armadura;
        const maestro: ConfigLuchador = e.submodo === 'libre'
          ? this.configIA(rng, 1, usados)
          : {
              nombre: tutorial ? 'El maestro de armas' : e.submodo === 'poste' ? 'Poste de práctica' : 'Maniquí',
              arma: e.submodo === 'poste' ? 'punos' : 'espada_larga', armadura, asistencia: 'clasico', equipo: 1,
              definicion: definicionDeClave(armadura), inmortal: true, escudo: null,
            };
        const jugador = this.configJugador(0, tutorial ? 'espada_larga' : undefined);
        jugador.inmortal = true;
        return { semilla, reglas: { asaltos: 1, victoria: 'muerte', tiempoAsaltoSeg: 0, remates: false }, luchadores: [jugador, maestro] };
      }
      default: {
        // Espectador (y fondo del menú): dos caballeros de la IA.
        const a = this.configIA(rng, 0, usados);
        const b = this.configIA(rng, 1, usados, o.caballeroRival === 'azar' ? undefined : o.caballeroRival);
        return { semilla, luchadores: [a, b] };
      }
    }
  }

  private personalidadAzar(rng: Rng): Personalidad {
    return rng.elegir(Object.keys(PERSONALIDADES) as Personalidad[]);
  }

  private nuevoDuelo(modo: ModoPartida, conSonido: boolean): void {
    this.aplicarOpciones();
    const config = this.configDuelo(modo);
    this.montarDuelo(new Duelo(config), modo, conSonido);
    const o = ui.opciones;
    const rng = new Rng(config.semilla ^ 0x5bd1e995);
    const fondo = modo === 'espectador' && !conSonido;
    this.ias = config.luchadores.map((c, i) => {
      if (i === 0 && jugando(modo) && !this.autopiloto) return null;
      if (modo === 'entrenamiento' && i > 0 && o.entrenamiento.submodo !== 'libre') return null;
      if (modo === 'torneo' && i === 1 && this.rivalTorneo) return new IADuelo(1, this.rivalTorneo.dificultad, config.semilla + 1, this.rivalTorneo.personalidad);
      const dif: Dificultad = fondo ? 'campeon' : modo === 'espectador' && i === 0 ? o.dificultadRival2 : i === 0 ? 'campeon' : o.dificultad;
      const ia = new IADuelo(i, dif, config.semilla + i * 7919, this.personalidadAzar(rng));
      // En los equipos, los aliados siguen al jugador (líder) y obedecen sus órdenes.
      if (modo === 'equipos' && c.equipo === 0 && i !== 0) ia.lider = 0;
      return ia;
    });
    ui.depuracion.iaSel = this.ias.findIndex((ia, i) => ia && i > 0);
    this.grabador = modo === 'entrenamiento' ? null : new Grabador(config);
    this.reproductor = null;
    this.tutorial = modo === 'entrenamiento' && o.entrenamiento.submodo === 'tutorial' ? new Tutorial() : null;
    ui.entrenamiento.ultimoGolpe = '';
    if (this.tutorial) this.mostrarPasoTutorial();
    if (modo === 'entrenamiento' && o.entrenamiento.submodo === 'libre') {
      ui.depuracion.hitboxes = true;
      this.vista!.verDepuracion = true;
    }
    if (conSonido && modo !== 'torneo') {
      this.sonidos.inicioAsalto();
      const rival = config.luchadores[1]!;
      const sub = modo === 'duelo' ? `contra ${rival.nombre} · ${PERFILES_IA[o.dificultad].nombre}`
        : modo === 'equipos' ? `${config.luchadores.length / 2} contra ${config.luchadores.length / 2}` : modo === 'todos' ? 'Todos contra todos' : '';
      if (modo !== 'entrenamiento') avisar('Asalto 1', sub);
    }
  }

  private empezarRepeticion(g: Grabacion): void {
    this.reproductor = new Reproductor(g);
    this.montarDuelo(this.reproductor.duelo, 'repeticion', true);
    this.ias = [];
    this.grabador = null;
    this.tutorial = null;
    ui.pantalla = 'juego';
    this.camaras.modo = 'espectador';
    document.exitPointerLock();
    avisar('Repetición');
  }

  private montarDuelo(d: Duelo, modo: ModoPartida, conSonido: boolean): void {
    this.desuscribir?.();
    this.duelo?.liberar();
    this.duelo = d;
    ui.modo = modo;
    if (!this.vista) this.vista = new VistaDuelo(this.escena, d, { mats: this.mats, bacinete: this.bacinete });
    else this.vista.cambiarDuelo(d);
    this.vista.verDepuracion = ui.depuracion.hitboxes;
    this.vista.sangreVisible = ui.opciones.sangre && d.partida.sangre;
    this.fijado = ASISTENCIA[ui.opciones.asistencia].fijarAuto;
    this.modoCamaraJuego = ui.opciones.camara;
    this.camaras.modo = ui.depuracion.libre ? 'libre' : jugando(modo) && !this.autopiloto ? this.modoCamaraJuego : 'espectador';
    this.camaras.distancia = d.luchadores.length > 2 ? 3.7 : 2.7;
    this.cine = null;
    this.entrada.yaw = d.luchadores[0]!.yaw;
    this.entrada.pitch = -0.08;
    this.bucle.escalaTiempo = ui.depuracion.camaraLenta * this.velocidad;
    this.bucle.pausado = false;
    ui.hud.ganador = -1;
    ui.hud.numEquipos = d.numEquipos;
    ui.hud.asaltosParaGanar = d.asaltosParaGanar;
    ui.hud.miEquipo = d.luchadores[0]!.equipo;
    this.actualizarHud(d);
    this.desuscribir = d.bus.onTodos((e) => conSonido && this.alEvento(e));
  }

  // --- Torneo ---

  private torneoNuevo(): void {
    const semilla = (this.semillaBase = (this.semillaBase * 1103515245 + 12345) >>> 0);
    this.cuadro = sortearCuadro(semilla);
    const yo = resolverDefinicion(ui.opciones.caballero, ui.caballeros);
    ui.torneo.participantes = this.cuadro.map((r) => r
      ? { id: r.id, nombre: r.nombre, apodo: r.apodo, casa: r.casa, jugador: false }
      : { id: 'jugador', nombre: ui.caballeros.some((c) => c.id === yo.id) ? yo.nombre : 'Tú', apodo: 'el aspirante', casa: '', jugador: true });
    ui.torneo.rondas = [[0, 2, 4, 6].map((a) => ({ a, b: a + 1, ganador: -1, marcador: '' }))];
    ui.torneo.ronda = 0;
    ui.torneo.eliminado = false;
    ui.torneo.campeon = -1;
    ui.pantalla = 'torneo';
    this.sonidos.activar();
    this.heraldo.decir('¡Oíd, oíd! Comienza el torneo de la Gran Liza de Varcastro.');
  }

  /** Juega la siguiente ronda: simula los combates de la IA y empieza el del jugador. */
  private torneoSiguiente(): void {
    const t = ui.torneo;
    const ronda = t.rondas[t.ronda];
    if (!ronda || t.campeon >= 0) return;
    let delJugador: (typeof ronda)[number] | null = null;
    ronda.forEach((c, k) => {
      if (c.ganador >= 0) return;
      if (!t.eliminado && (c.a === 0 || c.b === 0)) { delJugador = c; return; }
      const r = simularCombate(this.cuadro[c.a]!, this.cuadro[c.b]!, this.semillaBase + t.ronda * 31 + k);
      c.ganador = r.ganador === 0 ? c.a : c.b;
      c.marcador = r.marcador;
    });
    if (!delJugador) return this.cerrarRonda();
    const c = delJugador as (typeof ronda)[number];
    this.rivalTorneo = this.cuadro[c.a === 0 ? c.b : c.a]!;
    this.sonidos.activar();
    this.nuevoDuelo('torneo', true);
    ui.pantalla = 'juego';
    if (!this.autopiloto) this.entrada.capturarRaton();
    // Presentación: el heraldo anuncia a los dos y la cámara los rodea antes del primer asalto.
    const r = this.rivalTorneo;
    avisar(r.nombre, `${r.apodo} · ${RONDAS[t.ronda]}`);
    this.heraldo.decir(presentacion(r, ui.torneo.participantes[0]!.nombre, t.ronda));
    this.introHasta = performance.now() + (this.autopiloto ? 300 : 5500) / this.velocidad;
    this.camaras.modo = 'espectador';
  }

  /** Resultado del combate del jugador en el torneo. */
  private torneoResultado(gano: boolean, marcador: string): void {
    const t = ui.torneo;
    const c = t.rondas[t.ronda]?.find((x) => x.a === 0 || x.b === 0);
    if (!c) return;
    c.ganador = gano ? 0 : c.a === 0 ? c.b : c.a;
    c.marcador = c.a === 0 ? marcador : marcador.split('–').reverse().join('–');
    if (!gano) t.eliminado = true;
    this.cerrarRonda();
  }

  private cerrarRonda(): void {
    const t = ui.torneo;
    const ronda = t.rondas[t.ronda]!;
    if (ronda.some((c) => c.ganador < 0)) return;
    const ganadores = ronda.map((c) => c.ganador);
    if (ganadores.length === 1) {
      t.campeon = ganadores[0]!;
      const nombre = t.participantes[t.campeon]!.nombre;
      this.heraldo.decir(t.campeon === 0 ? `¡${nombre}, campeón de la Gran Liza de Varcastro! ¡Honor y gloria!` : `¡${nombre} gana el torneo de la Gran Liza!`);
      return;
    }
    const siguiente = [];
    for (let i = 0; i < ganadores.length; i += 2) siguiente.push({ a: ganadores[i]!, b: ganadores[i + 1]!, ganador: -1, marcador: '' });
    t.rondas.push(siguiente);
    t.ronda++;
    // Eliminado el jugador, el resto del torneo se resuelve de una vez.
    if (t.eliminado) this.torneoSiguiente();
  }

  // --- Entrenamiento ---

  private mostrarPasoTutorial(): void {
    const t = this.tutorial!;
    const p = t.actual;
    ui.entrenamiento.paso = t.paso;
    ui.entrenamiento.total = PASOS_TUTORIAL.length;
    ui.entrenamiento.hecho = t.terminado;
    ui.entrenamiento.titulo = p ? `${t.paso + 1}. ${p.titulo}` : 'Lección terminada';
    ui.entrenamiento.texto = p ? p.texto : 'Ya conoces lo esencial. El maestro de armas te da su bendición: estás listo para la liza.';
  }

  private avanzarTutorial(): void {
    if (!this.tutorial || !this.duelo || this.tutorial.terminado) return;
    this.tutorial.avanzar(this.duelo);
    this.mostrarPasoTutorial();
    this.sonidos.parada({ x: 0, y: 1.5, z: 0 });
    if (this.tutorial.terminado) avisar('Lección terminada', 'el maestro está satisfecho');
    else avisar('¡Bien!', this.tutorial.actual!.titulo);
  }

  private alEvento(e: EventoJuego): void {
    const s = this.sonidos;
    const v = this.vista!;
    const d = this.duelo!;
    const jugador = jugando(ui.modo) && !this.autopiloto ? 0 : -1;
    const nombre = (i: number) => d.luchadores[i]?.nombre ?? '';
    switch (e.tipo) {
      case 'golpe':
        this.arena.publico?.reaccionar(e.fuerte ? 0.55 : 0.25);
        if (e.resbalon) s.resbalon(e.punto);
        else s.golpe(e.material, e.fuerte, e.punto);
        if (e.material === 'placas') v.chispear(e.punto, e.resbalon ? 18 : 8, e.resbalon ? 1.2 : 0.8);
        if (e.sangre) v.sangrar(e.punto, d.luchadores[e.atacante]!.pos, e.fuerte ? 16 : 8);
        v.destellar(e.defensor);
        v.reaccionar(e.defensor, d.luchadores[e.atacante]!.pos, e.fuerte);
        if (e.defensor === jugador || e.atacante === jugador) this.camaras.sacudir(e.fuerte ? 0.7 : 0.3);
        if (e.defensor === jugador) this.entrada.vibrar(e.fuerte ? 0.9 : 0.5, 120);
        if (e.atacante === jugador && e.hueco) avisar('¡Por el hueco!', e.hueco);
        if (ui.modo === 'entrenamiento' && e.atacante === 0) ui.entrenamiento.ultimoGolpe = describirGolpe(e);
        break;
      case 'bloqueo':
        s.bloqueo(e.punto);
        v.chispear(e.punto, 6, 0.6);
        if (e.defensor === jugador) this.entrada.vibrar(0.3, 60);
        break;
      case 'cubierto':
        s.cubierto(e.punto);
        if (e.defensor === jugador) this.entrada.vibrar(0.35, 70);
        break;
      case 'parada':
        this.arena.publico?.reaccionar(0.6);
        s.parada(e.punto);
        v.chispear(e.punto, 16, 1.1);
        this.camaras.sacudir(0.35);
        if (e.defensor === jugador) { avisar('¡Parada!', 'contraataca'); this.entrada.vibrar(0.5, 90); }
        if (e.atacante === jugador) avisar('Te han parado');
        break;
      case 'choque':
        s.choque(e.punto);
        v.chispear(e.punto, 20, 1.3);
        if (e.a === jugador || e.b === jugador) { this.entrada.vibrar(0.6, 100); this.camaras.sacudir(0.3); }
        break;
      case 'desarme':
        this.arena.publico?.reaccionar(0.8);
        s.desarme(e.punto);
        setTimeout(() => s.armaCae(e.punto), 600);
        if (e.luchador === jugador) { avisar('¡Desarmado!', 'R para recogerla · X para la secundaria'); this.entrada.vibrar(0.8, 200); }
        else if (e.por === jugador) avisar('¡Lo has desarmado!');
        break;
      case 'agarre':
        if (e.luchador === jugador) avisar(e.nombre);
        break;
      case 'cambioArma':
        if (e.luchador === jugador) avisar(ARMAS[e.arma]?.nombre ?? e.arma);
        break;
      case 'recoger':
        if (e.luchador === jugador) avisar('Arma recogida', ARMAS[e.arma]?.nombre ?? '');
        break;
      case 'rendido':
        this.arena.publico?.reaccionar(0.9);
        if (e.luchador === jugador) avisar('Te rindes');
        else avisar(`${nombre(e.luchador)} se rinde`, jugador >= 0 && d.partida.remates ? 'ataca para rematar · G para perdonar' : '');
        break;
      case 'remate':
        this.arena.publico?.reaccionar(1);
        // Plano de cine (provisional): cámara baja alrededor de los dos.
        this.cine = { hasta: performance.now() + (d.reglas.partida.remateTicks / 60) * 1000 / this.velocidad + 400, a: e.atacante, b: e.defensor };
        this.camaras.empezarCine();
        break;
      case 'perdon':
        this.arena.publico?.reaccionar(0.7);
        avisar(`${nombre(e.atacante)} perdona a ${nombre(e.defensor)}`, 'el público aplaude');
        break;
      case 'tiempo':
        avisar('¡Tiempo!', 'gana quien conserve más vida');
        break;
      case 'guardiaRota':
        if (e.luchador === jugador) avisar('Guardia rota', e.motivo === 'estamina' ? 'sin estamina' : 'patada');
        else if (jugador >= 0 && d.luchadores.length === 2) avisar('¡Guardia rota!');
        break;
      case 'silbido':
        s.silbido(e.punto);
        break;
      case 'patada':
        s.patada(e.acierto, e.punto);
        if (e.acierto && e.defensor === jugador) this.camaras.sacudir(0.5);
        break;
      case 'esquiva':
        s.esquiva(d.luchadores[e.luchador]!.pos);
        break;
      case 'caida':
        this.arena.publico?.reaccionar(1);
        s.caida(d.luchadores[e.luchador]!.pos);
        this.camaras.sacudir(0.4);
        break;
      case 'asaltoFin': {
        const mio = d.luchadores[0]!.equipo;
        const ganador = e.ganador < 0 ? 'Empate' : d.numEquipos === 2 && d.luchadores.length > 2 ? (e.ganador === 0 ? 'los azules' : 'los rojos') : d.delEquipo(e.ganador)[0]?.nombre ?? '';
        avisar(jugador >= 0 ? (e.ganador < 0 ? 'Asalto nulo' : e.ganador === mio ? 'Asalto ganado' : 'Asalto perdido') : `Asalto para ${ganador}`);
        break;
      }
      case 'asaltoInicio':
        s.inicioAsalto();
        avisar(`Asalto ${e.asalto}`);
        break;
      case 'combateFin': {
        this.arena.publico?.reaccionar(1);
        ui.hud.ganador = e.ganador;
        if (this.grabador) {
          this.ultimaGrabacion = this.grabador.grabacion;
          ui.repeticion.disponible = true;
        }
        const torneo = ui.modo === 'torneo';
        if (torneo) this.torneoResultado(e.ganador === d.luchadores[0]!.equipo, `${d.victorias[0]}–${d.victorias[1]}`);
        setTimeout(() => {
          if (this.duelo?.fase !== 'fin' || ui.pantalla !== 'juego') return;
          document.exitPointerLock();
          if (torneo) ui.pantalla = ui.torneo.campeon === 0 ? 'ceremonia' : 'torneo';
          else ui.pantalla = 'fin';
          if (ui.pantalla === 'ceremonia') { this.camaras.modo = 'espectador'; this.arena.publico?.reaccionar(1); }
        }, ui.modo === 'repeticion' ? 1500 : 2200 / this.velocidad);
        break;
      }
    }
  }

  /** Un paso fijo de simulación. */
  private paso(): void {
    const d = this.duelo;
    if (!d) return;
    if (this.reproductor) {
      if (!this.reproductor.terminado) this.reproductor.paso();
      ui.repeticion.progreso = this.reproductor.indice / this.reproductor.grabacion.comandos.length;
      return;
    }
    if (d.fase === 'fin' && ui.pantalla !== 'juego') {
      if (ui.pantalla === 'menu' && !this.vista) return;
    }
    if (performance.now() < this.introHasta) return;
    const e = ui.opciones.entrenamiento;
    const maestro = this.tutorial?.actual?.maestroAtaca ?? null;
    const cmds: Comando[] = d.luchadores.map((l, i) => {
      const ia = this.ias[i];
      if (ia) return ia.decidir(d);
      if (i === 0 && jugando(ui.modo)) return this.comandoJugador(d);
      if (ui.modo === 'entrenamiento') return comandoManiqui(d, i, this.tutorial ? maestro : e.submodo === 'maniqui' ? e.direccion : null);
      return comandoVacio(l.yaw);
    });
    d.paso(cmds);
    this.grabador?.anotar(cmds, d);
    if (this.tutorial && !this.tutorial.terminado && this.tutorial.comprobar(d, d.eventosPaso)) this.avanzarTutorial();
    if (ui.pantalla === 'menu' && d.fase === 'fin') this.nuevoDuelo('espectador', false);
  }

  private comandoJugador(d: Duelo): Comando {
    const e = this.entrada;
    const c = comandoVacio(e.yaw);
    if (this.camaras.modo === 'libre' || this.camaras.modo === 'cine' || ui.pantalla !== 'juego') {
      e.consumir();
      return { ...c, yaw: d.luchadores[0]!.yaw };
    }
    const eje = e.eje();
    c.mx = eje.x;
    c.mz = eje.z;
    c.correr = e.mantenida('correr');
    c.atacar = e.pulsada('atacar') && !ui.radial.abierto;
    c.estocada = e.pulsada('estocada');
    c.finta = e.pulsada('finta');
    c.patada = e.pulsada('patada');
    c.esquivar = e.pulsada('esquivar');
    c.agarre = e.pulsada('agarre');
    c.secundaria = e.pulsada('secundaria');
    c.gesto = e.pulsada('gesto');
    c.bloquear = e.mantenida('bloquear');
    c.dir = e.dir;
    e.consumir();
    return c;
  }

  private dibujar(alfa: number, dt: number): void {
    this.panel.inicio();
    if (ui.pantalla === 'armeria' && this.armeria) {
      // Un caballero nuevo como mucho por cuadro, aunque los controles cambien más deprisa.
      if (this.armeriaPendiente) {
        ui.armeria.ms = this.armeria.mostrar(this.armeriaPendiente);
        this.armeriaPendiente = null;
      }
      this.armeria.dibujar(dt);
      this.sonidos.publico(0); // en la Armería no se oye la arena
      this.panel.fin();
      return;
    }
    const d = this.duelo, v = this.vista;
    this.entrada.actualizar(dt);
    if (d && v) {
      const yo = d.luchadores[0]!;
      const rival = d.luchadores[yo.rival] ?? d.luchadores[1]!;
      const controla = jugando(ui.modo) && !this.autopiloto;
      // Menú radial de órdenes: se abre al mantener T y se elige con la dirección del ratón.
      if (ui.modo === 'equipos' && ui.pantalla === 'juego') {
        const mantenido = this.entrada.mantenida('radial');
        if (mantenido) { ui.radial.abierto = true; ui.radial.opcion = this.entrada.dir; }
        else if (ui.radial.abierto) { ui.radial.abierto = false; this.ordenar(ORDENES_RADIAL[ui.radial.opcion]); }
      } else ui.radial.abierto = false;
      // Fijar objetivo: la vista gira sola hacia el rival.
      if (this.fijado && controla && ui.pantalla === 'juego' && this.camaras.modo !== 'libre') {
        const objetivo = yawHacia(rival.pos.x - yo.pos.x, rival.pos.z - yo.pos.z);
        this.entrada.yaw += difAngulo(this.entrada.yaw, objetivo) * (1 - Math.exp(-dt * 12));
      }
      v.actualizar(alfa, dt);
      d.luchadores.forEach((l, i) => this.huellas.pisar(i, v.posicion(i, alfa), v.yaw(i, alfa), l.estado === 'caido' || l.estado === 'rematado'));
      // Fin del plano de cine y de la presentación: vuelve la cámara de juego.
      const ahora = performance.now();
      if (this.cine && ahora > this.cine.hasta) { this.cine = null; this.camaras.modo = controla ? this.modoCamaraJuego : 'espectador'; }
      if (this.introHasta && ahora > this.introHasta) { this.introHasta = 0; this.camaras.modo = controla ? this.modoCamaraJuego : 'espectador'; }
      let pos: Vec3 = v.posicion(0, alfa), objetivoPos: Vec3 = v.posicion(rival.id, alfa);
      if (this.cine) { pos = v.posicion(this.cine.a, alfa); objetivoPos = v.posicion(this.cine.b, alfa); }
      else if (this.camaras.modo === 'espectador' && d.luchadores.length > 2) {
        // Con más de dos, el espectador abarca a todos los que siguen en pie.
        const vivos = d.luchadores.filter((l) => d.activo(l));
        const xs = vivos.map((l) => l.pos.x), zs = vivos.map((l) => l.pos.z);
        if (vivos.length) { pos = { x: Math.min(...xs), y: 0, z: Math.min(...zs) }; objetivoPos = { x: Math.max(...xs), y: 0, z: Math.max(...zs) }; }
      } else if (ui.pantalla === 'ceremonia') { pos = v.posicion(0, alfa); objetivoPos = pos; }
      // En juego la cámara usa la vista del ratón (más inmediata); en los otros modos sigue al luchador.
      const yaw = controla ? this.entrada.yaw : v.yaw(0, alfa);
      const pitch = controla ? this.entrada.pitch : -0.1;
      if (this.camaras.modo === 'libre') {
        const eje = this.entrada.eje();
        const subir = (this.entrada.mantenida('patada') ? 1 : 0) - (this.entrada.mantenida('finta') ? 1 : 0);
        this.camaras.moverLibre(dt, eje, subir, this.entrada.yaw, this.entrada.pitch, this.entrada.mantenida('correr'));
      }
      v.ocultarCabezaDe = this.camaras.modo === 'primera' ? 0 : -1;
      this.camaras.actualizar(dt, pos, yaw, pitch, objetivoPos, this.camaras.modo === 'primera' ? v.ojos(0) : undefined);
      const cam = this.camaras.camara;
      this.sonidos.oyente({ x: cam.position.x, y: cam.position.y, z: cam.position.z }, cam.rotation.y);
      this.actualizarHud(d);
    }
    // El ambiente se cambia en vivo desde el menú.
    const pedido = ui.opciones.ambiente as NombreAmbiente;
    if (pedido !== this.ambiente.actual && pedido !== this.ambientePendiente && AMBIENTES[pedido]) {
      this.ambientePendiente = pedido;
      void this.ambiente.aplicar(pedido).finally(() => (this.ambientePendiente = null));
    }
    this.ambiente.actualizar(dt);
    this.huellas.actualizar(dt);
    this.sonidos.publico(this.arena.publico?.animo ?? 0);
    this.pipeline.render(dt);
    this.panel.fin();
  }

  private actualizarHud(d: Duelo): void {
    const a = d.luchadores[0]!;
    const b = d.luchadores[a.rival] ?? d.luchadores[1]!;
    const h = ui.hud;
    const r = d.reglas;
    const datos = (l: typeof a) => ({
      nombre: l.nombre, vida: (l.vida / r.vidaMax) * 100, estamina: (l.estamina / r.estaminaMax) * 100, estado: l.estado,
      equipo: l.equipo, arma: ARMAS[l.armaId]?.nombre ?? '',
    });
    Object.assign(h.jugador, datos(a));
    Object.assign(h.rival, datos(b));
    if (d.luchadores.length > 2) h.todos = d.luchadores.map((l, i) => ({ ...datos(l), yo: i === 0 }));
    else if (h.todos.length) h.todos = [];
    if (h.victorias.length !== d.victorias.length || h.victorias.some((x, i) => x !== d.victorias[i])) h.victorias = [...d.victorias];
    h.asalto = d.asalto;
    h.tiempo = d.partida.tiempoAsaltoSeg > 0 ? Math.max(0, Math.ceil(d.partida.tiempoAsaltoSeg - d.tickAsalto / 60)) : -1;
    h.miDir = this.entrada.dir;
    h.bloqueando = a.bloqueando;
    h.contraataque = d.tick <= a.contraHasta;
    h.fijado = this.fijado;
    h.usandoMando = this.entrada.usandoMando;
    const agarres = Object.keys(a.arma.agarres);
    h.agarre = agarres.length > 1 ? a.arma.agarres[a.agarre]?.nombre ?? '' : '';
    h.rendidoCerca = jugando(ui.modo) && !!d.rendidoCerca(a);
    h.armaCerca = a.activa === 'punos' ? ARMAS[d.armaCerca(a)?.arma ?? '']?.nombre ?? '' : '';
    // Indicador de la dirección del rival según la asistencia: siempre, solo al inicio o nunca.
    const modo = ASISTENCIA[a.asistencia].indicador;
    const atacante = d.atacanteDe(a) ?? b;
    const atacando = atacante.ataque && (atacante.estado === 'preparacion' || atacante.estado === 'golpe');
    let mostrar = false;
    if (atacando && modo === 'siempre') mostrar = true;
    if (atacando && modo === 'inicio') mostrar = atacante.estado === 'preparacion' && atacante.t < 12;
    h.dirRival = mostrar ? atacante.ataque!.dir : null;
    if (ui.depuracion.panelIA) ui.depuracion.ia = this.ias[ui.depuracion.iaSel]?.pensamiento ?? null;
  }
}
