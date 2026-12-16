import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { Arena } from './arena.ts';
import { humedadGlobal } from './materiales-arena.ts';
import { NubeParticulas, crearCieloNocturno } from './particulas.ts';
import type { PipelineRender } from '../render/pipeline.ts';

export type NombreAmbiente = 'amanecer' | 'mediodia' | 'atardecer' | 'noche' | 'lluvia';

interface CieloFisico { elevacion: number; azimut: number; turbidez: number; rayleigh: number; mie: number; mieG: number; nubes: [cobertura: number, densidad: number]; discoSolar?: boolean }

export interface Ambiente {
  nombre: string;
  descripcion: string;
  /** HDRI fotográfico (el sol se busca en la imagen) o cielo físico calculado. */
  cielo: { hdri: string } | CieloFisico;
  sol: { color: number; intensidad: number; elevacion?: number; azimut?: number };
  exposicion: number;
  entorno: number;
  fondo: number;
  niebla: { color: number; densidad: number } | null;
  humedad: number;
  fuego: number;
  lluvia: number;
  polvo: number;
  brasas: number;
  estrellas: boolean;
  viento: number;
  gradacion: { calidez: number; saturacion: number; contraste: number };
  horizonte: number;
}

/** Los 5 ambientes de la demo (sección 6). */
export const AMBIENTES: Record<NombreAmbiente, Ambiente> = {
  amanecer: {
    nombre: 'Amanecer con niebla', descripcion: 'Sol rasante y niebla baja; los braseros aún encendidos.',
    cielo: { elevacion: 4, azimut: 95, turbidez: 7, rayleigh: 2.2, mie: 0.012, mieG: 0.85, nubes: [0.35, 0.35] },
    sol: { color: 0xffb27a, intensidad: 2.4 }, exposicion: 1.0, entorno: 0.75, fondo: 1,
    niebla: { color: 0xb8a08c, densidad: 0.009 }, humedad: 0.18, fuego: 0.55, lluvia: 0, polvo: 0.25, brasas: 0.2, estrellas: false, viento: 0.4,
    gradacion: { calidez: 0.06, saturacion: 0.9, contraste: 1.0 }, horizonte: 0x8c7d70,
  },
  mediodia: {
    nombre: 'Mediodía', descripcion: 'Sol duro, sombras cortas y polvo en el aire.',
    cielo: { hdri: '/assets/hdri/kloppenheim_06_puresky_2k.hdr' },
    sol: { color: 0xfff1de, intensidad: 3.4 }, exposicion: 0.66, entorno: 1, fondo: 1,
    niebla: { color: 0xc9cfd6, densidad: 0.0015 }, humedad: 0, fuego: 0, lluvia: 0, polvo: 0.8, brasas: 0, estrellas: false, viento: 1,
    gradacion: { calidez: 0.0, saturacion: 1.0, contraste: 1.04 }, horizonte: 0x7d8a8a,
  },
  atardecer: {
    nombre: 'Atardecer', descripcion: 'La hora dorada: el acero se tiñe de naranja.',
    cielo: { hdri: '/assets/hdri/venice_sunset_1k.hdr' },
    sol: { color: 0xffa868, intensidad: 3.4, elevacion: 24 }, exposicion: 0.6, entorno: 1, fondo: 1,
    niebla: { color: 0xc89a70, densidad: 0.003 }, humedad: 0, fuego: 0.4, lluvia: 0, polvo: 0.5, brasas: 0.15, estrellas: false, viento: 0.8,
    gradacion: { calidez: 0.12, saturacion: 1.05, contraste: 1.02 }, horizonte: 0x5a4436,
  },
  noche: {
    nombre: 'Noche', descripcion: 'Antorchas, braseros y luna; brasas flotando.',
    cielo: { elevacion: -9, azimut: 250, turbidez: 2, rayleigh: 1.2, mie: 0.004, mieG: 0.8, nubes: [0.2, 0.3], discoSolar: false },
    sol: { color: 0x9db4ff, intensidad: 0.32, elevacion: 38, azimut: 210 }, exposicion: 2.4, entorno: 0.25, fondo: 0.25,
    niebla: { color: 0x0b0f18, densidad: 0.008 }, humedad: 0.05, fuego: 1, lluvia: 0, polvo: 0, brasas: 1, estrellas: true, viento: 0.5,
    gradacion: { calidez: 0.0, saturacion: 0.85, contraste: 1.05 }, horizonte: 0x080a10,
  },
  lluvia: {
    nombre: 'Lluvia', descripcion: 'Cielo cubierto, charcos, acero mojado y barro.',
    cielo: { elevacion: 30, azimut: 140, turbidez: 20, rayleigh: 0.3, mie: 0.1, mieG: 0.5, nubes: [1, 0.95], discoSolar: false },
    sol: { color: 0xc9d2de, intensidad: 0.5 }, exposicion: 0.8, entorno: 0.5, fondo: 0.5,
    niebla: { color: 0x5c636b, densidad: 0.013 }, humedad: 0.85, fuego: 0, lluvia: 1, polvo: 0, brasas: 0, estrellas: false, viento: 2,
    gradacion: { calidez: -0.05, saturacion: 0.72, contraste: 0.98 }, horizonte: 0x5d636a,
  },
};

