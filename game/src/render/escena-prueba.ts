import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ajustarAlTamano, cargarEntorno, crearRenderer } from './renderer.ts';
import { PanelDepuracion } from './panel-depuracion.ts';
import { PipelineRender, calidadInicial } from './pipeline.ts';
import { METALES, asegurarAtributosHorneado, crearMaterialCuero, crearMaterialMalla, crearMaterialMetal, crearMaterialTela } from './materiales.ts';

/**
 * Escena de prueba de F0: una esfera de acero pulido sobre un suelo, iluminada con un HDRI de Poly Haven.
 * Sirve para comprobar que WebGPU rinde en la Mac y como punto de partida de la prueba de realismo (F2).
 */
export async function iniciarEscenaPrueba(canvas: HTMLCanvasElement): Promise<void> {
  const { renderer, backend, gpuTiempos } = await crearRenderer(canvas);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 200);
  camara.position.set(2.6, 1.3, 3.2);
  if (new URLSearchParams(location.search).has('arriba')) camara.position.set(0.01, 6, 0.01);
  ajustarAlTamano(renderer, camara);

  await cargarEntorno(renderer, escena, '/assets/hdri/kloppenheim_06_puresky_2k.hdr');
  renderer.toneMappingExposure = 0.9;

  const acero = new THREE.MeshPhysicalMaterial({ color: 0xd8dadf, metalness: 1, roughness: 0.06, clearcoat: 0.3, clearcoatRoughness: 0.05 });
  const esfera = new THREE.Mesh(new THREE.SphereGeometry(0.6, 128, 64), acero);
  esfera.position.y = 0.6;
  esfera.castShadow = true;
  escena.add(esfera);

  // Dos esferas de referencia: acero cepillado y hierro ennegrecido.
  const cepillado: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(new THREE.SphereGeometry(0.28, 96, 48), new THREE.MeshPhysicalMaterial({ color: 0xc9c4ba, metalness: 1, roughness: 0.32 }));
  cepillado.position.set(-1.1, 0.28, 0.4);
  cepillado.castShadow = true;
  const negro: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(new THREE.SphereGeometry(0.28, 96, 48), new THREE.MeshPhysicalMaterial({ color: 0x3a3632, metalness: 0.9, roughness: 0.55 }));
  negro.position.set(1.05, 0.28, -0.5);
  negro.castShadow = true;
  escena.add(cepillado, negro);
  // Muestrario del material maestro de armadura (F2).
  const muestras: [string, THREE.Material][] = [
    ['acero', crearMaterialMetal(METALES.acero).material],
    ['acero negro', crearMaterialMetal(METALES.aceroNegro).material],
    ['latón', crearMaterialMetal(METALES.laton, true).material],
    ['cuero', crearMaterialCuero({ color: new THREE.Color(0.07, 0.03, 0.012), desgaste: 0.6, semilla: 1 })],
    ['gambesón', crearMaterialTela({ color: new THREE.Color(0.3, 0.23, 0.14), acolchado: 0.6, escalaTrama: 900 })],
    ['malla', crearMaterialMalla({ color: new THREE.Color(0.6, 0.6, 0.62), tamAnillo: 0.009, suciedad: 0.3 })],
  ];
  cepillado.material = muestras[0]![1];
  negro.material = muestras[1]![1];
  asegurarAtributosHorneado(cepillado.geometry);
  asegurarAtributosHorneado(negro.geometry);
  muestras.slice(2).forEach(([, mat], i) => {
    const g = asegurarAtributosHorneado(new THREE.SphereGeometry(0.22, 96, 48));
    const m = new THREE.Mesh(g, mat);
    m.position.set(-1.5 + i * 1.0, 0.22, 1.5);
    m.castShadow = m.receiveShadow = true;
    escena.add(m);
  });

  const suelo = new THREE.Mesh(new THREE.CircleGeometry(12, 96), new THREE.MeshStandardMaterial({ color: 0x8a7b66, roughness: 0.92, metalness: 0 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  escena.add(suelo);

  const sol = new THREE.DirectionalLight(0xfff1dd, 2.2);
  sol.position.set(4, 7, 3);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.camera.left = sol.shadow.camera.bottom = -4;
  sol.shadow.camera.right = sol.shadow.camera.top = 4;
  sol.shadow.bias = -0.0002;
  escena.add(sol);

  const controles = new OrbitControls(camara, canvas);
  controles.target.set(0, 0.55, 0);
  controles.enableDamping = true;
  controles.minDistance = 1.2;
  controles.maxDistance = 14;
  controles.maxPolarAngle = Math.PI * 0.495;

  const panel = new PanelDepuracion(renderer, backend, gpuTiempos);
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') panel.alternar(); });
  const liza = (window as unknown as { __liza: Record<string, unknown> }).__liza;
  liza.escena = 'prueba';
  // Giro automático suave para que la medición automática vea reflejos en movimiento.
  const autoGiro = new URLSearchParams(location.search).has('girar');
  controles.autoRotate = autoGiro;
  controles.autoRotateSpeed = 1.5;

  const pipeline = new PipelineRender(renderer, escena, camara, calidadInicial(backend));
  panel.ponerExtra('Calidad', pipeline.calidad);
  liza.pipeline = pipeline;
  renderer.setAnimationLoop(() => {
    panel.inicio();
    controles.update();
    pipeline.render();
    panel.fin();
  });
  liza.listo = true;
}
