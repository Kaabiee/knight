import * as THREE from 'three/webgpu';
import { texture, uv, vec3, vec2, mix, float, attribute, smoothstep, positionLocal, mx_fractal_noise_float, mx_noise_float } from 'three/tsl';
import { METALES, crearMaterialCuero, crearMaterialTela, normalDesdeAltura, type ParamsMetal } from '../render/materiales.ts';
import { MaterialesArmadura } from './materiales-armadura.ts';
import { humedadGlobal } from '../world/materiales-arena.ts';
import { ACABADOS, ADORNOS, TINTES, type DefinicionCaballero, type Rostro } from './equipo.ts';
import { TINTURAS, type Blason } from '../heraldica/heraldica.ts';
import { texturaBlason } from '../heraldica/textura-heraldica.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nodo = any;

/**
 * Materiales de un caballero a partir de su definición: el acero con su acabado y su desgaste,
 * los tintes de las telas, el cuero, la piel y el pelo del rostro, y la heráldica de la sobreveste
 * y del escudo. El acero se comparte entre caballeros con el mismo acabado; los colores de tela y
 * cuero van en uniformes, así que cambiar un tinte en la Armería no recompila nada.
 */

const cacheMetal = new Map<string, MaterialesArmadura>();
/** Juego de metal (acero + adorno) para un acabado y un desgaste. Comparte la humedad del ambiente. */
export function metalDeAcabado(acabados: DefinicionCaballero['acabados']): MaterialesArmadura {
  const d = Math.round(acabados.desgaste * 20) / 20;
  const clave = `${acabados.acero}:${acabados.adorno}:${d}`;
  let m = cacheMetal.get(clave);
  if (m) return m;
  const a = ACABADOS[acabados.acero];
  const acero: ParamsMetal = {
    color: new THREE.Color(...a.color), pulido: a.pulido * (1 - d * 0.45), martillado: a.martillado, rayado: a.rayado,
    desgaste: 0.15 + d * 0.7, suciedad: 0.08 + d * 0.55, oxido: d * d * 0.75, aceite: (1 - d) * 0.45, humedad: 0, semilla: 1,
  };
  const laton: ParamsMetal = { ...METALES.laton, color: new THREE.Color(...ADORNOS[acabados.adorno].color), suciedad: 0.1 + d * 0.4, oxido: d * 0.3, pulido: 0.75 - d * 0.3 };
  m = new MaterialesArmadura({ acero, laton }, humedadGlobal);
  cacheMetal.set(clave, m);
  return m;
}

const color = (c: [number, number, number], k = 1) => new THREE.Color(c[0] * k, c[1] * k, c[2] * k);
const CUEROS = { natural: [0.16, 0.08, 0.035], tenido: [0.2, 0.035, 0.02], negro: [0.025, 0.02, 0.018] } as const;
const PELO: Record<Rostro['colorPelo'], [number, number, number]> = {
  negro: [0.018, 0.014, 0.012], castano: [0.09, 0.045, 0.02], rubio: [0.42, 0.29, 0.13], pelirrojo: [0.3, 0.08, 0.02], canoso: [0.42, 0.4, 0.38],
};

function colorTintura(t: keyof typeof TINTURAS): THREE.Color {
  return new THREE.Color(TINTURAS[t].color).convertSRGBToLinear();
}

/** Piel con arrugas y cicatriz leídas de la UV de la cara (u = cicatriz, v = arrugas). */
function crearMaterialPiel(ro: Rostro): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const claro = new THREE.Color(0.62, 0.4, 0.3), oscuro = new THREE.Color(0.2, 0.11, 0.07);
  const base = claro.clone().lerp(oscuro, ro.piel);
  const t = uv();
  const pos: Nodo = positionLocal;
  const poros: Nodo = mx_noise_float(pos.mul(900)).mul(0.5).add(0.5);
  const arrugas: Nodo = t.y.mul(pos.y.mul(1400).sin().abs().oneMinus().pow(6));
  const cicatriz: Nodo = smoothstep(float(0.2), float(0.8), t.x);
  const manchas: Nodo = mx_fractal_noise_float(pos.mul(40), 3, 2, 0.5).mul(0.08);
  m.colorNode = mix(vec3(base.r, base.g, base.b).mul(float(1).add(manchas)), vec3(0.55, 0.25, 0.22), cicatriz.mul(0.6)).mul(float(1).sub(arrugas.mul(0.25)));
  m.normalNode = normalDesdeAltura(poros.mul(0.2).add(arrugas.mul(0.8)).sub(cicatriz.mul(0.6)), 0.0008);
  m.roughnessNode = float(0.5).add(poros.mul(0.15)).add(cicatriz.mul(0.15));
  m.sheen = 0.25;
  m.sheenColor = new THREE.Color(0.8, 0.5, 0.45);
  m.sheenRoughness = 0.6;
  return m;
}

