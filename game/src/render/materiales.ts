import * as THREE from 'three/webgpu';
import {
  attribute, positionLocal, positionView, normalView, uniform, vec2, vec3, float, mix, clamp, smoothstep, abs, sign,
  cross, dot, normalize, select, length, mx_noise_float, mx_worley_noise_float, mx_fractal_noise_float, max, pow, oneMinus, color, uv, step,
} from 'three/tsl';

// Los tipos de TSL son muy estrictos con las conversiones entre float y vec3; aquí basta un nodo cualquiera.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NodoF = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nodo3 = any;

/**
 * Material maestro de armadura en TSL (F2). Todo es procedural en la GPU: no hay texturas que
 * descargar. Los parámetros son uniformes, así que los controles del Taller cambian el material
 * en vivo sin recompilar el shader.
 *
 * Usa dos atributos horneados por el Taller en cada vértice (si faltan, valen 1 y 0):
 * - `oclusion` (0 = hueco, 1 = expuesto): ahí se acumulan suciedad y óxido.
 * - `curvatura` (>0 en aristas convexas): ahí el uso pule el metal.
 */

/** Perturba la normal con una altura procedural (gradiente de superficie de Mikkelsen). */
export function normalDesdeAltura(altura: NodoF, escala: NodoF | number): Nodo3 {
  const dpdx = positionView.dFdx();
  const dpdy = positionView.dFdy();
  const n = normalView;
  const r1 = cross(dpdy, n);
  const r2 = cross(n, dpdx);
  const det = dot(dpdx, r1);
  const e = typeof escala === 'number' ? float(escala) : escala;
  const dhdx = altura.dFdx().mul(e);
  const dhdy = altura.dFdy().mul(e);
  const grad = sign(det).mul(r1.mul(dhdx).add(r2.mul(dhdy)));
  const v = abs(det).mul(n).sub(grad);
  // En triángulos degenerados (vértices de conos, aristas muy finas) el resultado es casi cero:
  // se usa la normal sin relieve para no producir NaN (el bloom los convertiría en destellos).
  return select(length(v).greaterThan(1e-12), normalize(v), n);
}

export interface ParamsMetal {
  color: THREE.Color;
  pulido: number; // 0 forjado y mate · 1 pulido espejo
  martillado: number; // marcas de martillo
  rayado: number; // microrrayones y pulido direccional
  desgaste: number; // aristas pulidas por el uso
  suciedad: number;
  oxido: number;
  aceite: number; // capa de aceite (clearcoat)
  humedad: number;
  semilla: number;
}

export const METALES = {
  acero: { color: new THREE.Color(0.5, 0.5, 0.52), pulido: 0.45, martillado: 0.4, rayado: 0.55, desgaste: 0.45, suciedad: 0.35, oxido: 0.12, aceite: 0.3, humedad: 0, semilla: 1 },
  aceroNegro: { color: new THREE.Color(0.07, 0.07, 0.075), pulido: 0.35, martillado: 0.6, rayado: 0.3, desgaste: 0.7, suciedad: 0.3, oxido: 0.05, aceite: 0.4, humedad: 0, semilla: 2 },
  laton: { color: new THREE.Color(0.8, 0.46, 0.13), pulido: 0.6, martillado: 0.2, rayado: 0.3, desgaste: 0.5, suciedad: 0.35, oxido: 0.15, aceite: 0.1, humedad: 0, semilla: 3 },
} satisfies Record<string, ParamsMetal>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UniformesMetal = Record<keyof ParamsMetal, any>;

/** Agujeros redondos en una rejilla de la UV (respiraderos de una visera): se recortan en el shader. */
export interface Agujeros { u0: number; u1: number; v0: number; v1: number; nu: number; nv: number; r: number }