const cargadorHdr = new HDRLoader();
const cacheHdr = new Map<string, Promise<{ tex: THREE.DataTexture; sol: THREE.Vector3 }>>();

/**
 * Busca el sol en un HDRI equirectangular: el píxel más brillante, refinado con la media ponderada
 * de su entorno. Así la luz direccional y sus sombras coinciden con el sol de la foto.
 */
export function direccionSolHdri(tex: THREE.DataTexture): THREE.Vector3 {
  const { width: w, height: h, data } = tex.image as { width: number; height: number; data: ArrayLike<number> };
  const media = tex.type === THREE.HalfFloatType;
  const val = (i: number) => (media ? THREE.DataUtils.fromHalfFloat(data[i]!) : data[i]!);
  const canales = data.length / (w * h);
  let mejor = -1, bx = 0, by = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const i = (y * w + x) * canales;
    const l = val(i) * 0.2126 + val(i + 1) * 0.7152 + val(i + 2) * 0.0722;
    if (l > mejor) { mejor = l; bx = x; by = y; }
  }
  // Fila 0 = arriba en el archivo HDR (el sol siempre está sobre el horizonte en nuestros HDRI).
  const u = (bx + 0.5) / w;
  let v = 1 - (by + 0.5) / h;
  if (v < 0.5) v = 1 - v;
  const lon = (u - 0.5) * Math.PI * 2;
  const lat = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat)).normalize();
}

function cargarHdri(url: string) {
  let p = cacheHdr.get(url);
  if (!p) {
    p = cargadorHdr.loadAsync(url).then((tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      return { tex, sol: direccionSolHdri(tex) };
    });
    cacheHdr.set(url, p);
  }
  return p;
}

function direccion(elevacionGrados: number, azimutGrados: number): THREE.Vector3 {
  const e = THREE.MathUtils.degToRad(elevacionGrados), a = THREE.MathUtils.degToRad(azimutGrados);
  return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
}

export interface ContextoAmbiente {
  renderer: THREE.WebGPURenderer;
  escena: THREE.Scene;
  arena: Arena | null;
  pipeline?: PipelineRender | null;
  /** Uniformes de humedad del acero de las armaduras (lluvia). */
  humedadArmaduras?: { value: number }[];
  /** Tamaño del mapa de sombras del sol. */
  sombras?: number;
  /** Radio que cubren las sombras del sol (toda la arena por defecto). */
  radioSombras?: number;
}

/**
 * Pone un ambiente: cielo y luz de entorno, sol (con sombras) coherente con el cielo, exposición,
 * niebla, humedad de los materiales, fuegos, lluvia, polvo, brasas, estrellas y gradación de color.
 */
export class ControlAmbiente {
  readonly sol = new THREE.DirectionalLight(0xffffff, 3);
  actual: NombreAmbiente | null = null;
  private cielo = new SkyMesh();
  private escenaCielo = new THREE.Scene();
  private cubo: THREE.CubeRenderTarget;
  private camaraCubo: THREE.CubeCamera;
  private lluvia: NubeParticulas;
  private polvo: NubeParticulas;
  private brasas: NubeParticulas;
  private nocturno: THREE.Group | null = null;
  private fuego = 0;
  private fuegoObjetivo = 0;

