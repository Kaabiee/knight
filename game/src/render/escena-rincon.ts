import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ajustarAlTamano, cargarEntorno, crearRenderer } from './renderer.ts';
import { PanelDepuracion } from './panel-depuracion.ts';
import { PipelineRender, calidadInicial } from './pipeline.ts';
import { ModoFoto, descargar } from '../camera/modo-foto.ts';
import { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import { cargarArmadura } from '../characters/cargar-armadura.ts';
import { crearMuro, crearSoporte, crearSueloArena } from '../world/rincon.ts';

/**
 * Prueba de realismo de F2 (`?escena=rincon`): el bacinete hecho en el Taller, en un rincón de la
 * arena al atardecer. Entregable: una foto y un clip de 10 segundos.
 */
export async function iniciarEscenaRincon(canvas: HTMLCanvasElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  const { renderer, backend, gpuTiempos } = await crearRenderer(canvas);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.03, 300);
  camara.position.set(1.05, 1.72, -1.55);
  ajustarAlTamano(renderer, camara);
  await cargarEntorno(renderer, escena, '/assets/hdri/venice_sunset_1k.hdr');
  escena.backgroundBlurriness = 0.15;
  renderer.toneMappingExposure = 0.7;

  // Sol bajo de atardecer que entra rasante por el arco.
  const sol = new THREE.DirectionalLight(0xffb27a, 3.2);
  sol.position.set(-6, 3.2, -7);
  sol.target.position.set(0, 1, 1.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
  sol.shadow.bias = -0.0003;
  sol.shadow.normalBias = 0.02;
  escena.add(sol, sol.target);

  escena.add(crearSueloArena());
  const muro = crearMuro();
  muro.position.set(0, 0, 2.2);
  escena.add(muro);

  const soporte = crearSoporte();
  soporte.position.set(0.15, 0, 0);
  escena.add(soporte);
  const mats = new MaterialesArmadura();
  const yelmo = await cargarArmadura('/assets/armaduras/bacinete.glb', mats);
  yelmo.raiz.position.set(0.15, 1.585, 0);
  yelmo.raiz.rotation.y = -0.35;
  escena.add(yelmo.raiz);
  const visera = yelmo.moviles.visera;
  if (visera && params.has('abierta')) visera.rotation.x = 1.25;

  const controles = new OrbitControls(camara, canvas);
  controles.target.set(0.15, 1.6, 0);
  controles.enableDamping = true;
  controles.minDistance = 0.25;
  controles.maxDistance = 12;
  controles.maxPolarAngle = Math.PI * 0.49;

  const panel = new PanelDepuracion(renderer, backend, gpuTiempos);
  if (!params.has('stats')) panel.alternar();
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') panel.alternar(); });
  const pipeline = new PipelineRender(renderer, escena, camara, calidadInicial(backend));
  panel.ponerExtra('Calidad', pipeline.calidad);

  // En desarrollo, fotos y clips van a art/entregas (plugin "guardar"); en la demo se descargan.
  const guardar = async (nombre: string, datos: Blob) => {
    if (import.meta.env.DEV) {
      const r = await fetch(`/__guardar?ruta=${encodeURIComponent(`art/entregas/${nombre}`)}`, { method: 'POST', body: datos });
      console.log('guardado', nombre, r.status);
    } else await descargar(nombre, datos);
  };
  const foto = new ModoFoto(renderer, camara, pipeline, guardar, 'Modo foto · rincón F2');
  foto.params.focal = 60;
  foto.params.apertura = 2.8;
  foto.aplicar();
  foto.enfocarEn(yelmo.raiz.position);
  if (params.has('sinpanel')) foto.gui.hide();

  const giro = params.has('girar');
  let t = 0;
  const liza = (window as unknown as { __liza: Record<string, unknown> }).__liza;
  Object.assign(liza, { escena: 'rincon', foto, camara, controles, yelmo, pipeline });
  renderer.setAnimationLoop(() => {
    panel.inicio();
    const dt = 1 / 60;
    t += dt;
    if (giro) {
      // Paseo lento de cámara alrededor del yelmo (para el clip de entrega).
      const a = -0.6 + Math.sin(t * 0.18) * 0.75;
      camara.position.set(0.15 + Math.sin(a) * 1.7, 1.68 + Math.sin(t * 0.25) * 0.06, Math.cos(a) * -1.7);
      foto.enfocarEn(yelmo.raiz.position);
      if (visera) visera.rotation.x = Math.max(0, Math.sin(t * 0.5 - 1.5)) * 1.2;
    }
    controles.update();
    pipeline.render(dt);
    panel.fin();
  });
  liza.listo = true;
}