export function crearMaterialMetal(p: ParamsMetal, esLaton = false, agujeros?: Agujeros, compartidos?: UniformesMetal): { material: THREE.MeshPhysicalNodeMaterial; u: UniformesMetal } {
  const u = compartidos ?? {
    color: uniform(p.color.clone()),
    pulido: uniform(p.pulido), martillado: uniform(p.martillado), rayado: uniform(p.rayado), desgaste: uniform(p.desgaste),
    suciedad: uniform(p.suciedad), oxido: uniform(p.oxido), aceite: uniform(p.aceite), humedad: uniform(p.humedad), semilla: uniform(p.semilla),
  } as unknown as UniformesMetal;
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal.add(vec3(u.semilla.mul(17.31), u.semilla.mul(-9.7), u.semilla.mul(4.13)));
  const ocl = attribute<'float'>('oclusion', 'float');
  const curv = attribute<'float'>('curvatura', 'float');

  // Relieve: ondulación de forja (baja frecuencia) + marcas de martillo (celdas de Worley) + rayas.
  const forja = mx_fractal_noise_float(pos.mul(6), 3, 2.0, 0.5).mul(0.6);
  const martillo = pow(mx_worley_noise_float(pos.mul(55)), float(1.5)).mul(u.martillado);
  const rayas = mx_noise_float(pos.mul(vec3(900, 6, 6))).mul(u.rayado).mul(0.25);
  const altura = forja.mul(0.25).add(martillo).add(rayas);
  m.normalNode = normalDesdeAltura(altura as NodoF, 0.0007);

  // Máscaras de desgaste.
  const ruidoMancha = mx_fractal_noise_float(pos.mul(14), 4, 2.1, 0.55).mul(0.5).add(0.5);
  const hueco = oneMinus(ocl);
  const suciedadM = clamp(hueco.mul(1.4).add(ruidoMancha.sub(0.6)).mul(u.suciedad).mul(1.6), 0, 1);
  const oxidoM = clamp(smoothstep(float(0.55), float(0.85), hueco.mul(0.8).add(ruidoMancha.mul(0.6))).mul(u.oxido).mul(2.2), 0, 1);
  const aristaM = clamp(curv.mul(6).mul(u.desgaste), 0, 1);

  const colorBase = vec3(u.color);
  const colorOxido = esLaton ? vec3(0.12, 0.32, 0.22) : vec3(0.32, 0.11, 0.04);
  const colorSucio = vec3(0.09, 0.075, 0.06);
  let col = mix(colorBase, colorBase.mul(1.08), aristaM);
  col = mix(col, colorSucio, suciedadM.mul(0.7));
  col = mix(col, colorOxido, oxidoM);
  m.colorNode = col.mul(mix(float(1), float(0.75), u.humedad.mul(suciedadM)));

  m.metalnessNode = mix(float(1), float(0.05), max(oxidoM, suciedadM.mul(0.6)));
  const rugBase = mix(float(0.42), float(0.06), u.pulido);
  const microrrayas = mx_noise_float(pos.mul(vec3(1400, 9, 9))).abs().mul(u.rayado).mul(0.12);
  let rug = rugBase.add(microrrayas).sub(aristaM.mul(0.08));
  rug = mix(rug, float(0.75), suciedadM.mul(0.8));
  rug = mix(rug, float(0.92), oxidoM);
  rug = mix(rug, rug.mul(0.4), u.humedad);
  m.roughnessNode = clamp(rug, 0.03, 1);

  // Pulido direccional: reflejos estirados (anisotropía) en el acero rayado.
  m.anisotropyNode = vec2(u.rayado.mul(0.6).mul(oneMinus(oxidoM)), 0);
  // Capa de aceite: un barniz fino y brillante encima del metal.
  m.clearcoatNode = u.aceite.mul(oneMinus(oxidoM)).mul(0.8);
  m.clearcoatRoughnessNode = float(0.12);
  if (agujeros) {
    const a = agujeros;
    const t = uv();
    const dentro = step(float(a.u0), t.x).mul(step(t.x, float(a.u1))).mul(step(float(a.v0), t.y)).mul(step(t.y, float(a.v1)));
    const celda = vec2(t.x.sub(a.u0).div(a.u1 - a.u0).mul(a.nu), t.y.sub(a.v0).div(a.v1 - a.v0).mul(a.nv)).fract().sub(0.5);
    const agujero = dentro.mul(step(celda.length(), float(a.r)));
    m.maskNode = agujero.lessThan(0.5);
    m.side = THREE.DoubleSide;
  }
  return { material: m, u };
}

