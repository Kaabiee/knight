import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, velocity, metalness, roughness, packNormalToRGB, unpackRGBToNormal, sample,
  vec2, vec3, vec4, float, uniform, uv, mix, smoothstep, length, dot, max, min, screenUV, blendColor,
} from 'three/tsl';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';

export type Calidad = 'media' | 'alta' | 'ultra';

/** Presets de calidad (sección 18). Media también es la del plan B con WebGL2. */
export const PRESETS: Record<Calidad, { nombre: string; traa: boolean; gtao: boolean; ssr: boolean; bloom: boolean; resolucion: number; sombras: number }> = {
  media: { nombre: 'Media', traa: false, gtao: false, ssr: false, bloom: true, resolucion: 1, sombras: 1024 },
  alta: { nombre: 'Alta', traa: true, gtao: true, ssr: false, bloom: true, resolucion: 1, sombras: 2048 },
  // Ultra añade reflejos en pantalla (SSR). Pendiente de pulir en F11: produce destellos con el sol del HDRI.
  ultra: { nombre: 'Ultra', traa: true, gtao: true, ssr: true, bloom: true, resolucion: 1, sombras: 4096 },
};

/**
 * Exposición física: apertura (f), obturador (s) e ISO, como una cámara real.
 * `compensacion` (EV) calibra la escena: los HDRI no vienen en luminancias absolutas.
 */
export function exposicionFisica(apertura: number, obturador: number, iso: number, compensacion = 0): number {
  const ev100 = Math.log2((apertura * apertura) / obturador) - Math.log2(iso / 100);
  return 1 / (1.2 * 2 ** (ev100 - compensacion));
}

/**
 * Cadena de imagen del juego: pasada de escena con MRT (color, normales, materiales, velocidad) →
 * reflejos (SSR) → oclusión ambiental (GTAO) → antialiasing temporal (TRAA) → bloom →
 * profundidad de campo (modo foto) → gradación de color, viñeta y grano. El tonemapping
 * (AgX) y el espacio de color de salida los aplica el RenderPipeline al final.
 */
export class PipelineRender {
  readonly pipeline: THREE.RenderPipeline;
  readonly ajustes = {
    bloomFuerza: uniform(0.06),
    bloomUmbral: uniform(4.0),
    grano: uniform(0.025),
    vineta: uniform(0.28),
    saturacion: uniform(1.0),
    calidez: uniform(0.0),
    contraste: uniform(1.0),
    aoFuerza: uniform(1.0),
    dofFoco: uniform(2.0),
    dofFocal: uniform(0.25),
    dofBokeh: uniform(3.0),
    tiempo: uniform(0),
  };
  readonly calidad: Calidad;

  constructor(renderer: THREE.WebGPURenderer, escena: THREE.Scene, private camara: THREE.Camera, calidad: Calidad) {
    this.calidad = calidad;
    const p = { ...PRESETS[calidad] };
    const q = new URLSearchParams(location.search);
    for (const k of ['traa', 'gtao', 'ssr', 'bloom'] as const) if (q.has('sin' + k)) p[k] = false;
    const a = this.ajustes;
    this.pipeline = new THREE.RenderPipeline(renderer);

    const escenaPass = pass(escena, camara, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 0 });
    const necesitaMRT = p.ssr || p.gtao || p.traa;
    if (necesitaMRT) {
      escenaPass.setMRT(mrt({
        output,
        normal: packNormalToRGB(normalView),
        metalrough: vec2(metalness, roughness),
        velocity,
      }));
    }
    const color = escenaPass.getTextureNode('output');
    const profundidad = escenaPass.getTextureNode('depth');
    let imagen: ReturnType<typeof vec4> = color as unknown as ReturnType<typeof vec4>;

