import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PipelineRender, type Calidad } from '../render/pipeline.ts';
import { cargarEntorno } from '../render/renderer.ts';
import { METALES, asegurarAtributosHorneado, crearMaterialMetal } from '../render/materiales.ts';
import { fundirPorMaterial, generarArma, type RecetaArma } from '../armas/generador.ts';
import { ARMAS } from '../combat/datos.ts';
import { crearMaterialLadrillo, crearMaterialMadera, crearMaterialTravertino, crearMaterialFuego } from '../world/materiales-arena.ts';
import { Caballero } from '../characters/caballero.ts';
import { Animador } from '../animation/animador.ts';
import type { PiezaCargada } from '../characters/cargar-armadura.ts';
import { armaDe, type DefinicionCaballero } from '../characters/equipo.ts';

export type Enfoque = 'completo' | 'cabeza' | 'torso' | 'brazos' | 'piernas' | 'pies' | 'espalda';
const ENFOQUES: Record<Enfoque, { mira: number; dist: number; giro: number; alto: number }> = {
  completo: { mira: 0.95, dist: 3.9, giro: 0.35, alto: 1.25 },
  cabeza: { mira: 1.66, dist: 1.35, giro: 0.45, alto: 1.7 },
  torso: { mira: 1.25, dist: 1.6, giro: 0.3, alto: 1.4 },
  brazos: { mira: 1.15, dist: 1.6, giro: 1.2, alto: 1.35 },
  piernas: { mira: 0.6, dist: 1.8, giro: 0.4, alto: 0.9 },
  pies: { mira: 0.2, dist: 1.2, giro: 0.6, alto: 0.6 },
  espalda: { mira: 1.1, dist: 3.0, giro: Math.PI - 0.4, alto: 1.4 },
};
const PEANA = 0.14;

/**
 * La Armería (F5): una sala de piedra a la luz de las antorchas con el caballero sobre una peana.
 * Tiene su propia escena y su propia cadena de imagen; la Partida la dibuja en lugar de la liza
 * mientras el menú de la Armería está abierto.
 */