export interface ParamsCuero { color: THREE.Color; desgaste: number; semilla: number }
export function crearMaterialCuero(p: ParamsCuero): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal.add(vec3(p.semilla * 3.1, 0, 0));
  const grano = mx_worley_noise_float(pos.mul(220)).mul(0.7).add(mx_noise_float(pos.mul(40)).mul(0.3));
  m.normalNode = normalDesdeAltura(grano as NodoF, 0.0005);
  const curv = attribute<'float'>('curvatura', 'float');
  const arista = clamp(curv.mul(5).mul(p.desgaste), 0, 1);
  const variacion = mx_fractal_noise_float(pos.mul(8), 3, 2, 0.5).mul(0.15);
  // Color en un uniforme: cambiar el tinte no recompila el shader (Armería).
  const uColor: NodoF = uniform(p.color.clone());
  m.userData.color = uColor;
  m.colorNode = mix(vec3(uColor), vec3(uColor).mul(1.6), arista).mul(float(1).add(variacion));
  m.roughnessNode = clamp(float(0.62).sub(arista.mul(0.2)).add(grano.mul(0.1)), 0.2, 1);
  m.metalness = 0;
  m.sheen = 0.12;
  m.sheenRoughness = 0.7;
  m.sheenColor = p.color.clone().multiplyScalar(1.2);
  return m;
}

export interface ParamsTela { color: THREE.Color; acolchado: number; escalaTrama: number }
/** Tela con trama y, opcionalmente, pespuntes de acolchado (gambesón). */
export function crearMaterialTela(p: ParamsTela): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal;
  const e = p.escalaTrama;
  // Trama: dos familias de hilos cruzados.
  const hilos = pos.x.add(pos.y).mul(e).sin().abs().mul(pos.x.sub(pos.y).mul(e).sin().abs());
  // Acolchado: costuras verticales cada ~6 cm que hunden la tela.
  const costura = smoothstep(float(0.0), float(0.12), pos.x.mul(16.5).add(pos.z.mul(16.5)).sin().abs());
  const uAcolchado = uniform(p.acolchado);
  const altura = hilos.mul(0.15).add(costura.mul(uAcolchado));
  m.normalNode = normalDesdeAltura(altura as NodoF, 0.004);
  const ocl = attribute<'float'>('oclusion', 'float');
  const variacion = mx_fractal_noise_float(pos.mul(5), 3, 2, 0.5).mul(0.12);
  // Color y acolchado en uniformes: cambiar el tinte no recompila el shader (Armería).
  const uColor: NodoF = uniform(p.color.clone());
  m.userData.color = uColor;
  m.userData.acolchado = uAcolchado;
  m.colorNode = vec3(uColor).mul(float(0.85).add(costura.mul(uAcolchado.mul(0.25))).add(variacion)).mul(mix(float(0.6), float(1), ocl));
  m.roughness = 0.85;
  m.metalness = 0;
  m.sheen = 0.45;
  m.sheenRoughness = 0.6;
  m.sheenColor = p.color.clone();
  return m;
}

/**
 * Malla (cota de anillos) como superficie: anillos entrelazados en relieve y transparencia
 * recortada entre anillos. Barata: miles de anillos sin un solo triángulo extra.
 */
