import * as THREE from 'three/webgpu';
import {
  attribute, positionLocal, positionWorld, uniform, vec3, float, mix, clamp, smoothstep, color, mx_noise_float, mx_fractal_noise_float,
  mx_worley_noise_float, step, atan, time, sin, oneMinus, max, uv,
} from 'three/tsl';
import { normalDesdeAltura } from '../render/materiales.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nodo = any;

/**
 * Materiales de la Gran Liza (F4). Procedurales en la GPU como los de F2: no se descarga ninguna
 * textura. Todos leen la `oclusion` por vértice que calcula el generador de la arena (la versión
 * barata del horneado: los rincones de las gradas y el interior de los arcos quedan oscuros) y
 * reaccionan a la `humedad` global del ambiente de lluvia.
 */
export const humedadGlobal = uniform(0);

function aplicarHumedad(m: THREE.MeshPhysicalNodeMaterial, col: Nodo, rug: Nodo, porosidad = 1): void {
  // Lo mojado se oscurece (el agua llena los poros) y brilla más.
  const h = humedadGlobal.mul(porosidad);
  m.colorNode = col.mul(mix(float(1), float(0.55), h));
  m.roughnessNode = clamp(mix(rug, rug.mul(0.35), h), 0.04, 1);
}

/** Travertino y caliza de las gradas romanas: poroso, con manchas de líquenes y suciedad abajo. */
export function crearMaterialTravertino(base = new THREE.Color(0.47, 0.41, 0.32)): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const p = positionWorld;
  const grande = mx_fractal_noise_float(p.mul(0.35), 3, 2, 0.5);
  const vetas = mx_noise_float(p.mul(vec3(0.6, 9, 0.6))).mul(0.5).add(0.5);
  const poros = mx_worley_noise_float(p.mul(22));
  m.normalNode = normalDesdeAltura(grande.mul(0.4).add(poros.mul(0.35)).add(vetas.mul(0.15)), 0.02);
  const ocl = attribute<'float'>('oclusion', 'float');
  const liquen = smoothstep(float(0.35), float(0.7), mx_noise_float(p.mul(0.9)).mul(0.5).add(0.5)).mul(smoothstep(float(0.0), float(0.4), grande));
  const suciedadBaja = smoothstep(float(1.5), float(0.0), p.y);
  let c: Nodo = mix(color(base), color(base.clone().multiply(new THREE.Color(1.15, 1.1, 1.02))), vetas.mul(0.6).add(grande.mul(0.3)));
  c = mix(c, vec3(0.2, 0.2, 0.13), liquen.mul(0.35));
  c = mix(c, vec3(0.16, 0.12, 0.08), suciedadBaja.mul(0.5));
  c = c.mul(mix(float(0.42), float(1), ocl)).mul(float(0.9).add(poros.mul(0.15)));
  aplicarHumedad(m, c, float(0.86).add(poros.mul(0.08)), 0.9);
  m.metalness = 0;
  return m;
}

/** Ladrillo romano: hiladas de ladrillos finos con mortero hundido. */
export function crearMaterialLadrillo(): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const p = positionWorld;
  const alto = 0.075, largo = 0.36;
  const fila = p.y.div(alto).floor();
  const horiz = p.x.add(p.z).div(largo).add(fila.mul(0.5));
  const fv = p.y.div(alto).fract();
  const fh = horiz.fract();
  const junta = smoothstep(float(0.0), float(0.1), fv).mul(smoothstep(float(1.0), float(0.9), fv)).mul(smoothstep(float(0.0), float(0.04), fh)).mul(smoothstep(float(1.0), float(0.96), fh));
  const idLadrillo = mx_noise_float(vec3(horiz.floor(), fila, 0).mul(0.73));
  const grano = mx_noise_float(p.mul(60));
  m.normalNode = normalDesdeAltura(junta.mul(0.8).add(grano.mul(0.08)), 0.012);
  const ocl = attribute<'float'>('oclusion', 'float');
  const cLadrillo = mix(vec3(0.36, 0.15, 0.08), vec3(0.46, 0.24, 0.13), idLadrillo.mul(0.5).add(0.5));
  const c = mix(vec3(0.38, 0.34, 0.28), cLadrillo, junta).mul(mix(float(0.45), float(1), ocl)).mul(float(0.92).add(grano.mul(0.1)));
  aplicarHumedad(m, c, float(0.9), 1);
  m.metalness = 0;
  return m;
}

