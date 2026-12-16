import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export interface Lienzo {
  renderer: THREE.WebGPURenderer;
  backend: 'WebGPU' | 'WebGL2';
  gpuTiempos: boolean;
}

/**
 * Crea el renderer. Usa WebGPU si existe y, si no, cambia solo a WebGL2 (calidad Media).
 * `?webgl=1` en la dirección fuerza WebGL2 para probar el plan B.
 */
export async function crearRenderer(canvas: HTMLCanvasElement): Promise<Lienzo> {
  const forzarWebGL = new URLSearchParams(location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: forzarWebGL, trackTimestamp: true, powerPreference: 'high-performance' });
  await renderer.init();
  const esWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  renderer.setPixelRatio(proporcionPixeles(esWebGPU ? 1080 : 900));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const gpuTiempos = !!(renderer.backend as { trackTimestamp?: boolean }).trackTimestamp;
  return { renderer, backend: esWebGPU ? 'WebGPU' : 'WebGL2', gpuTiempos };
}

/**
 * Resolución interna fija por altura (sección 18: 1080p en Alta, 900p en Media) en vez de la
 * densidad de la pantalla: en una pantalla Retina se dibujaría al doble sin necesidad.
 */
export function proporcionPixeles(alturaObjetivo: number): number {
  return Math.min(window.devicePixelRatio, Math.max(1, alturaObjetivo / window.innerHeight));
}

export async function cargarEntorno(renderer: THREE.WebGPURenderer, escena: THREE.Scene, url: string, fondo = true): Promise<THREE.Texture> {
  const hdr = await new HDRLoader().loadAsync(url);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  escena.environment = hdr;
  if (fondo) {
    escena.background = hdr;
    escena.backgroundBlurriness = 0.02;
  }
  void renderer;
  return hdr;
}

export function ajustarAlTamano(renderer: THREE.WebGPURenderer, camara: THREE.PerspectiveCamera): () => void {
  const f = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
  };
  window.addEventListener('resize', f);
  return () => window.removeEventListener('resize', f);
}
