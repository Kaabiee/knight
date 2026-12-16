import * as THREE from 'three/webgpu';
import GUI from 'lil-gui';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ajustarAlTamano, crearRenderer } from './renderer.ts';
import { PanelDepuracion } from './panel-depuracion.ts';
import { PipelineRender, PRESETS, calidadInicial } from './pipeline.ts';
import { ModoFoto, descargar } from '../camera/modo-foto.ts';
import { Arena } from '../world/arena.ts';
import { AMBIENTES, ControlAmbiente, type NombreAmbiente } from '../world/ambientes.ts';
import { MaterialesArmadura } from '../characters/materiales-armadura.ts';
import { cargarArmadura } from '../characters/cargar-armadura.ts';
import { PREDISENADOS } from '../characters/equipo.ts';
import { Caballero } from '../characters/caballero.ts';
import { Animador } from '../animation/animador.ts';
import { localAMundo } from '../core/matematica.ts';
import { CASAS } from '../heraldica/heraldica.ts';

/** Vistas fijas para las capturas de entrega y las pruebas. */
export const VISTAS: Record<string, { pos: [number, number, number]; mira: [number, number, number]; fov: number }> = {
  ruedo: { pos: [-9, 1.7, -6.5], mira: [6, 4.5, 6], fov: 55 },
  palco: { pos: [0, 2.2, 4], mira: [0, 6, 18], fov: 50 },
  general: { pos: [30, 34, -52], mira: [0, 2, 3], fov: 45 },
  porton: { pos: [16, 1.8, 2], mira: [28, 2.2, 0], fov: 55 },
  derrumbe: { pos: [-6, 2.4, 2], mira: [-24, 7, -16], fov: 55 },
  caballeros: { pos: [3.5, 1.6, -5.5], mira: [0, 1.2, 0], fov: 45 },
};

/**
 * La Gran Liza completa (F4, `?escena=arena`): los 5 ambientes, el público, los fuegos y 6 caballeros
 * en la arena (la condición de "listo" de F4). `?ambiente=noche`, `?vista=palco`, `?girar`.
 */