  constructor(private readonly c: ContextoAmbiente) {
    const s = this.sol;
    s.castShadow = true;
    const tam = c.sombras ?? 4096;
    s.shadow.mapSize.set(tam, tam);
    const R = c.radioSombras ?? 48;
    Object.assign(s.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 240 });
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.04;
    c.escena.add(s, s.target);
    this.cielo.scale.setScalar(1000);
    this.escenaCielo.add(this.cielo);
    this.cubo = new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camaraCubo = new THREE.CubeCamera(1, 3000, this.cubo);
    this.lluvia = new NubeParticulas({ cuantas: 9000, caja: [36, 22, 36], velocidad: [1.2, -9.5, 0.4], tamano: [0.012, 0.55], color: new THREE.Color(0.75, 0.8, 0.86), opacidad: 0.28 });
    this.polvo = new NubeParticulas({ cuantas: 2500, caja: [30, 10, 30], velocidad: [0.25, 0.02, 0.1], tamano: [0.012, 0.012], color: new THREE.Color(1.6, 1.4, 1.1), opacidad: 0.5, remolino: 0.6 });
    this.brasas = new NubeParticulas({ cuantas: 260, caja: [60, 16, 44], velocidad: [0.15, 0.6, 0.05], tamano: [0.018, 0.018], color: new THREE.Color(5, 1.3, 0.2), opacidad: 0.8, aditiva: true, centro: new THREE.Vector3(0, 6, 0), remolino: 0.8 });
    c.escena.add(this.lluvia.malla, this.polvo.malla, this.brasas.malla);
  }

  async aplicar(nombre: NombreAmbiente): Promise<void> {
    const a = AMBIENTES[nombre];
    const { escena, renderer } = this.c;
    let dirSol: THREE.Vector3;
    if ('hdri' in a.cielo) {
      const { tex, sol } = await cargarHdri(a.cielo.hdri);
      escena.environment = tex;
      escena.background = tex;
      dirSol = sol;
    } else {
      const k = a.cielo;
      dirSol = direccion(k.elevacion, k.azimut);
      const u = this.cielo as unknown as Record<string, { value: number | THREE.Vector3 }>;
      (u.turbidity!.value as number) = k.turbidez;
      (u.rayleigh!.value as number) = k.rayleigh;
      (u.mieCoefficient!.value as number) = k.mie;
      (u.mieDirectionalG!.value as number) = k.mieG;
      (u.sunPosition!.value as THREE.Vector3).copy(dirSol);
      (u.cloudCoverage!.value as number) = k.nubes[0];
      (u.cloudDensity!.value as number) = k.nubes[1];
      (u.showSunDisc!.value as number) = k.discoSolar === false ? 0 : 1;
      this.camaraCubo.update(renderer, this.escenaCielo);
      escena.environment = this.cubo.texture;
      escena.background = this.cubo.texture;
    }
    // La luz direccional: el sol del cielo o, de noche, la luna.
    // Con un HDRI y solo la elevación, se conserva el rumbo del sol de la foto pero se sube: desde el
    // ruedo los muros tapan el horizonte, y a 3° todo quedaría a la sombra.
    let dirLuz = dirSol.clone();
    if (a.sol.elevacion !== undefined && a.sol.azimut !== undefined) dirLuz = direccion(a.sol.elevacion, a.sol.azimut);
    else if (a.sol.elevacion !== undefined) {
      const e = THREE.MathUtils.degToRad(a.sol.elevacion);
      const hz = new THREE.Vector2(dirSol.x, dirSol.z).normalize();
      dirLuz.set(hz.x * Math.cos(e), Math.sin(e), hz.y * Math.cos(e));
    }
    if (dirLuz.y < 0.06) dirLuz.y = 0.06;
    dirLuz.normalize();
    this.sol.color.set(a.sol.color);
    this.sol.intensity = a.sol.intensidad;
    this.sol.position.copy(dirLuz).multiplyScalar(110);
    this.sol.target.position.set(0, 0, 0);
    escena.environmentIntensity = a.entorno;
    escena.backgroundIntensity = a.fondo;
    escena.backgroundBlurriness = 0.0;
    renderer.toneMappingExposure = a.exposicion;
    escena.fog = a.niebla ? new THREE.FogExp2(a.niebla.color, a.niebla.densidad) : null;
    humedadGlobal.value = a.humedad;
    for (const u of this.c.humedadArmaduras ?? []) u.value = a.humedad;
    this.lluvia.visible = a.lluvia > 0;
    this.polvo.visible = a.polvo > 0;
    this.polvo.intensidad.value = a.polvo;
    this.brasas.visible = a.brasas > 0;
    this.brasas.intensidad.value = a.brasas;
    if (this.nocturno) { escena.remove(this.nocturno); this.nocturno = null; }
    if (a.estrellas) {
      this.nocturno = crearCieloNocturno(dirLuz);
      escena.add(this.nocturno);
    }
    this.fuegoObjetivo = a.fuego;
    const arena = this.c.arena;
    if (arena) {
      arena.viento.value = a.viento;
      arena.colorHorizonte(new THREE.Color(a.horizonte));
      if (a.fuego > 0.5) arena.encenderLuces(escena);
    }
    const p = this.c.pipeline;
    if (p) {
      p.ajustes.calidez.value = a.gradacion.calidez;
      p.ajustes.saturacion.value = a.gradacion.saturacion;
      p.ajustes.contraste.value = a.gradacion.contraste;
    }
    this.actual = nombre;
  }

  actualizar(dt: number): void {
    this.fuego += (this.fuegoObjetivo - this.fuego) * (1 - Math.exp(-dt * 3));
    this.c.arena?.actualizar(dt, this.fuego);
  }
}
