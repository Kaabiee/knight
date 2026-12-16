import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';
import { crearRenderer, cargarEntorno } from '../../src/render/renderer.ts';
import { PipelineRender, calidadInicial } from '../../src/render/pipeline.ts';
import { METALES, asegurarAtributosHorneado, crearMaterialMetal } from '../../src/render/materiales.ts';
import { ARMAS, ARMAS_DEMO } from '../../src/combat/datos.ts';
import { GUARDAS, HOJAS, POMOS, fundirPorMaterial, generarArma, recetaDe, type MaterialArma, type RecetaArma } from '../../src/armas/generador.ts';
import { exportarGLB } from '../exportar/exportar.ts';
import { guardarArchivo } from '../guardar.ts';

/**
 * El Taller de armas (F6): el generador de armas con sus controles. Cada arma de la demo con su
 * receta por defecto (perfil de Oakeshott, guarda, pomo, cabeza), su peso y su punto de equilibrio
 * calculados con densidades reales, y la exportación a .glb. Solo en desarrollo.
 */
const canvas = document.querySelector<HTMLCanvasElement>('#lienzo')!;
const { renderer, backend } = await crearRenderer(canvas);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.01, 100);
camara.position.set(0.9, 1.3, 3.6);
const controles = new OrbitControls(camara, canvas);
controles.target.set(0, 1.0, 0);
controles.enableDamping = true;
await cargarEntorno(renderer, escena, '/assets/hdri/studio_small_09_1k.hdr');
escena.backgroundBlurriness = 0.6;
escena.backgroundIntensity = 0.3;
renderer.toneMappingExposure = 0.8;
const pipeline = new PipelineRender(renderer, escena, camara, calidadInicial(backend));

const suelo = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.9 }));
suelo.rotation.x = -Math.PI / 2;
suelo.receiveShadow = true;
const sol = new THREE.DirectionalLight(0xfff2e0, 2.4);
sol.position.set(-2, 4, 2.5);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
escena.add(suelo, sol);
// Referencia de escala: una vara de 1,80 m (la altura del caballero).
const vara = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xd6b26a }));
vara.position.set(-0.6, 0.9, 0);
escena.add(vara);

const mats: Record<MaterialArma, THREE.Material> = {
  acero: crearMaterialMetal({ ...METALES.acero, color: METALES.acero.color.clone(), pulido: 0.35, rayado: 0.7 }).material,
  laton: crearMaterialMetal({ ...METALES.laton, color: METALES.laton.color.clone() }, true).material,
  cuero: new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.75 }),
  madera: new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.7 }),
};
const arma = new THREE.Group();
escena.add(arma);

const estado = { arma: 'espada_larga', hoja: 'XVIIIa', guarda: 'recta', pomo: 'pera', laton: false, variante: 'martillo', masa: '', datos: '', equilibrio: '', giro: true };
function rehacer(): void {
  arma.clear();
  const receta: RecetaArma = { hoja: estado.hoja as RecetaArma['hoja'], guarda: estado.guarda as RecetaArma['guarda'], pomo: estado.pomo as RecetaArma['pomo'], adornosLaton: estado.laton, variante: estado.variante === 'hacha' ? 'hacha' : undefined };
  const g = generarArma(estado.arma, receta);
  for (const [m, geo] of fundirPorMaterial(g.partes)) {
    const malla = new THREE.Mesh(asegurarAtributosHorneado(geo), mats[m]);
    malla.castShadow = true;
    malla.userData.material = m;
    arma.add(malla);
  }
  // En pie sobre el suelo, con la mano a la altura de la cintura.
  const a = ARMAS[estado.arma]!;
  arma.position.set(0, a.largoMango + 0.05, 0);
  estado.masa = `${g.masa.toFixed(2)} kg`;
  estado.datos = `${a.peso} kg`;
  estado.equilibrio = `${Math.round(g.equilibrio * 100)} cm de la mano`;
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

function cargarReceta(): void {
  const r = recetaDe(estado.arma);
  estado.hoja = r.hoja ?? 'XII';
  estado.guarda = r.guarda ?? 'recta';
  estado.pomo = r.pomo ?? 'rueda';
  estado.laton = false;
  estado.variante = 'martillo';
}

const gui = new GUI({ title: 'Taller de armas' });
gui.add(estado, 'arma', Object.fromEntries(ARMAS_DEMO.map((id) => [ARMAS[id]!.nombre, id]))).name('Arma').onChange(() => { cargarReceta(); rehacer(); });
const fH = gui.addFolder('Hechura (espadas y daga)');
fH.add(estado, 'hoja', Object.fromEntries(Object.entries(HOJAS).map(([k, h]) => [h.nombre, k]))).name('Hoja (Oakeshott)').onChange(rehacer);
fH.add(estado, 'guarda', Object.fromEntries(Object.entries(GUARDAS).map(([k, n]) => [n, k]))).name('Guarda').onChange(rehacer);
fH.add(estado, 'pomo', Object.fromEntries(Object.entries(POMOS).map(([k, n]) => [n, k]))).name('Pomo').onChange(rehacer);
fH.add(estado, 'laton').name('Adornos de latón').onChange(rehacer);
gui.add(estado, 'variante', { 'Martillo y pico': 'martillo', 'Hoja de hacha': 'hacha' }).name('Cabeza (hacha de armas)').onChange(rehacer);
const fD = gui.addFolder('Datos');
fD.add(estado, 'masa').name('Masa calculada').disable();
fD.add(estado, 'datos').name('Peso en armas.json').disable();
fD.add(estado, 'equilibrio').name('Equilibrio').disable();
gui.add(estado, 'giro').name('Plataforma giratoria');
gui.add({
  exportar: async () => {
    const glb = await exportarGLB(arma, { arma: estado.arma, hoja: estado.hoja, guarda: estado.guarda, pomo: estado.pomo });
    const r = await guardarArchivo(`game/public/assets/armas/${estado.arma}.glb`, glb as Uint8Array<ArrayBuffer>);
    estado.masa = `${estado.masa} · exportada (${(r.bytes / 1024).toFixed(0)} KB)`;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  },
}, 'exportar').name('Exportar .glb');
cargarReceta();
rehacer();

window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
});
const reloj = new THREE.Timer();
renderer.setAnimationLoop((t) => {
  reloj.update(t);
  const dt = reloj.getDelta();
  if (estado.giro) arma.rotation.y += dt * 0.4;
  controles.update();
  pipeline.render(dt);
});
(window as unknown as { __liza: Record<string, unknown> }).__liza.listo = true;