export async function iniciarEscenaArena(canvas: HTMLCanvasElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  const { renderer, backend, gpuTiempos } = await crearRenderer(canvas);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 420);
  ajustarAlTamano(renderer, camara);
  const calidad = calidadInicial(backend);
  const pipeline = new PipelineRender(renderer, escena, camara, calidad);

  const arena = new Arena({ publico: !params.has('sinpublico') });
  escena.add(arena.grupo);
  const mats = new MaterialesArmadura();
  const ambiente = new ControlAmbiente({ renderer, escena, arena, pipeline, humedadArmaduras: [mats.acero.u.humedad], sombras: PRESETS[calidad].sombras * 2 });

  // Seis caballeros en guardia, por parejas, con los colores de las casas.
  const bacinete = await cargarArmadura('/assets/armaduras/bacinete.glb', mats).catch(() => null);
  const casas = Object.values(CASAS);
  const caballeros: { c: Caballero; a: Animador; pos: THREE.Vector3; yaw: number }[] = [];
  const prediseñados = Object.values(PREDISENADOS);
  for (let i = 0; i < 6; i++) {
    const par = Math.floor(i / 2), lado = i % 2;
    const pos = new THREE.Vector3(-5 + par * 5, 0, lado ? -1.3 : 1.3);
    const yaw = lado ? Math.PI : 0;
    const c = new Caballero({ definicion: prediseñados[i % prediseñados.length]!, bacinete });
    escena.add(c.grupo);
    caballeros.push({ c, a: new Animador(c), pos, yaw });
  }

  const controles = new OrbitControls(camara, canvas);
  controles.enableDamping = true;
  controles.maxDistance = 120;
  const ponerVista = (n: string) => {
    const v = VISTAS[n] ?? VISTAS.ruedo!;
    camara.position.set(...v.pos);
    controles.target.set(...v.mira);
    camara.fov = v.fov;
    camara.updateProjectionMatrix();
  };
  ponerVista(params.get('vista') ?? 'ruedo');

  const panel = new PanelDepuracion(renderer, backend, gpuTiempos);
  if (!params.has('stats')) panel.alternar();
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') panel.alternar(); });
  panel.ponerExtra('Calidad', pipeline.calidad);
  panel.ponerExtra('Público', String(arena.publico?.cuantos ?? 0));

  const estado = { ambiente: (params.get('ambiente') as NombreAmbiente) ?? 'atardecer', vista: params.get('vista') ?? 'ruedo', rastrillos: 0, ovacion: () => arena.publico?.reaccionar(1) };
  if (!AMBIENTES[estado.ambiente]) estado.ambiente = 'atardecer';
  await Promise.all([ambiente.aplicar(estado.ambiente), arena.listo()]);
  panel.ponerExtra('Ambiente', AMBIENTES[estado.ambiente].nombre);

  const gui = new GUI({ title: 'Gran Liza · F4' });
  gui.add(estado, 'ambiente', Object.fromEntries(Object.entries(AMBIENTES).map(([k, a]) => [a.nombre, k]))).name('Ambiente').onChange(async (n: NombreAmbiente) => {
    await ambiente.aplicar(n);
    panel.ponerExtra('Ambiente', AMBIENTES[n].nombre);
  });
  gui.add(estado, 'vista', Object.keys(VISTAS)).name('Vista').onChange(ponerVista);
  gui.add(estado, 'rastrillos', 0, 1, 0.01).name('Rastrillos').onChange((v: number) => arena.abrirRastrillos(v));
  gui.add(estado, 'ovacion').name('¡Ovación!');

  const guardar = async (nombre: string, datos: Blob) => {
    if (import.meta.env.DEV) await fetch(`/__guardar?ruta=${encodeURIComponent(`art/entregas/${nombre}`)}`, { method: 'POST', body: datos });
    else await descargar(nombre, datos);
  };
  const foto = new ModoFoto(renderer, camara, pipeline, guardar, 'Modo foto · arena');
  foto.gui.close();
  if (params.has('sinpanel')) { gui.hide(); foto.gui.hide(); }

  const liza = (window as unknown as { __liza: Record<string, unknown> }).__liza;
  Object.assign(liza, {
    escena: 'arena', arena, ambiente, camara, controles, pipeline, foto, ponerVista,
    ponerAmbiente: async (n: NombreAmbiente) => { await ambiente.aplicar(n); estado.ambiente = n; },
  });

  const girar = params.has('girar');
  let t = 0;
  renderer.setAnimationLoop(() => {
    panel.inicio();
    const dt = 1 / 60;
    t += dt;
    if (girar) {
      const a = t * 0.05;
      camara.position.set(Math.cos(a) * 20, 6 + Math.sin(t * 0.1) * 3, Math.sin(a) * 13);
      controles.target.set(0, 3, 0);
    }
    for (const [i, k] of caballeros.entries()) {
      const rival = caballeros[i % 2 ? i - 1 : i + 1]!;
      const balanceo = Math.sin(t * 0.8 + i) * 0.05;
      const cruz = localAMundo(k.pos, k.yaw, { x: 0.14, y: 1.05 + balanceo, z: 0.36 });
      const punta = localAMundo(k.pos, k.yaw, { x: 0.02, y: 1.78 + balanceo, z: 1.25 });
      k.a.actualizar({
        pos: k.pos, yaw: k.yaw, velLocal: { x: 0, z: 0 }, estado: 'libre', t: 0,
        cruz: new THREE.Vector3(cruz.x, cruz.y, cruz.z), punta: new THREE.Vector3(punta.x, punta.y, punta.z), patada: 0,
        mirar: rival.pos.clone().setY(1.66), caida: 0, primeraPersona: false,
      }, dt);
    }
    ambiente.actualizar(dt);
    controles.update();
    pipeline.render(dt);
    panel.fin();
  });
  liza.listo = true;
}