export function crearMaterialMalla(params: { color: THREE.Color; tamAnillo: number; suciedad: number }): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal;
  const f = 1 / params.tamAnillo;
  // Retícula escalonada: cada fila desplazada media celda, como la malla real "4 en 1".
  const fila = pos.y.mul(f).floor();
  const x = pos.x.add(pos.z).mul(f).add(fila.mul(0.5)).fract().sub(0.5);
  const y = pos.y.mul(f).fract().sub(0.5);
  const r = vec2(x, y.mul(1.3)).length();
  // Filtrado según la distancia: cuando un anillo ocupa menos de ~2 píxeles, el relieve se funde
  // con su valor medio y no aparece moiré.
  const huella = pos.y.mul(f).fwidth().add(pos.x.add(pos.z).mul(f).fwidth());
  const nitidez = clamp(float(1).sub(huella.mul(1.6)), 0, 1);
  const anilloNitido = smoothstep(float(0.18), float(0.26), r).mul(oneMinus(smoothstep(float(0.36), float(0.46), r)));
  const anillo = mix(float(0.55), anilloNitido, nitidez);
  m.normalNode = normalDesdeAltura(anillo as NodoF, 0.004);
  const ocl = attribute<'float'>('oclusion', 'float');
  m.colorNode = mix(vec3(0.05, 0.045, 0.04), color(params.color), anillo).mul(mix(float(0.5), float(1), ocl));
  m.metalnessNode = mix(float(0.2), float(1), anillo);
  m.roughnessNode = mix(float(0.9), float(0.38 + params.suciedad * 0.3), anillo);
  return m;
}

/** Añade los atributos horneados por defecto a una geometría que no los tiene. */
export function asegurarAtributosHorneado(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  if (!geo.getAttribute('oclusion')) geo.setAttribute('oclusion', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  if (!geo.getAttribute('curvatura')) geo.setAttribute('curvatura', new THREE.BufferAttribute(new Float32Array(n), 1));
  return geo;
}

/** Piedra arenisca en sillares: variación de color, poros y bordes gastados. */
export function crearMaterialPiedra(base = new THREE.Color(0.33, 0.27, 0.19)): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal;
  // Tres capas de ruido (antes cinco): la piedra cubre media pantalla y cada capa cuesta.
  const grande = mx_fractal_noise_float(pos.mul(1.3), 3, 2, 0.5);
  const poros = mx_worley_noise_float(pos.mul(38));
  const altura = grande.mul(0.5).add(poros.mul(0.25));
  m.normalNode = normalDesdeAltura(altura, 0.03);
  const ocl = attribute<'float'>('oclusion', 'float');
  const manchas = grande.mul(0.5).add(0.5);
  const c0: NodoF = mix(color(base), color(base.clone().multiply(new THREE.Color(1.18, 1.1, 0.95))), manchas);
  const c: NodoF = mix(c0.mul(0.55), c0, ocl);
  m.colorNode = c.mul(float(0.9).add(poros.mul(0.2)));
  m.roughnessNode = clamp(float(0.82).add(poros.mul(0.1)), 0, 1);
  m.metalness = 0;
  return m;
}

/** Arena de la liza: grano fino, huellas suaves y zonas removidas. */
export function crearMaterialArena(base = new THREE.Color(0.48, 0.38, 0.26)): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos = positionLocal;
  const grano = mx_noise_float(pos.mul(260)).mul(0.3).add(mx_noise_float(pos.mul(70)).mul(0.25));
  const ondas = mx_fractal_noise_float(pos.mul(0.8), 3, 2, 0.5);
  m.normalNode = normalDesdeAltura(grano.add(ondas.mul(1.5)), 0.006);
  const removida = smoothstep(float(0.1), float(0.45), mx_noise_float(pos.mul(0.35)).mul(0.5).add(0.5));
  m.colorNode = mix(color(base), color(base.clone().multiply(new THREE.Color(0.78, 0.72, 0.66))), removida).mul(float(0.92).add(grano.mul(0.2)));
  m.roughness = 0.95;
  m.metalness = 0;
  return m;
}
