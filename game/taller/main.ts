import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';
import { crearRenderer, cargarEntorno } from '../src/render/renderer.ts';
import { PipelineRender, calidadInicial, type Calidad } from '../src/render/pipeline.ts';
import { PanelDepuracion } from '../src/render/panel-depuracion.ts';
import { MaterialesArmadura } from '../src/characters/materiales-armadura.ts';
import { asegurarAtributosHorneado } from '../src/render/materiales.ts';
import { crearBacinete, PARAMS_BACINETE, PIVOTE_VISERA, RESPIRADEROS, type ParamsBacinete } from './armaduras/bacinete.ts';
import { hornearGrupo } from './horneado/hornear.ts';
import { exportarGLB } from './exportar/exportar.ts';
import { guardarArchivo } from './guardar.ts';

/**
 * El Taller (sección 4 del plan): aquí se fabrican las piezas con código y controles deslizantes,
 * se revisan en la sala de inspección, se hornean y se exportan al juego. Solo en desarrollo.
 */
const HDRIS: Record<string, string> = {
  Atardecer: '/assets/hdri/kloppenheim_06_puresky_2k.hdr',
  Estudio: '/assets/hdri/studio_small_09_1k.hdr',
  Venecia: '/assets/hdri/venice_sunset_1k.hdr',
};
const CLAVE = 'liza.taller.bacinete';

const canvas = document.querySelector<HTMLCanvasElement>('#lienzo')!;
const { renderer, backend, gpuTiempos } = await crearRenderer(canvas);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 100);
camara.position.set(0.62, 1.75, -0.95);
const controles = new OrbitControls(camara, canvas);
controles.target.set(0, 1.62, 0);
controles.enableDamping = true;
controles.minDistance = 0.12;
controles.maxDistance = 5;
const panel = new PanelDepuracion(renderer, backend, gpuTiempos);
const liza = (window as unknown as { __liza: Record<string, unknown> }).__liza;

// --- Sala de inspección: plataforma giratoria sobre un pedestal ---
const sala = new THREE.Group();
escena.add(sala);
const suelo = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.9 }));
suelo.rotation.x = -Math.PI / 2;
suelo.receiveShadow = true;
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.25, 48), new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.75 }));
pedestal.position.y = 0.625;
pedestal.castShadow = pedestal.receiveShadow = true;
const plato = new THREE.Group();
plato.position.y = 1.25;
const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 64), new THREE.MeshStandardMaterial({ color: 0x1b1814, roughness: 0.4, metalness: 0.1 }));
disco.position.y = 0.0125;
disco.receiveShadow = true;
// Busto de madera que sostiene el yelmo (los ojos quedan a 0.37 m del plato).
const busto = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 8, 24), new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.7 }));
busto.position.y = 0.2;
plato.add(disco, busto);
sala.add(suelo, pedestal, plato);
const sol = new THREE.DirectionalLight(0xfff2e0, 2.2);
sol.position.set(-2, 4, -2.5);
sol.target.position.set(0, 1.5, 0);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 1, far: 10 });
sol.shadow.bias = -0.0002;
escena.add(sol, sol.target);

// --- Estado ---
const guardado = (() => { try { return JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); } catch { return null; } })();
const params: ParamsBacinete = { ...PARAMS_BACINETE, retoques: [], ...(guardado?.forma ?? {}) };
const mats = new MaterialesArmadura();
if (guardado?.acero) Object.assign(mats.params.acero, guardado.acero);
const ajustes = {
  hdri: 'Atardecer', exposicion: 0.75, giratoria: false, macro: false, malla: false, sol: true,
  calidad: calidadInicial(backend) as Calidad, hornearSolo: true,
  estado: '', triangulos: 0, vertices: 0,
};
let entorno = await cargarEntorno(renderer, escena, HDRIS[ajustes.hdri]!);
renderer.toneMappingExposure = ajustes.exposicion;
escena.backgroundBlurriness = 0.5;
escena.backgroundIntensity = 0.35;
let pipeline = new PipelineRender(renderer, escena, camara, ajustes.calidad);
pipeline.ajustes.vineta.value = 0.35;