/** Madera envejecida de las galerías: veta a lo largo de la pieza, grietas y gris de intemperie. */
export function crearMaterialMadera(base = new THREE.Color(0.24, 0.16, 0.1), intemperie = 0.5): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  // La veta sigue el eje Y local de cada pieza (los postes y tablas se generan a lo largo de Y o X).
  const p = positionLocal;
  const veta = mx_noise_float(p.mul(vec3(14, 0.9, 14))).mul(0.5).add(0.5);
  const anillos = sin(veta.mul(40)).mul(0.5).add(0.5);
  const grietas = smoothstep(float(0.04), float(0.0), mx_noise_float(p.mul(vec3(30, 1.5, 30))).abs());
  m.normalNode = normalDesdeAltura(anillos.mul(0.25).sub(grietas.mul(0.8)), 0.006);
  const ocl = attribute<'float'>('oclusion', 'float');
  const gris = color(new THREE.Color(0.3, 0.28, 0.25));
  let c: Nodo = mix(color(base), color(base.clone().multiplyScalar(1.45)), anillos.mul(0.5));
  c = mix(c, gris, float(intemperie).mul(mx_fractal_noise_float(positionWorld.mul(0.5), 2, 2, 0.5).mul(0.5).add(0.6)));
  c = c.mul(oneMinus(grietas.mul(0.6))).mul(mix(float(0.4), float(1), ocl));
  aplicarHumedad(m, c, float(0.78), 1);
  m.metalness = 0;
  return m;
}

/**
 * Lona de los toldos: tela gruesa a franjas con los colores de las casas, translúcida al sol
 * (un poco de emisión en la cara de abajo cuando hay sol detrás) y ondeando con el viento.
 */
export function crearMaterialLona(colores: [THREE.Color, THREE.Color], viento: Nodo): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  const p = positionLocal;
  // Franjas por ángulo alrededor de la arena.
  const ang: Nodo = atan(p.z.div(18), p.x.div(28));
  const franja = step(float(0.5), ang.mul(48 / Math.PI).fract());
  const ondas = sin(ang.mul(220).add(time.mul(1.6).mul(viento))).mul(0.5).add(0.5);
  m.normalNode = normalDesdeAltura(ondas.mul(0.6), 0.03);
  const ocl = attribute<'float'>('oclusion', 'float');
  const c = mix(color(colores[0]), color(colores[1]), franja).mul(float(0.88).add(mx_noise_float(positionWorld.mul(0.7)).mul(0.12))).mul(mix(float(0.6), float(1), ocl));
  aplicarHumedad(m, c, float(0.85), 0.7);
  // Ondeo: desplazamiento vertical suave que crece hacia el borde libre (atributo `libre`, 0–1).
  const libre = attribute<'float'>('libre', 'float');
  const ondeo: Nodo = sin(ang.mul(90).add(time.mul(2.2).mul(viento))).mul(0.12).mul(libre).mul(viento);
  m.positionNode = positionLocal.add(vec3(0, ondeo, 0));
  m.sheen = 0.3;
  m.sheenRoughness = 0.8;
  m.metalness = 0;
  return m;
}