    if (necesitaMRT) {
      const texNormal = escenaPass.getTextureNode('normal');
      const normal = sample((u) => unpackRGBToNormal(texNormal.sample(u)));
      const metalRough = escenaPass.getTextureNode('metalrough');
      if (p.ssr) {
        const paseSSR = ssr(color, profundidad, normal, {
          metalnessNode: metalRough.r,
          roughnessNode: metalRough.g,
          camera: camara,
        });
        paseSSR.resolutionScale = 0.5;
        paseSSR.maxDistance.value = 6;
        paseSSR.thickness.value = 0.03;
        // Se limita el brillo del reflejo: el disco del sol del HDRI produce destellos sueltos.
        const reflejo = vec4(min(paseSSR.rgb, vec3(1.5)), paseSSR.a);
        imagen = blendColor(imagen, reflejo) as unknown as typeof imagen;
      }
      if (p.gtao) {
        const paseAO = ao(profundidad, normal, camara);
        paseAO.resolutionScale = 0.5;
        paseAO.radius.value = 0.5;
        paseAO.thickness.value = 1.5;
        // Con TRAA, el AO puede rotar sus muestras cada cuadro y el antialiasing temporal las promedia.
        paseAO.useTemporalFiltering = p.traa;
        const aoTex = p.traa ? paseAO.getTextureNode() : denoise(paseAO.getTextureNode(), profundidad, normal, camara);
        const oclusion = (aoTex as unknown as ReturnType<typeof paseAO.getTextureNode>).sample(screenUV).r;
        imagen = vec4(imagen.rgb.mul(mix(float(1), oclusion, a.aoFuerza)), imagen.a);
      }
      if (p.traa) {
        imagen = traa(imagen, profundidad, escenaPass.getTextureNode('velocity'), camara) as unknown as typeof imagen;
      }
    }
    if (p.bloom) {
      const b = bloom(imagen, a.bloomFuerza, 0.45, a.bloomUmbral);
      imagen = vec4(imagen.rgb.add(b.rgb), imagen.a);
    }
    if (!p.traa) imagen = fxaa(imagen) as unknown as typeof imagen;
    this.sinDOF = imagen;
    this.conDOF = dof(imagen, escenaPass.getViewZNode(), a.dofFoco, a.dofFocal, a.dofBokeh) as unknown as typeof imagen;
    this.armarSalida(false);
  }

  private sinDOF!: ReturnType<typeof vec4>;
  private conDOF!: ReturnType<typeof vec4>;

  /** La profundidad de campo solo se calcula en el modo foto: al activarla se recompone la salida. */
  activarDOF(activo: boolean): void {
    this.armarSalida(activo);
  }

  private armarSalida(conDOF: boolean): void {
    const a = this.ajustes;
    let imagen = conDOF ? this.conDOF : this.sinDOF;

    // Gradación de color sencilla, viñeta y grano de película (en lineal, antes del tonemapping).
    let rgb = imagen.rgb;
    const lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(lum), rgb, a.saturacion);
    rgb = rgb.mul(vec3(float(1).add(a.calidez.mul(0.08)), 1, float(1).sub(a.calidez.mul(0.08))));
    rgb = max(rgb.sub(lum).mul(a.contraste).add(lum), vec3(0));
    const centro = uv().sub(0.5);
    const vin = smoothstep(float(0.85), float(0.25), length(centro.mul(vec2(1.0, 0.8))));
    rgb = rgb.mul(mix(float(1).sub(a.vineta), float(1), vin));
    const ruido = uv().add(a.tiempo.mul(0.137)).mul(vec2(1271.3, 3117.7)).sin().mul(43758.5453).fract().sub(0.5);
    rgb = rgb.add(ruido.mul(a.grano).mul(rgb.add(0.02)));
    this.pipeline.outputNode = vec4(rgb, 1);
    this.pipeline.needsUpdate = true;
  }

  cambiarCamara(c: THREE.Camera): void {
    this.camara = c;
  }

  render(dt = 1 / 60): void {
    this.ajustes.tiempo.value = (this.ajustes.tiempo.value + dt) % 1000;
    this.pipeline.render();
  }

  liberar(): void {
    this.pipeline.dispose();
  }
}

/** Calidad por defecto: Alta con WebGPU, Media con WebGL2 o con `?calidad=media`. */
export function calidadInicial(backend: string): Calidad {
  const q = new URLSearchParams(location.search).get('calidad');
  if (q === 'media' || q === 'alta' || q === 'ultra') return q;
  return backend === 'WebGPU' ? 'alta' : 'media';
}