let yelmo = new THREE.Group();
let visera = new THREE.Group();
plato.add(yelmo);

function construir(hornear: boolean): void {
  const t0 = performance.now();
  plato.remove(yelmo);
  yelmo.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  yelmo = new THREE.Group();
  yelmo.name = 'bacinete';
  yelmo.position.y = 0.37;
  visera = new THREE.Group();
  visera.name = 'visera';
  visera.position.copy(PIVOTE_VISERA);
  yelmo.add(visera);
  let tris = 0, verts = 0;
  for (const pieza of crearBacinete(params)) {
    asegurarAtributosHorneado(pieza.geometria);
    const agujeros = pieza.nombre === 'visera' && params.respiraderos ? RESPIRADEROS : undefined;
    const m = new THREE.Mesh(pieza.geometria, mats.obtener(pieza.material, agujeros));
    m.name = pieza.nombre;
    m.userData = { material: pieza.material, grupo: pieza.grupo ?? null, agujeros: agujeros ?? null };
    m.castShadow = m.receiveShadow = true;
    if (pieza.grupo === 'visera') {
      pieza.geometria.translate(-PIVOTE_VISERA.x, -PIVOTE_VISERA.y, -PIVOTE_VISERA.z);
      visera.add(m);
    } else yelmo.add(m);
    tris += (pieza.geometria.index ? pieza.geometria.index.count : pieza.geometria.getAttribute('position').count) / 3;
    verts += pieza.geometria.getAttribute('position').count;
  }
  visera.rotation.x = THREE.MathUtils.degToRad(params.aperturaVisera);
  plato.add(yelmo);
  ajustes.triangulos = Math.round(tris);
  ajustes.vertices = verts;
  let msg = `generado en ${(performance.now() - t0).toFixed(0)} ms`;
  if (hornear) {
    const r = hornearGrupo(yelmo, { rayos: 40, distancia: 0.08, semilla: params.semilla });
    msg += ` · horneado ${(r.ms / 1000).toFixed(1)} s`;
  }
  ajustes.estado = msg;
  panel.ponerExtra('Pieza', `${ajustes.triangulos.toLocaleString('es')} tri`);
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

function guardarLocal(): void {
  const { color, ...acero } = mats.params.acero;
  void color;
  localStorage.setItem(CLAVE, JSON.stringify({ forma: params, acero }));
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
function reconstruirLuego(): void {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { construir(ajustes.hornearSolo); guardarLocal(); }, 180);
}

// --- Controles ---
const gui = new GUI({ title: 'El Taller · Bacinete' });
const fForma = gui.addFolder('Forma del cráneo');
fForma.add(params, 'anchoCraneo', 0.09, 0.13, 0.001).name('Ancho').onChange(reconstruirLuego);
fForma.add(params, 'largoCraneo', 0.1, 0.16, 0.001).name('Largo').onChange(reconstruirLuego);
fForma.add(params, 'altoCraneo', 0.15, 0.28, 0.001).name('Alto').onChange(reconstruirLuego);
fForma.add(params, 'punta', 0, 1, 0.01).name('Punta').onChange(reconstruirLuego);
fForma.add(params, 'puntaAtras', 0, 0.08, 0.001).name('Punta hacia atrás').onChange(reconstruirLuego);
fForma.add(params, 'nuca', -0.25, -0.1, 0.001).name('Nuca').onChange(reconstruirLuego);
fForma.add(params, 'mejilla', -0.18, -0.05, 0.001).name('Mejillas').onChange(reconstruirLuego);
const fVisera = gui.addFolder('Visera');
fVisera.add(params, 'aperturaVisera', 0, 95, 1).name('Apertura (°)').onChange((v: number) => { visera.rotation.x = THREE.MathUtils.degToRad(v); guardarLocal(); });
fVisera.add(params, 'hocico', 0.06, 0.22, 0.001).name('Hocico').onChange(reconstruirLuego);
fVisera.add(params, 'alturaHocico', -0.1, 0.02, 0.001).name('Altura del hocico').onChange(reconstruirLuego);
fVisera.add(params, 'abombado', 0, 0.06, 0.001).name('Abombado').onChange(reconstruirLuego);
fVisera.add(params, 'ranuraOjos', 0.012, 0.05, 0.001).name('Ranuras de los ojos').onChange(reconstruirLuego);
fVisera.add(params, 'respiraderos', 0, 1, 1).name('Respiraderos').onChange(reconstruirLuego);
const fDet = gui.addFolder('Detalles y variación');
fDet.add(params, 'semilla', 1, 999, 1).name('Semilla').onChange(reconstruirLuego);
fDet.add(params, 'remaches', 8, 40, 1).name('Remaches').onChange(reconstruirLuego);
fDet.add(params, 'abolladuras', 0, 30, 1).name('Abolladuras').onChange(reconstruirLuego);
fDet.add(params, 'profundidadAbolladuras', 0, 0.006, 0.0001).name('Profundidad').onChange(reconstruirLuego);
fDet.add(params, 'asimetria', 0, 0.05, 0.001).name('Asimetría').onChange(reconstruirLuego);
fDet.add(params, 'caidaMalla', 0.08, 0.32, 0.005).name('Caída del almófar').onChange(reconstruirLuego);
fDet.add(params, 'detalle', 0.5, 2, 0.25).name('Resolución').onChange(reconstruirLuego);
const fMat = gui.addFolder('Material del acero');
const u = mats.acero.u;
const pa = mats.params.acero;
const enlazar = (clave: keyof typeof pa & keyof typeof u, nombre: string) =>
  fMat.add(pa, clave, 0, 1, 0.01).name(nombre).onChange((v: number) => { u[clave].value = v; guardarLocal(); });
enlazar('pulido', 'Pulido');
enlazar('martillado', 'Marcas de martillo');
enlazar('rayado', 'Rayado direccional');
enlazar('desgaste', 'Desgaste en aristas');
enlazar('suciedad', 'Suciedad');
enlazar('oxido', 'Óxido');
enlazar('aceite', 'Aceite');
enlazar('humedad', 'Humedad');
for (const k of ['pulido', 'martillado', 'rayado', 'desgaste', 'suciedad', 'oxido', 'aceite', 'humedad'] as const) u[k].value = pa[k];
const fEsc = gui.addFolder('Sala de inspección');
fEsc.add(ajustes, 'hdri', Object.keys(HDRIS)).name('Cielo').onChange(async (k: string) => {
  entorno.dispose();
  entorno = await cargarEntorno(renderer, escena, HDRIS[k]!);
});
fEsc.add(ajustes, 'exposicion', 0.2, 2.5, 0.01).name('Exposición').onChange((v: number) => (renderer.toneMappingExposure = v));
fEsc.add(ajustes, 'giratoria').name('Plataforma giratoria');
fEsc.add(ajustes, 'macro').name('Cámara macro').onChange((v: boolean) => { camara.fov = v ? 9 : 30; camara.updateProjectionMatrix(); });
fEsc.add(ajustes, 'malla').name('Ver malla').onChange((v: boolean) => {
  yelmo.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.MeshStandardMaterial).wireframe = v; });
});
fEsc.add(ajustes, 'sol').name('Sol').onChange((v: boolean) => (sol.visible = v));
fEsc.add(ajustes, 'calidad', ['media', 'alta', 'ultra']).name('Calidad').onChange((q: Calidad) => {
  pipeline.liberar();
  pipeline = new PipelineRender(renderer, escena, camara, q);
});
const acciones = {
  hornear: () => { const r = hornearGrupo(yelmo, { rayos: 96, distancia: 0.08, semilla: params.semilla }); ajustes.estado = `horneado fino: ${r.vertices.toLocaleString('es')} vértices en ${(r.ms / 1000).toFixed(1)} s`; gui.controllersRecursive().forEach((c) => c.updateDisplay()); },
  exportar: async () => {
    ajustes.estado = 'exportando…';
    const glb = await exportarGLB(yelmo, params, { pivoteVisera: PIVOTE_VISERA.toArray() });
    const r = await guardarArchivo('game/public/assets/armaduras/bacinete.glb', glb as Uint8Array<ArrayBuffer>);
    await guardarArchivo('game/taller/armaduras/bacinete.receta.json', JSON.stringify({ forma: params, acero: { ...pa, color: undefined } }, null, 2));
    ajustes.estado = `exportado: ${(r.bytes / 1024).toFixed(0)} KB → ${r.ruta}`;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    return r;
  },
  foto: () => {
    pipeline.render();
    canvas.toBlob(async (b) => { if (b) await guardarArchivo(`art/taller/bacinete-${Date.now()}.png`, b); });
  },
  restablecer: () => { Object.assign(params, PARAMS_BACINETE); construir(true); guardarLocal(); },
};
// --- Pincel de escultura: Alt + clic hunde, Alt + Mayús + clic levanta, Alt + Ctrl + clic suaviza ---
const pincel = { radio: 0.02, fuerza: 0.6, deshacer: () => { params.retoques.pop(); construir(ajustes.hornearSolo); guardarLocal(); }, borrar: () => { params.retoques = []; construir(true); guardarLocal(); } };
const fPincel = gui.addFolder('Pincel (Alt + clic)');
fPincel.add(pincel, 'radio', 0.005, 0.06, 0.001).name('Radio (m)');
fPincel.add(pincel, 'fuerza', 0.05, 2, 0.01).name('Fuerza');
fPincel.add(pincel, 'deshacer').name('Deshacer pincelada');
fPincel.add(pincel, 'borrar').name('Borrar retoques');
const rayo = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => {
  if (!e.altKey) return;
  e.preventDefault();
  const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  rayo.setFromCamera(ndc, camara);
  const hit = rayo.intersectObject(yelmo, true).find((h) => ['craneo', 'visera'].includes(h.object.name));
  if (!hit) return;
  // Al espacio del yelmo con la visera cerrada.
  const local = hit.object.name === 'visera'
    ? visera.worldToLocal(hit.point.clone()).add(PIVOTE_VISERA)
    : yelmo.worldToLocal(hit.point.clone());
  params.retoques.push({ p: [local.x, local.y, local.z], r: pincel.radio, f: pincel.fuerza, tipo: e.shiftKey ? 'levantar' : e.ctrlKey ? 'suavizar' : 'hundir' });
  construir(false);
  guardarLocal();
}, { capture: true });

const fAcc = gui.addFolder('Acciones');
fAcc.add(ajustes, 'hornearSolo').name('Hornear al cambiar');
fAcc.add(acciones, 'hornear').name('Hornear fino (96 rayos)');
fAcc.add(acciones, 'exportar').name('Exportar al juego (.glb)');
fAcc.add(acciones, 'foto').name('Foto a art/taller');
fAcc.add(acciones, 'restablecer').name('Restablecer receta');
fAcc.add(ajustes, 'estado').name('Estado').disable();
fAcc.add(ajustes, 'triangulos').name('Triángulos').disable();
fDet.close();
fMat.close();

construir(true);
window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
});
window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') panel.alternar(); });
Object.assign(liza, { escena: 'taller', params, acciones, visera: () => visera, camara, controles, construir });
renderer.setAnimationLoop(() => {
  panel.inicio();
  if (ajustes.giratoria) plato.rotation.y += 0.004;
  controles.update();
  pipeline.render();
  panel.fin();
});
liza.listo = true;