export class Armeria {
  readonly escena = new THREE.Scene();
  readonly camara = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 60);
  private pipeline: PipelineRender;
  private controles: OrbitControls;
  private caballero: Caballero | null = null;
  private animador: Animador | null = null;
  private espada = new THREE.Group();
  private peana = new THREE.Group();
  private fuegos: THREE.Sprite[] = [];
  private luces: THREE.PointLight[] = [];
  private tiempo = 0;
  private objetivo = { mira: new THREE.Vector3(0, 1, 0), pos: new THREE.Vector3(), activo: false };
  girar = true;
  private listoPromesa: Promise<void>;

  constructor(private renderer: THREE.WebGPURenderer, calidad: Calidad, private bacinete: PiezaCargada | null, canvas: HTMLCanvasElement) {
    this.pipeline = new PipelineRender(renderer, this.escena, this.camara, calidad);
    this.pipeline.ajustes.vineta.value = 0.4;
    this.pipeline.ajustes.calidez.value = 0.12;
    this.controles = new OrbitControls(this.camara, canvas);
    this.controles.enableDamping = true;
    this.controles.minDistance = 0.6;
    this.controles.maxDistance = 6;
    this.controles.maxPolarAngle = Math.PI * 0.53;
    this.controles.enabled = false;
    this.controles.addEventListener('start', () => { this.objetivo.activo = false; this.girar = false; });
    this.construirSala();
    this.construirEspada();
    this.enfocar('completo', true);
    this.listoPromesa = cargarEntorno(renderer, this.escena, '/assets/hdri/studio_small_09_1k.hdr', false).then(() => {
      this.escena.environmentIntensity = 0.35;
      this.escena.environmentRotation = new THREE.Euler(0, 1.2, 0);
    }).catch(() => {});
  }

  listo(): Promise<void> { return this.listoPromesa; }

  private construirSala(): void {
    const e = this.escena;
    e.background = new THREE.Color(0x0b0907);
    e.fog = new THREE.Fog(0x0b0907, 7, 16);
    const suelo = new THREE.Mesh(asegurarAtributosHorneado(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2)), crearMaterialTravertino(new THREE.Color(0.3, 0.27, 0.23)));
    suelo.receiveShadow = true;
    const muro = crearMaterialLadrillo();
    const fondo = new THREE.Mesh(asegurarAtributosHorneado(new THREE.PlaneGeometry(14, 6)), muro);
    fondo.position.set(0, 3, 4.2);
    fondo.rotation.y = Math.PI;
    fondo.receiveShadow = true;
    const lateral = fondo.clone();
    lateral.position.set(-4.5, 3, 0);
    lateral.rotation.y = Math.PI / 2;
    const lateral2 = lateral.clone();
    lateral2.position.x = 4.5;
    lateral2.rotation.y = -Math.PI / 2;
    const frontal = fondo.clone();
    frontal.position.set(0, 3, -4.2);
    frontal.rotation.y = 0;
    e.add(suelo, fondo, frontal, lateral, lateral2);
    // Peana de madera giratoria.
    const madera = crearMaterialMadera(new THREE.Color(0.2, 0.12, 0.07), 0.2);
    const disco = new THREE.Mesh(asegurarAtributosHorneado(new THREE.CylinderGeometry(0.62, 0.66, PEANA, 48)), madera);
    disco.position.y = PEANA / 2;
    disco.castShadow = disco.receiveShadow = true;
    this.peana.add(disco);
    e.add(this.peana);
    // Armeros (estantes con lanzas) al fondo, como decorado.
    const astil = asegurarAtributosHorneado(new THREE.CylinderGeometry(0.018, 0.018, 2.6, 6));
    const lanzas = new THREE.InstancedMesh(astil, madera, 9);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 9; i++) {
      m.compose(new THREE.Vector3(-1.6 + i * 0.4, 1.3, 3.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, (i - 4) * 0.01)), new THREE.Vector3(1, 1, 1));
      lanzas.setMatrixAt(i, m);
    }
    lanzas.castShadow = true;
    const balda = new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(4.2, 0.08, 0.35)), madera);
    balda.position.set(0, 0.6, 3.95);
    const balda2 = balda.clone();
    balda2.position.y = 2.1;
    e.add(lanzas, balda, balda2);
    // Mesa de trabajo del armero, con un yunque y unas tenazas.
    const mesa = new THREE.Group();
    const tablero = new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(1.6, 0.08, 0.7)), madera);
    tablero.position.y = 0.86;
    mesa.add(tablero);
    for (const [x, z] of [[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]]) {
      const pata = new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(0.08, 0.82, 0.08)), madera);
      pata.position.set(x!, 0.41, z!);
      mesa.add(pata);
    }
    const hierro = new THREE.MeshPhysicalNodeMaterial({ color: 0x1c1c1e, metalness: 1, roughness: 0.55 });
    const yunque = new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(0.3, 0.12, 0.12)), hierro);
    yunque.position.set(0.35, 0.96, 0);
    const cuerno = new THREE.Mesh(asegurarAtributosHorneado(new THREE.ConeGeometry(0.05, 0.16, 12).rotateZ(Math.PI / 2)), hierro);
    cuerno.position.set(0.58, 0.98, 0);
    const tenazas = new THREE.Mesh(asegurarAtributosHorneado(new THREE.BoxGeometry(0.34, 0.015, 0.02)), hierro);
    tenazas.position.set(-0.3, 0.91, 0.1);
    tenazas.rotation.y = 0.4;
    mesa.add(yunque, cuerno, tenazas);
    mesa.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    mesa.position.set(2.4, 0, 2.2);
    mesa.rotation.y = -0.6;
    e.add(mesa);
    // Luz: una ventana fría a un lado y dos antorchas cálidas detrás.
    const ventana = new THREE.DirectionalLight(0xc8d4ff, 1.6);
    ventana.position.set(-3, 4.5, -2.5);
    ventana.castShadow = true;
    ventana.shadow.mapSize.set(2048, 2048);
    const sc = ventana.shadow.camera;
    sc.left = sc.bottom = -3; sc.right = sc.top = 3; sc.near = 0.5; sc.far = 14;
    ventana.shadow.bias = -0.0004;
    ventana.shadow.normalBias = 0.02;
    const relleno = new THREE.HemisphereLight(0x504030, 0x100c08, 0.4);
    e.add(ventana, relleno);
    for (const x of [-2.2, 2.2]) {
      const l = new THREE.PointLight(0xff9a4a, 14, 9, 1.8);
      l.position.set(x, 2.3, 3.6);
      l.castShadow = false;
      const f = new THREE.Sprite(crearMaterialFuego(x));
      f.scale.set(0.22, 0.4, 0.22);
      f.position.set(x, 2.25, 3.75);
      const soporte = new THREE.Mesh(asegurarAtributosHorneado(new THREE.CylinderGeometry(0.03, 0.02, 0.4, 8)), madera);
      soporte.position.set(x, 2.0, 3.8);
      e.add(l, f, soporte);
      this.luces.push(l);
      this.fuegos.push(f);
    }
    // Luz de recorte para separar al caballero del fondo.
    const recorte = new THREE.SpotLight(0xffd2a0, 18, 10, 0.45, 0.6, 1.5);
    recorte.position.set(1.5, 3.2, 2.8);
    recorte.target.position.set(0, 1.1, 0);
    e.add(recorte, recorte.target);
  }

  private matsArma: Record<string, THREE.Material> | null = null;
  private claveArma = '';
  private claseArma = 'dos_manos';
  private conHoja = true;

  private construirEspada(): void {
    this.escena.add(this.espada);
  }

  /** El arma de la definición, hecha con el generador (F6); se rehace solo si cambia. */
  private ponerArma(d: DefinicionCaballero): void {
    const a = armaDe(d);
    const receta: RecetaArma = { hoja: a.hoja as RecetaArma['hoja'], guarda: a.guarda as RecetaArma['guarda'], pomo: a.pomo as RecetaArma['pomo'], adornosLaton: a.adornosLaton, variante: a.variante };
    const clave = `${a.principal}:${JSON.stringify(receta)}`;
    if (clave === this.claveArma) return;
    this.claveArma = clave;
    this.matsArma ??= {
      acero: crearMaterialMetal({ ...METALES.acero, color: METALES.acero.color.clone(), pulido: 0.35, rayado: 0.7 }).material,
      laton: crearMaterialMetal({ ...METALES.laton, color: METALES.laton.color.clone() }, true).material,
      cuero: new THREE.MeshStandardNodeMaterial({ color: 0x2b1a10, roughness: 0.75 }),
      madera: new THREE.MeshStandardNodeMaterial({ color: 0x5a4028, roughness: 0.7 }),
    };
    this.espada.clear();
    for (const [mat, geo] of fundirPorMaterial(generarArma(a.principal, receta).partes)) {
      const m = new THREE.Mesh(asegurarAtributosHorneado(geo), this.matsArma[mat]);
      m.castShadow = true;
      this.espada.add(m);
    }
    this.claseArma = ARMAS[a.principal]?.clase ?? 'dos_manos';
    this.conHoja = !!ARMAS[a.principal]?.receta?.hoja;
  }

  /** Cambia el caballero de la peana. Devuelve lo que tardó en construirse (ms). */
  mostrar(d: DefinicionCaballero): number {
    if (this.caballero) this.caballero.liberar();
    this.caballero = new Caballero({ definicion: d, bacinete: this.bacinete });
    this.ponerArma(d);
    this.animador = new Animador(this.caballero);
    this.escena.add(this.caballero.grupo);
    return this.caballero.msConstruccion;
  }

  enfocar(e: Enfoque, inmediato = false): void {
    const f = ENFOQUES[e];
    const s = (this.caballero?.proporciones.altura ?? 1.78) / 1.78;
    this.objetivo.mira.set(0, PEANA + f.mira * s, 0);
    this.objetivo.pos.set(Math.sin(f.giro) * -f.dist, PEANA + f.alto * s, -Math.cos(f.giro) * f.dist);
    this.objetivo.activo = true;
    this.girar = e === 'completo';
    if (inmediato) {
      this.camara.position.copy(this.objetivo.pos);
      this.controles.target.copy(this.objetivo.mira);
    }
  }

  activar(si: boolean): void {
    this.controles.enabled = si;
  }

  ajustarTamano(): void {
    this.camara.aspect = innerWidth / innerHeight;
    this.camara.updateProjectionMatrix();
  }

  dibujar(dt: number): void {
    this.tiempo += dt;
    if (this.objetivo.activo) {
      const k = 1 - Math.exp(-dt * 6);
      this.camara.position.lerp(this.objetivo.pos, k);
      this.controles.target.lerp(this.objetivo.mira, k);
      if (this.camara.position.distanceTo(this.objetivo.pos) < 0.005) this.objetivo.activo = false;
    }
    this.controles.update();
    const yaw = this.girar ? Math.sin(this.tiempo * 0.25) * 0.5 : this.peana.rotation.y;
    this.peana.rotation.y = yaw;
    const c = this.caballero, a = this.animador;
    if (c && a) {
      // Pose de descanso: la espada clavada delante con las manos en el pomo; el arma de asta o la
      // maza, en pie a su derecha con la cabeza arriba.
      const s = c.proporciones.altura / 1.78;
      const adelante = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const derecha = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let cruz: THREE.Vector3, punta: THREE.Vector3;
      if (this.conHoja) {
        cruz = new THREE.Vector3(0, PEANA + 0.98 * s, 0).addScaledVector(adelante, 0.34 * s);
        punta = cruz.clone().add(new THREE.Vector3(0, -0.98, 0)).addScaledVector(adelante, 0.06);
      } else {
        cruz = new THREE.Vector3(0, PEANA + 1.05 * s, 0).addScaledVector(adelante, 0.22 * s).addScaledVector(derecha, 0.3 * s);
        punta = cruz.clone().add(new THREE.Vector3(0, 1, 0)).addScaledVector(adelante, 0.05);
      }
      a.actualizar({
        pos: new THREE.Vector3(0, PEANA, 0), yaw, velLocal: { x: 0, z: 0 }, estado: 'guardia', t: 0, cruz, punta, patada: 0,
        mirar: new THREE.Vector3(this.camara.position.x, PEANA + 1.62 * s, this.camara.position.z), caida: 0, primeraPersona: false,
        clase: this.conHoja ? 'dos_manos' : this.claseArma === 'asta' ? 'asta' : 'una_mano',
      }, dt);
      const dir = punta.clone().sub(cruz).normalize();
      this.espada.position.copy(cruz).addScaledVector(dir, -0.06);
      this.espada.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    }
    for (let i = 0; i < this.luces.length; i++) {
      const p = 0.85 + 0.15 * Math.sin(this.tiempo * 11 + i * 3) * Math.sin(this.tiempo * 7.3 + i);
      this.luces[i]!.intensity = 14 * p;
      this.fuegos[i]!.scale.y = 0.4 * (0.9 + 0.2 * p);
    }
    this.pipeline.render(dt);
  }

  /** Retrato para la carta: encuadre de tres cuartos y una copia del lienzo. */
  async retrato(): Promise<ImageBitmap> {
    const antes = { pos: this.camara.position.clone(), mira: this.controles.target.clone(), girar: this.girar };
    this.girar = false;
    this.peana.rotation.y = 0;
    this.enfocar('torso', true);
    this.camara.position.set(-0.9, PEANA + 1.5, -1.7);
    this.controles.target.set(0, PEANA + 1.25, 0);
    this.objetivo.activo = false;
    for (let i = 0; i < 10; i++) await new Promise<void>((ok) => requestAnimationFrame(() => ok()));
    const blob = await new Promise<Blob | null>((ok) => this.renderer.domElement.toBlob(ok, 'image/png'));
    this.camara.position.copy(antes.pos);
    this.controles.target.copy(antes.mira);
    this.girar = antes.girar;
    if (!blob) throw new Error('No se pudo capturar el retrato');
    return createImageBitmap(blob);
  }
}
