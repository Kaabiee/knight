import * as THREE from 'three/webgpu';
import { IADuelo } from '../ai/duelo-ia.ts';
import { Sonidos } from '../audio/sonidos.ts';
import { Camaras } from '../camera/camaras.ts';
import { BucleFijo } from '../core/bucle.ts';
import { comandoVacio, type Comando } from '../core/comandos.ts';
import { Entrada } from '../core/entrada.ts';
import type { EventoJuego } from '../core/eventos.ts';
import { difAngulo, yawHacia } from '../core/matematica.ts';
import { ASISTENCIA, PERFILES_IA } from '../combat/datos.ts';
import { crearRenderer } from '../render/renderer.ts';
import { PipelineRender, PRESETS, calidadInicial, type Calidad } from '../render/pipeline.ts';
import type { Armeria, Enfoque } from './armeria.ts';
import { listarGuardados, resolverDefinicion } from '../characters/almacen.ts';
import { PREDISENADOS, armaduraDeEquipo, type DefinicionCaballero } from '../characters/equipo.ts';
import { descargar } from '../camera/modo-foto.ts';
import { Arena } from '../world/arena.ts';
import { AMBIENTES, ControlAmbiente, type NombreAmbiente } from '../world/ambientes.ts';
import { Huellas } from '../world/huellas.ts';
import { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import { cargarArmadura, type PiezaCargada } from '../characters/cargar-armadura.ts';
import { PanelDepuracion } from '../render/panel-depuracion.ts';
import { VistaDuelo } from '../render/vista-duelo.ts';
import { Grabador, Reproductor, type Grabacion } from '../replay/grabacion.ts';
import { acciones, avisar, ui, type ModoPartida } from '../ui/estado.svelte.ts';
import { Duelo, iniciarFisica, type ConfigDuelo } from './duelo.ts';

const NOMBRES_IA = ['Sir Aldric de Varcastro', 'Dama Ysolde', 'Sir Brannoc el Gris', 'Sir Corwen de las Marcas'];

/**
 * Une todo: simulación, IA, entrada, cámara, dibujo, sonido, interfaz y repeticiones.
 * La simulación nunca sabe que existe nada de esto.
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
  private bucle!: BucleFijo;
  private duelo: Duelo | null = null;
  private vista: VistaDuelo | null = null;
  private ias: (IADuelo | null)[] = [null, null];
  private grabador: Grabador | null = null;
  private reproductor: Reproductor | null = null;
  private ultimaGrabacion: Grabacion | null = null;
  private fijado = false;
  private modoCamaraJuego: 'primera' | 'tercera' = 'tercera';
  private velocidad = 1;
  private semillaBase = (Date.now() >>> 0) % 1_000_000;
  private desuscribir: (() => void) | null = null;
  private ultimoComandoJugador: Comando = comandoVacio();
  private arena!: Arena;
  private ambiente!: ControlAmbiente;
  private huellas = new Huellas();
  private ambientePendiente: NombreAmbiente | null = null;
  private armeria: Armeria | null = null;
  private armeriaPendiente: DefinicionCaballero | null = null;
  private calidad: Calidad = 'alta';
  private canvas!: HTMLCanvasElement;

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

    // Escena de fondo del menú: dos maniquíes de IA peleando.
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
    const modo = params.get('modo');
    if (modo === 'espectador' || modo === 'duelo') acciones.empezar(modo);
  }

  private estadoParaPruebas() {
    const d = this.duelo;
    return d && {
      fase: d.fase, tick: d.tick, asalto: d.asalto, victorias: [...d.victorias], ganador: d.ganador, pantalla: ui.pantalla,
      vidas: d.luchadores.map((l) => l.vida), huella: d.huella(), modo: ui.modo,
    };
  }

  private configurarAcciones(): void {
    acciones.empezar = (modo) => {
      this.sonidos.activar();
      this.nuevoDuelo(modo, true);
      ui.pantalla = 'juego';
      if (modo === 'duelo') this.entrada.capturarRaton();
    };
    acciones.reanudar = () => {
      ui.pantalla = 'juego';
      this.bucle.pausado = false;
      this.aplicarOpciones();
      if (ui.modo === 'duelo') this.entrada.capturarRaton();
    };
    acciones.revancha = () => acciones.empezar(ui.modo === 'repeticion' ? 'duelo' : ui.modo);
    acciones.menu = () => {
      document.exitPointerLock();
      this.bucle.pausado = false;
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
      if (ui.modo === 'duelo') {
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
      if (ui.modo !== 'duelo') return;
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
      this.camaras.modo = ui.depuracion.libre ? 'libre' : ui.modo === 'duelo' ? this.modoCamaraJuego : 'espectador';
    });
    e.alPulsar('depPanelIA', () => (ui.depuracion.panelIA = !ui.depuracion.panelIA));
    e.alPulsar('depEstadisticas', () => this.panel.alternar());
    document.addEventListener('pointerlockchange', () => {
      ui.hud.capturado = this.entrada.bloqueado;
      // Al soltar el ratón (Esc) se pausa el duelo.
      if (!this.entrada.bloqueado && ui.pantalla === 'juego' && ui.modo === 'duelo' && !this.entrada.usandoMando) this.pausar();
    });
    this.renderer.domElement.addEventListener('click', () => {
      if (ui.pantalla === 'juego' && ui.modo === 'duelo') this.entrada.capturarRaton();
    });
  }

  private pausar(): void {
    if (ui.pantalla === 'juego') {
      if (ui.modo !== 'duelo') return acciones.menu();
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
  }

  private configDuelo(modo: ModoPartida): ConfigDuelo {
    const o = ui.opciones;
    const semilla = (this.semillaBase = (this.semillaBase * 1103515245 + 12345) >>> 0);
    const nombreIA = NOMBRES_IA[semilla % NOMBRES_IA.length]!;
    // Caballeros de la Armería (F5): el del jugador y el rival (al azar entre los prediseñados).
    const pred = Object.keys(PREDISENADOS);
    const yo = resolverDefinicion(modo === 'duelo' ? o.caballero : pred[(semilla >>> 4) % pred.length]!, ui.caballeros);
    const idRival = o.caballeroRival === 'azar' ? pred[(semilla >>> 8) % pred.length]! : o.caballeroRival;
    const rival = resolverDefinicion(idRival, ui.caballeros);
    const propio = (d: DefinicionCaballero) => ui.caballeros.some((c) => c.id === d.id);
    const luchador = (d: DefinicionCaballero, nombre: string, asistencia: typeof o.asistencia) => ({
      nombre, arma: 'espada_larga', armadura: o.armadura, asistencia, armaduraDatos: armaduraDeEquipo(d.equipo, d.nombre), definicion: d,
    });
    return {
      semilla,
      luchadores: [
        luchador(yo, modo === 'duelo' ? 'Tú' : propio(yo) ? yo.nombre : 'Sir Edric el Azul', modo === 'duelo' ? o.asistencia : 'clasico'),
        luchador(rival, propio(rival) ? rival.nombre : nombreIA, 'clasico'),
      ],
    };
  }

  private nuevoDuelo(modo: ModoPartida, conSonido: boolean): void {
    this.aplicarOpciones();
    const config = this.configDuelo(modo);
    this.montarDuelo(new Duelo(config), modo, conSonido);
    const o = ui.opciones;
    this.ias = [
      modo === 'duelo' ? null : new IADuelo(0, o.dificultadRival2, config.semilla),
      new IADuelo(1, modo === 'espectador' && !conSonido ? 'campeon' : o.dificultad, config.semilla),
    ];
    this.grabador = new Grabador(config);
    this.reproductor = null;
    if (conSonido) {
      this.sonidos.inicioAsalto();
      avisar('Asalto 1', modo === 'duelo' ? `contra ${config.luchadores[1].nombre} · ${PERFILES_IA[o.dificultad].nombre}` : '');
    }
  }

  private empezarRepeticion(g: Grabacion): void {
    this.reproductor = new Reproductor(g);
    this.montarDuelo(this.reproductor.duelo, 'repeticion', true);
    this.ias = [null, null];
    this.grabador = null;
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
    this.fijado = ASISTENCIA[ui.opciones.asistencia].fijarAuto;
    this.modoCamaraJuego = ui.opciones.camara;
    this.camaras.modo = ui.depuracion.libre ? 'libre' : modo === 'duelo' ? this.modoCamaraJuego : 'espectador';
    this.entrada.yaw = d.luchadores[0].yaw;
    this.entrada.pitch = -0.08;
    this.bucle.escalaTiempo = ui.depuracion.camaraLenta * this.velocidad;
    this.bucle.pausado = false;
    const { luchadores } = d;
    ui.hud.jugador.nombre = luchadores[0].nombre;
    ui.hud.rival.nombre = luchadores[1].nombre;
    ui.hud.ganador = -1;
    this.desuscribir = d.bus.onTodos((e) => conSonido && this.alEvento(e));
  }

  private alEvento(e: EventoJuego): void {
    const s = this.sonidos;
    const v = this.vista!;
    const jugador = ui.modo === 'duelo' ? 0 : -1;
    switch (e.tipo) {
      case 'golpe':
        this.arena.publico?.reaccionar(e.fuerte ? 0.55 : 0.25);
        s.golpe(e.material, e.fuerte, e.punto);
        v.destellar(e.defensor);
        v.reaccionar(e.defensor, this.duelo!.luchadores[e.atacante]!.pos, e.fuerte);
        if (e.defensor === jugador || e.atacante === jugador) this.camaras.sacudir(e.fuerte ? 0.7 : 0.3);
        if (e.defensor === jugador) this.entrada.vibrar(e.fuerte ? 0.9 : 0.5, 120);
        break;
      case 'bloqueo':
        s.bloqueo(e.punto);
        if (e.defensor === jugador) this.entrada.vibrar(0.3, 60);
        break;
      case 'parada':
        this.arena.publico?.reaccionar(0.6);
        s.parada(e.punto);
        this.camaras.sacudir(0.35);
        if (e.defensor === jugador) avisar('¡Parada!', 'contraataca');
        if (e.atacante === jugador) avisar('Te han parado');
        break;
      case 'guardiaRota':
        if (e.luchador === jugador) avisar('Guardia rota', e.motivo === 'estamina' ? 'sin estamina' : 'patada');
        else if (jugador >= 0) avisar('¡Guardia rota!');
        break;
      case 'silbido':
        s.silbido(e.punto);
        break;
      case 'patada':
        s.patada(e.acierto, e.punto);
        if (e.acierto && e.defensor === jugador) this.camaras.sacudir(0.5);
        break;
      case 'esquiva':
        s.esquiva(this.duelo!.luchadores[e.luchador]!.pos);
        break;
      case 'caida':
        this.arena.publico?.reaccionar(1);
        s.caida(this.duelo!.luchadores[e.luchador]!.pos);
        this.camaras.sacudir(0.4);
        break;
      case 'asaltoFin': {
        const nombre = this.duelo!.luchadores[e.ganador]!.nombre;
        avisar(jugador >= 0 ? (e.ganador === jugador ? 'Asalto ganado' : 'Asalto perdido') : `Asalto para ${nombre}`);
        break;
      }
      case 'asaltoInicio':
        s.inicioAsalto();
        avisar(`Asalto ${e.asalto}`);
        break;
      case 'combateFin':
        this.arena.publico?.reaccionar(1);
        ui.hud.ganador = e.ganador;
        if (this.grabador) {
          this.ultimaGrabacion = this.grabador.grabacion;
          ui.repeticion.disponible = true;
        }
        setTimeout(() => {
          if (this.duelo?.fase === 'fin' && ui.pantalla === 'juego') {
            ui.pantalla = 'fin';
            document.exitPointerLock();
          }
        }, ui.modo === 'repeticion' ? 1500 : 2200 / this.velocidad);
        break;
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
    if (d.fase === 'fin' && ui.pantalla !== 'juego') return;
    const cmds: [Comando, Comando] = [
      this.ias[0] ? this.ias[0].decidir(d) : this.comandoJugador(d),
      this.ias[1] ? this.ias[1].decidir(d) : comandoVacio(d.luchadores[1].yaw),
    ];
    d.paso(cmds);
    this.grabador?.anotar(cmds, d);
    if (ui.pantalla === 'menu' && d.fase === 'fin') this.nuevoDuelo('espectador', false);
  }

  private comandoJugador(d: Duelo): Comando {
    const e = this.entrada;
    const c = comandoVacio(e.yaw);
    if (this.camaras.modo === 'libre' || ui.pantalla !== 'juego') {
      e.consumir();
      return { ...c, yaw: d.luchadores[0].yaw };
    }
    const eje = e.eje();
    c.mx = eje.x;
    c.mz = eje.z;
    c.correr = e.mantenida('correr');
    c.atacar = e.pulsada('atacar');
    c.estocada = e.pulsada('estocada');
    c.finta = e.pulsada('finta');
    c.patada = e.pulsada('patada');
    c.esquivar = e.pulsada('esquivar');
    c.bloquear = e.mantenida('bloquear');
    c.dir = e.dir;
    e.consumir();
    this.ultimoComandoJugador = c;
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
      // Fijar objetivo: la vista gira sola hacia el rival.
      const yo = d.luchadores[0], otro = d.luchadores[1];
      if (this.fijado && ui.modo === 'duelo' && ui.pantalla === 'juego' && this.camaras.modo !== 'libre') {
        const objetivo = yawHacia(otro.pos.x - yo.pos.x, otro.pos.z - yo.pos.z);
        this.entrada.yaw += difAngulo(this.entrada.yaw, objetivo) * (1 - Math.exp(-dt * 12));
      }
      v.actualizar(alfa, dt);
      const pos = v.posicion(0, alfa), objetivoPos = v.posicion(1, alfa);
      d.luchadores.forEach((l, i) => this.huellas.pisar(i, v.posicion(i, alfa), v.yaw(i, alfa), l.estado === 'caido'));
      const enJuego = ui.modo === 'duelo';
      // En duelo la cámara usa la vista del ratón (más inmediata); en los otros modos sigue al luchador.
      const yaw = enJuego ? this.entrada.yaw : v.yaw(0, alfa);
      const pitch = enJuego ? this.entrada.pitch : -0.1;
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
    const [a, b] = d.luchadores;
    const h = ui.hud;
    const r = d.reglas;
    h.jugador.vida = (a.vida / r.vidaMax) * 100;
    h.jugador.estamina = (a.estamina / r.estaminaMax) * 100;
    h.jugador.estado = a.estado;
    h.rival.vida = (b.vida / r.vidaMax) * 100;
    h.rival.estamina = (b.estamina / r.estaminaMax) * 100;
    h.rival.estado = b.estado;
    h.victorias = [...d.victorias] as [number, number];
    h.asalto = d.asalto;
    h.miDir = this.entrada.dir;
    h.bloqueando = a.bloqueando;
    h.contraataque = d.tick <= a.contraHasta;
    h.fijado = this.fijado;
    h.usandoMando = this.entrada.usandoMando;
    // Indicador de la dirección del rival según la asistencia: siempre, solo al inicio o nunca.
    const modo = ASISTENCIA[a.asistencia].indicador;
    const atacando = b.ataque && (b.estado === 'preparacion' || b.estado === 'golpe');
    let mostrar = false;
    if (atacando && modo === 'siempre') mostrar = true;
    if (atacando && modo === 'inicio') mostrar = b.estado === 'preparacion' && b.t < 12;
    h.dirRival = mostrar ? b.ataque!.dir : null;
    if (ui.depuracion.panelIA) ui.depuracion.ia = this.ias[1]?.pensamiento ?? null;
    void this.ultimoComandoJugador;
  }
}
