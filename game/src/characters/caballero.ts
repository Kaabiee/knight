import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConstructorPiel, construirAlmofar, construirCapa, construirExtremos, crearEsqueleto, PROPORCIONES_BASE, type NombreHueso, type Proporciones } from './cuerpo.ts';
import type { MaterialesArmadura } from './materiales-armadura.ts';
import { crearMaterialTela, asegurarAtributosHorneado } from '../render/materiales.ts';
import type { PiezaCargada } from './cargar-armadura.ts';

/** A1: gambesón y almófar · A2: loriga, calzas de malla y sobrevesta · placas: además, bacinete. */
export type Atuendo = 'gambeson' | 'malla' | 'placas';

export function atuendoDeArmadura(clave: string): Atuendo {
  if (clave.includes('placas')) return 'placas';
  if (clave.includes('malla')) return 'malla';
  return 'gambeson';
}

/** Yelmo cónico con nasal (siglo XI–XII), generado en el momento: pesa casi nada. */
function crearYelmoNasal(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const perfil: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const r = 0.118 * Math.pow(1 - t, 0.75) * (1 + 0.06 * Math.sin(t * Math.PI));
    perfil.push(new THREE.Vector2(Math.max(0.001, r), t * 0.175));
  }
  const casco = new THREE.LatheGeometry(perfil, 40);
  casco.scale(0.95, 1, 1.1);
  const banda = new THREE.TorusGeometry(0.118, 0.006, 6, 40);
  banda.rotateX(Math.PI / 2);
  banda.scale(0.95, 1, 1.1);
  banda.translate(0, 0.008, 0);
  const nasal = new THREE.BoxGeometry(0.024, 0.085, 0.006);
  nasal.translate(0, -0.036, -0.131);
  const geo = asegurarAtributosHorneado(mergeGeometries([casco.toNonIndexed(), banda.toNonIndexed(), nasal.toNonIndexed()])!);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  m.position.y = 0.045;
  g.add(m);
  return g;
}

export interface OpcionesCaballero {
  proporciones?: Proporciones;
  atuendo: Atuendo;
  colorEquipo: THREE.Color;
  mats: MaterialesArmadura;
  bacinete?: PiezaCargada | null;
}

/**
 * Un caballero completo: esqueleto, cuerpo con pieles, capas de armadura y yelmo.
 * El `Animador` mueve los huesos; la simulación decide dónde está y qué hace.
 */
export class Caballero {
  readonly grupo = new THREE.Group();
  readonly huesos: Record<NombreHueso, THREE.Bone>;
  readonly reposo: Record<NombreHueso, THREE.Vector3>;
  readonly malla: THREE.SkinnedMesh;
  readonly cabeza: THREE.Object3D[] = [];
  readonly visera: THREE.Group | null = null;
  readonly proporciones: Proporciones;
  private readonly materialesEquipo: THREE.MeshPhysicalNodeMaterial[] = [];

  constructor(op: OpcionesCaballero) {
    const p = (this.proporciones = op.proporciones ?? PROPORCIONES_BASE);
    const { huesos, esqueleto, reposo } = crearEsqueleto(p);
    this.huesos = huesos;
    this.reposo = reposo;
    const gambeson = crearMaterialTela({ color: op.atuendo === 'gambeson' ? op.colorEquipo.clone().multiplyScalar(0.8) : new THREE.Color(0.3, 0.23, 0.14), acolchado: 0.6, escalaTrama: 900 });
    const sobrevesta = crearMaterialTela({ color: op.colorEquipo, acolchado: 0, escalaTrama: 1400 });
    const calzas = crearMaterialTela({ color: new THREE.Color(0.06, 0.05, 0.045), acolchado: 0, escalaTrama: 1400 });
    const piel = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.42, 0.26, 0.19), roughness: 0.55, sheen: 0.3 });
    const materiales: THREE.Material[] = [gambeson, op.mats.obtener('malla'), sobrevesta, piel, op.mats.obtener('cuero'), calzas];
    this.materialesEquipo.push(sobrevesta, gambeson);
    const M = { gambeson: 0, malla: 1, sobrevesta: 2, piel: 3, cuero: 4, calzas: 5 };

    const cp = new ConstructorPiel();
    construirExtremos(cp, reposo, p, { piel: M.piel, guantes: M.cuero, zapatos: M.cuero });
    construirCapa(cp, reposo, p, { grosor: 0.012, largoFaldon: 0.62, mangas: 'muneca', piernas: false }, { torso: M.gambeson, brazos: M.gambeson, piernas: M.gambeson });
    const conMalla = op.atuendo !== 'gambeson';
    construirCapa(cp, reposo, p, { grosor: conMalla ? 0.012 : 0.004, torso: false, mangas: 'ninguna', piernas: true }, { torso: M.calzas, brazos: M.calzas, piernas: conMalla ? M.malla : M.calzas });
    if (conMalla) {
      construirCapa(cp, reposo, p, { grosor: 0.026, largoFaldon: 0.56, mangas: 'muneca', piernas: false }, { torso: M.malla, brazos: M.malla, piernas: M.malla });
      construirCapa(cp, reposo, p, { grosor: 0.04, largoFaldon: 0.4, mangas: 'ninguna', piernas: false }, { torso: M.sobrevesta, brazos: M.sobrevesta, piernas: M.sobrevesta });
    }
    if (op.atuendo !== 'placas') construirAlmofar(cp, reposo, p, M.malla);
    const geo = cp.terminar();
    this.malla = new THREE.SkinnedMesh(geo, materiales);
    this.malla.castShadow = this.malla.receiveShadow = true;
    this.malla.frustumCulled = false;
    this.malla.add(huesos.raiz);
    this.malla.bind(esqueleto);
    this.grupo.add(this.malla);

    // Yelmo atado al hueso de la cabeza (origen del yelmo = altura de los ojos).
    const ojos = 0.065 * (p.altura / 1.78);
    if (op.atuendo === 'placas' && op.bacinete) {
      const y = op.bacinete.raiz.clone(true);
      y.position.set(0, ojos, -0.005);
      huesos.cabeza.add(y);
      this.cabeza.push(y);
      const v = y.getObjectByName('visera');
      (this as { visera: THREE.Group | null }).visera = (v as THREE.Group) ?? null;
    } else {
      const y = crearYelmoNasal(op.mats.obtener('acero'));
      y.position.set(0, ojos, 0);
      huesos.cabeza.add(y);
      this.cabeza.push(y);
    }
  }

  /** En primera persona se ocultan cabeza y yelmo (la cámara está dentro). */
  ocultarCabeza(ocultar: boolean): void {
    for (const o of this.cabeza) o.visible = !ocultar;
  }

  destellar(f: number): void {
    for (const m of this.materialesEquipo) m.emissive.setRGB(f * 0.6, f * 0.55, f * 0.5);
  }
}