function crearMaterialPelo(c: [number, number, number]): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const pos: Nodo = positionLocal;
  const mechones: Nodo = mx_noise_float(pos.mul(vec3(260, 30, 260))).mul(0.5).add(0.5);
  m.colorNode = vec3(...c).mul(float(0.6).add(mechones.mul(0.7)));
  m.normalNode = normalDesdeAltura(mechones, 0.002);
  m.roughness = 0.55;
  m.sheen = 0.6;
  m.sheenColor = color(c, 2.5);
  m.sheenRoughness = 0.35;
  return m;
}

/** Sobreveste o escudo con el blasón: la textura se carga aparte y el campo cubre lo que queda fuera. */
function crearMaterialHeraldico(b: Blason, forma: 'rectangulo' | 'escudo', desgaste: number, opciones: { acolchado?: number; mapeo: 'sobreveste' | 'plano' }): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const vacia = new THREE.Texture();
  const tex: Nodo = texture(vacia);
  texturaBlason(b, forma, desgaste, 512).then((t) => { tex.value = t; }).catch(() => {});
  const t: Nodo = uv();
  // En la sobreveste (tubo con u alrededor, frente en u = 0.25): delante y detrás llevan el blasón entero.
  const coord: Nodo = opciones.mapeo === 'sobreveste'
    ? vec2(float(1).sub(t.x.mul(2).add(0.5).fract()).mul(1.3).sub(0.15), t.y.mul(1.25).sub(0.05))
    : t;
  const dentro: Nodo = coord.x.greaterThanEqual(0).and(coord.x.lessThanEqual(1)).and(coord.y.greaterThanEqual(0)).and(coord.y.lessThanEqual(1));
  const muestra: Nodo = tex.sample(coord);
  const campo = colorTintura(b.campo);
  const alfa: Nodo = dentro.select(muestra.a, float(0));
  const pos: Nodo = positionLocal;
  const hilos: Nodo = pos.x.add(pos.y).mul(1300).sin().abs().mul(pos.x.sub(pos.y).mul(1300).sin().abs());
  const costura: Nodo = smoothstep(float(0), float(0.12), pos.x.mul(16.5).add(pos.z.mul(16.5)).sin().abs());
  const ac = opciones.acolchado ?? 0;
  const ocl: Nodo = attribute('oclusion', 'float');
  const variacion: Nodo = mx_fractal_noise_float(pos.mul(5), 3, 2, 0.5).mul(0.1);
  m.colorNode = mix(vec3(campo.r, campo.g, campo.b), muestra.rgb, alfa).mul(float(0.9).add(variacion).add(costura.mul(ac * 0.2))).mul(mix(float(0.6), float(1), ocl));
  m.normalNode = normalDesdeAltura(hilos.mul(0.15).add(costura.mul(ac)), opciones.mapeo === 'plano' ? 0.001 : 0.004);
  m.roughness = opciones.mapeo === 'plano' ? 0.6 : 0.85;
  m.sheen = opciones.mapeo === 'plano' ? 0 : 0.4;
  m.sheenRoughness = 0.6;
  m.side = THREE.DoubleSide;
  return m;
}

export type ClaveMaterial =
  | 'acero' | 'adorno' | 'malla' | 'cuero' | 'tela' | 'tela2' | 'gambeson' | 'calzas' | 'terciopelo' | 'piel' | 'pelo' | 'ojos' | 'forro'
  | 'heraldica' | 'campo' | 'escudo' | 'madera' | 'labios' | 'iris';

/** Registro de materiales de un caballero: cada clave se crea la primera vez que una pieza la pide. */
export class MaterialesCaballero {
  readonly lista: THREE.Material[] = [];
  private indices = new Map<ClaveMaterial, number>();
  readonly metal: MaterialesArmadura;
  /** Materiales de tela que se iluminan en los impactos (destello). */
  readonly destellables: THREE.MeshPhysicalNodeMaterial[] = [];

  constructor(private readonly d: DefinicionCaballero, private readonly colorEquipo?: THREE.Color) {
    this.metal = metalDeAcabado(d.acabados);
  }

  idx(clave: ClaveMaterial): number {
    let i = this.indices.get(clave);
    if (i !== undefined) return i;
    const m = this.crear(clave);
    i = this.lista.length;
    this.lista.push(m);
    this.indices.set(clave, i);
    return i;
  }

