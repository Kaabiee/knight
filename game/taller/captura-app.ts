import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { crearRenderer, cargarEntorno } from '../src/render/renderer.ts';
import { PipelineRender } from '../src/render/pipeline.ts';
import { definicionDeClave } from '../src/characters/equipo.ts';
import { Caballero } from '../src/characters/caballero.ts';
import { MaterialesArmadura } from '../src/characters/materiales-armadura.ts';
import { aplicarClip, type ClipCapturado } from '../src/animation/clip.ts';
import { limpiar, type CuadroCrudo, type Punto } from './animacion/captura.ts';
import { guardarArchivo } from './guardar.ts';

/** Herramienta de captura por video del Taller (MediaPipe Pose en el navegador). */
const canvas = document.querySelector<HTMLCanvasElement>('#lienzo')!;
const video = document.querySelector<HTMLVideoElement>('#video')!;
const aviso = document.querySelector<HTMLDivElement>('#aviso')!;
const { renderer, backend } = await crearRenderer(canvas);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 100);
camara.position.set(0, 1.3, -4.2);
const controles = new OrbitControls(camara, canvas);
controles.target.set(0, 1, 0);
await cargarEntorno(renderer, escena, '/assets/hdri/studio_small_09_1k.hdr');
escena.backgroundBlurriness = 0.6;
escena.backgroundIntensity = 0.3;
renderer.toneMappingExposure = 0.8;
const suelo = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 0.9 }));
suelo.rotation.x = -Math.PI / 2;
suelo.receiveShadow = true;
const sol = new THREE.DirectionalLight(0xffffff, 2);
sol.position.set(2, 4, -3);
sol.castShadow = true;
escena.add(suelo, sol);
const matsArmadura = new MaterialesArmadura();
const cuerpo = { altura: 1.78, complexion: 1, tipo: 'masculino' as 'masculino' | 'femenino', atuendo: 'malla' as 'gambeson' | 'malla' };
const defDe = () => ({ ...definicionDeClave(cuerpo.atuendo === 'malla' ? 'maniqui_malla' : 'maniqui_gambeson'), cuerpo: { altura: cuerpo.altura, complexion: cuerpo.complexion, tipo: cuerpo.tipo } });
let caballero = new Caballero({ definicion: defDe() });
void matsArmadura;
escena.add(caballero.grupo);
/** Rehace el caballero con otras proporciones (el esqueleto y los pesos se generan solos). */
function rehacerCuerpo(): void {
  escena.remove(caballero.grupo);
  caballero.malla.geometry.dispose();
  caballero = new Caballero({ definicion: defDe() });
  escena.add(caballero.grupo);
}
const pipeline = new PipelineRender(renderer, escena, camara, backend === 'WebGPU' ? 'alta' : 'media');

const estado = { fps: 30, cuadros: 0, detectados: 0, nombre: 'captura', reproducir: true, mensaje: 'carga un video' };
const limpieza = { suavizado: 2, inicio: 0, fin: 1, bucle: true, pisarSuelo: true };
let crudo: CuadroCrudo[] = [];
let clip: ClipCapturado | null = null;
let detector: PoseLandmarker | null = null;

async function prepararDetector(): Promise<PoseLandmarker> {
  if (detector) return detector;
  const archivos = await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm');
  detector = await PoseLandmarker.createFromOptions(archivos, {
    baseOptions: { modelAssetPath: '/taller/modelos/pose_landmarker_full.task', delegate: 'GPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  return detector;
}

/** Recorre el video cuadro a cuadro (a `fps`) y guarda los puntos 3D de cada uno. */
async function procesar(): Promise<void> {
  const d = await prepararDetector();
  crudo = [];
  estado.detectados = 0;
  const paso = 1 / estado.fps;
  for (let t = 0; t < video.duration; t += paso) {
    video.currentTime = t;
    await new Promise<void>((ok) => video.addEventListener('seeked', () => ok(), { once: true }));
    const r = d.detectForVideo(video, Math.round(t * 1000));
    const mundo = r.worldLandmarks?.[0];
    crudo.push({ t, puntos: mundo ? mundo.map((p) => [p.x, p.y, p.z] as Punto) : null });
    if (mundo) estado.detectados++;
    estado.cuadros = crudo.length;
    estado.mensaje = `procesando ${Math.round((t / video.duration) * 100)} %`;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }
  estado.mensaje = `${estado.detectados} de ${crudo.length} cuadros con cuerpo detectado`;
  recalcular();
}

function recalcular(): void {
  if (!crudo.some((c) => c.puntos)) return;
  clip = limpiar(crudo, estado.fps, limpieza);
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

const gui = new GUI({ title: 'Captura de movimiento' });
const entrada = document.createElement('input');
entrada.type = 'file';
entrada.accept = 'video/*';
entrada.addEventListener('change', async () => {
  const f = entrada.files?.[0];
  if (!f) return;
  video.src = URL.createObjectURL(f);
  await new Promise<void>((ok) => video.addEventListener('loadeddata', () => ok(), { once: true }));
  estado.nombre = f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  aviso.style.display = 'none';
  await procesar();
});
gui.add({ cargar: () => entrada.click() }, 'cargar').name('Cargar video…');
gui.add(estado, 'fps', [24, 30, 60]).name('Cuadros por segundo');
gui.add(estado, 'mensaje').name('Estado').disable().listen();
const fl = gui.addFolder('Limpieza');
fl.add(limpieza, 'suavizado', 0, 8, 1).name('Suavizado').onChange(recalcular);
fl.add(limpieza, 'inicio', 0, 0.95, 0.01).name('Recortar inicio').onChange(recalcular);
fl.add(limpieza, 'fin', 0.05, 1, 0.01).name('Recortar final').onChange(recalcular);
fl.add(limpieza, 'bucle').name('Bucle').onChange(recalcular);
fl.add(limpieza, 'pisarSuelo').name('Pies en el suelo').onChange(recalcular);
const fc = gui.addFolder('Cuerpo');
fc.add(cuerpo, 'altura', 1.5, 2.0, 0.01).name('Altura (m)').onFinishChange(rehacerCuerpo);
fc.add(cuerpo, 'complexion', 0.8, 1.3, 0.01).name('Complexión').onFinishChange(rehacerCuerpo);
fc.add(cuerpo, 'tipo', ['masculino', 'femenino']).name('Tipo de cuerpo').onChange(rehacerCuerpo);
fc.add(cuerpo, 'atuendo', ['gambeson', 'malla']).name('Armadura').onChange(rehacerCuerpo);
gui.add(estado, 'reproducir').name('Reproducir');
gui.add(estado, 'nombre').name('Nombre del clip');
gui.add({
  guardar: async () => {
    if (!clip) return;
    const r = await guardarArchivo(`game/public/assets/animaciones/${estado.nombre}.json`, JSON.stringify(clip));
    estado.mensaje = `guardado: ${r.ruta} (${(r.bytes / 1024).toFixed(0)} KB)`;
  },
}, 'guardar').name('Guardar clip en el juego');

let t = 0;
const liza = (window as unknown as { __liza: Record<string, unknown> }).__liza;
Object.assign(liza, { escena: 'captura', prepararDetector, cargarCrudo: (c: CuadroCrudo[]) => { crudo = c; recalcular(); }, clip: () => clip });
renderer.setAnimationLoop(() => {
  if (clip && estado.reproducir) {
    t += 1 / 60;
    aplicarClip(caballero, clip, t);
  }
  controles.update();
  pipeline.render();
});
liza.listo = true;