/** Hierro forjado (braseros, rastrillos, herrajes): oscuro, con óxido en lo expuesto. */
export function crearMaterialHierro(): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const p = positionWorld;
  const oxido = smoothstep(float(0.35), float(0.8), mx_fractal_noise_float(p.mul(3), 3, 2, 0.5).mul(0.5).add(0.5));
  m.normalNode = normalDesdeAltura(mx_worley_noise_float(p.mul(30)).mul(0.5).add(oxido.mul(0.3)), 0.004);
  const c = mix(vec3(0.06, 0.055, 0.05), vec3(0.24, 0.1, 0.04), oxido);
  m.colorNode = c;
  m.metalnessNode = mix(float(0.85), float(0.1), oxido);
  m.roughnessNode = clamp(mix(float(0.5), float(0.9), oxido).mul(mix(float(1), float(0.5), humedadGlobal)), 0.05, 1);
  return m;
}

/** Arena del ruedo con paja, marcas de rastrillo y charcos cuando llueve. */
export function crearMaterialRuedo(base = new THREE.Color(0.47, 0.37, 0.25)): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const p = positionWorld;
  const grano = mx_noise_float(p.mul(240)).mul(0.3).add(mx_noise_float(p.mul(65)).mul(0.25));
  const ondas = mx_fractal_noise_float(p.mul(0.7), 3, 2, 0.5);
  // Marcas del rastrillo: surcos paralelos que se pierden con el uso.
  const rastrillo = sin(p.x.mul(0.8).add(p.z.mul(18))).mul(0.5).add(0.5).mul(smoothstep(float(0.2), float(0.6), mx_noise_float(p.mul(0.25)).mul(0.5).add(0.5)));
  // Paja: briznas finas y alargadas en manchas.
  const paja = smoothstep(float(0.82), float(0.95), mx_noise_float(p.mul(vec3(90, 1, 9))).mul(0.5).add(0.5)).mul(smoothstep(float(0.35), float(0.7), mx_noise_float(p.mul(0.5)).mul(0.5).add(0.5)));
  const charco = smoothstep(float(0.66), float(0.74), ondas.mul(0.5).add(0.5)).mul(humedadGlobal);
  m.normalNode = normalDesdeAltura(grano.add(ondas.mul(1.4)).add(rastrillo.mul(0.4)).mul(oneMinus(charco)), 0.006);
  const removida = smoothstep(float(0.1), float(0.45), mx_noise_float(p.mul(0.3)).mul(0.5).add(0.5));
  let c: Nodo = mix(color(base), color(base.clone().multiply(new THREE.Color(0.78, 0.72, 0.66))), removida).mul(float(0.92).add(grano.mul(0.2)));
  c = mix(c, vec3(0.62, 0.52, 0.28), paja.mul(0.7));
  const ocl = attribute<'float'>('oclusion', 'float');
  c = c.mul(mix(float(0.55), float(1), ocl));
  // Barro con lluvia: más oscuro; en los charcos, casi espejo.
  m.colorNode = mix(c.mul(mix(float(1), float(0.5), humedadGlobal)), vec3(0.05, 0.045, 0.04), charco.mul(0.8));
  m.roughnessNode = clamp(mix(float(0.95), float(0.5), humedadGlobal).mul(oneMinus(charco)).add(charco.mul(0.04)), 0.03, 1);
  m.metalness = 0;
  return m;
}

/** Fuego de braseros y antorchas: llama en un sprite, con ruido que sube y parpadea. */
export function crearMaterialFuego(semilla = 0): THREE.SpriteNodeMaterial {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const t = uv();
  const sube = mx_fractal_noise_float(vec3(t.x.mul(3), t.y.mul(2).sub(time.mul(2.4)), float(semilla).add(time.mul(0.3))), 3, 2, 0.5).mul(0.5).add(0.5);
  const forma = smoothstep(float(0.5), float(0.0), t.x.sub(0.5).abs().mul(mix(float(1.2), float(2.6), t.y))).mul(smoothstep(float(1.0), float(0.15), t.y));
  const llama = clamp(forma.mul(sube).mul(2.2).sub(0.35), 0, 1);
  const c = mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.75, 0.3), llama);
  m.colorNode = c.mul(llama).mul(6);
  m.opacityNode = max(llama, float(0));
  return m;
}