  private crear(clave: ClaveMaterial): THREE.Material {
    const d = this.d, a = d.acabados;
    const tela = this.colorEquipo ?? color(TINTES[a.tela].color);
    const sucio = 1 - a.desgaste * 0.25;
    const tela2 = color(TINTES[a.tela2].color);
    let m: THREE.Material;
    switch (clave) {
      case 'acero': {
        m = this.metal.acero.material;
        break;
      }
      case 'adorno': m = this.metal.laton.material; break;
      case 'malla': m = this.metal.obtener('malla'); break;
      case 'forro': m = new THREE.MeshStandardNodeMaterial({ color: 0x050403, roughness: 0.9 }); break;
      case 'labios': {
        const piel = new THREE.Color(0.62, 0.4, 0.3).lerp(new THREE.Color(0.2, 0.11, 0.07), d.rostro.piel);
        m = new THREE.MeshPhysicalNodeMaterial({ color: piel.multiply(new THREE.Color(0.85, 0.6, 0.58)), roughness: 0.4, sheen: 0.3 });
        break;
      }
      case 'ojos': m = new THREE.MeshPhysicalNodeMaterial({ color: 0x8a8276, roughness: 0.4, clearcoat: 0.25 }); break;
      case 'iris': m = new THREE.MeshPhysicalNodeMaterial({ color: 0x1c120a, roughness: 0.3, clearcoat: 0.3 }); break;
      case 'cuero': m = crearMaterialCuero({ color: color(CUEROS[a.cuero] as unknown as [number, number, number]), desgaste: 0.3 + a.desgaste * 0.6, semilla: 2 }); break;
      case 'madera': m = crearMaterialCuero({ color: new THREE.Color(0.12, 0.07, 0.035), desgaste: 0.5, semilla: 5 }); break;
      case 'tela': m = crearMaterialTela({ color: tela.clone().multiplyScalar(sucio), acolchado: 0, escalaTrama: 1400 }); break;
      case 'tela2': m = crearMaterialTela({ color: tela2.clone().multiplyScalar(sucio), acolchado: 0, escalaTrama: 1400 }); break;
      case 'terciopelo': {
        const t = crearMaterialTela({ color: tela.clone().multiplyScalar(0.8 * sucio), acolchado: 0, escalaTrama: 3000 });
        t.sheen = 1;
        t.sheenRoughness = 0.3;
        t.sheenColor = tela.clone().multiplyScalar(2);
        m = t;
        break;
      }
      case 'gambeson': {
        // Si nada lo cubre, el gambesón lleva el tinte principal; si no, lino o lana sin teñir.
        const cubierto = d.equipo.torsoMalla !== 'malla_ninguna' || d.equipo.torsoPlacas !== 'placas_ninguna' || d.equipo.sobreveste !== 'sobreveste_ninguna';
        const c = cubierto ? new THREE.Color(0.3, 0.23, 0.14) : tela.clone().multiplyScalar(0.85);
        m = crearMaterialTela({ color: c.multiplyScalar(sucio), acolchado: d.equipo.torsoAcolchado === 'camisa' ? 0 : 0.6, escalaTrama: 900 });
        break;
      }
      case 'calzas': m = crearMaterialTela({ color: d.equipo.sobreveste === 'sobreveste_ninguna' ? tela2.clone().multiplyScalar(0.45) : new THREE.Color(0.06, 0.05, 0.045), acolchado: 0, escalaTrama: 1400 }); break;
      case 'piel': m = crearMaterialPiel(d.rostro); break;
      case 'pelo': {
        const c = d.rostro.edad > 0.8 ? PELO.canoso : PELO[d.rostro.colorPelo];
        m = crearMaterialPelo(c);
        break;
      }
      case 'heraldica': m = crearMaterialHeraldico(d.heraldica, 'rectangulo', a.desgaste * 0.6, { mapeo: 'sobreveste', acolchado: d.equipo.sobreveste === 'jupon' ? 0.5 : 0 }); break;
      case 'campo': {
        const c = colorTintura(d.heraldica.campo);
        m = crearMaterialTela({ color: c.multiplyScalar(sucio), acolchado: d.equipo.sobreveste === 'jupon' ? 0.5 : 0, escalaTrama: 1300 });
        break;
      }
      case 'escudo': m = crearMaterialHeraldico(d.heraldica, 'escudo', 0.25 + a.desgaste * 0.6, { mapeo: 'plano' }); break;
    }
    // Las piezas abiertas (placas sueltas, capa) se ven por los dos lados.
    if (clave !== 'piel' && clave !== 'ojos' && clave !== 'labios' && clave !== 'iris') m.side = THREE.DoubleSide;
    if (clave === 'tela' || clave === 'gambeson' || clave === 'heraldica' || clave === 'campo') this.destellables.push(m as THREE.MeshPhysicalNodeMaterial);
    return m;
  }
}
