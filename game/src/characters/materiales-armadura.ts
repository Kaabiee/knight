import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {
  METALES, crearMaterialCuero, crearMaterialMalla, crearMaterialMetal, crearMaterialTela,
  type Agujeros, type ParamsMetal, type UniformesMetal,
} from '../render/materiales.ts';

export type NombreMaterial = 'acero' | 'aceroNegro' | 'laton' | 'malla' | 'cuero' | 'forro' | 'gambeson' | 'tela';

/**
 * Juego de materiales de una armadura. Las piezas comparten material (menos llamadas de dibujo y
 * los controles del Taller cambian todas a la vez); la visera con respiraderos lleva el suyo.
 */
export class MaterialesArmadura {
  readonly acero: { material: THREE.MeshPhysicalNodeMaterial; u: UniformesMetal };
  readonly laton: { material: THREE.MeshPhysicalNodeMaterial; u: UniformesMetal };
  private cache = new Map<string, THREE.Material>();

  /** `humedad`: uniforme compartido (el del ambiente) en lugar de uno propio. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(readonly params: { acero: ParamsMetal; laton: ParamsMetal } = { acero: { ...METALES.acero }, laton: { ...METALES.laton } }, humedad?: any) {
    const uniformes = (p: ParamsMetal): UniformesMetal => ({
      color: uniform(p.color.clone()), pulido: uniform(p.pulido), martillado: uniform(p.martillado), rayado: uniform(p.rayado), desgaste: uniform(p.desgaste),
      suciedad: uniform(p.suciedad), oxido: uniform(p.oxido), aceite: uniform(p.aceite), humedad: humedad ?? uniform(p.humedad), semilla: uniform(p.semilla),
    });
    this.acero = crearMaterialMetal(params.acero, false, undefined, uniformes(params.acero));
    this.laton = crearMaterialMetal(params.laton, true, undefined, uniformes(params.laton));
  }

  obtener(nombre: string, agujeros?: Agujeros): THREE.Material {
    if (nombre === 'acero' && !agujeros) return this.acero.material;
    if (nombre === 'laton') return this.laton.material;
    const clave = agujeros ? `${nombre}:${JSON.stringify(agujeros)}` : nombre;
    let m = this.cache.get(clave);
    if (m) return m;
    switch (nombre) {
      case 'acero': {
        // Misma apariencia que el acero común, pero con su propio recorte: comparte los uniformes.
        m = crearMaterialMetalConUniformes(this.acero.u, agujeros);
        break;
      }
      case 'aceroNegro': m = crearMaterialMetal({ ...METALES.aceroNegro }).material; break;
      case 'malla': m = crearMaterialMalla({ color: new THREE.Color(0.42, 0.42, 0.44), tamAnillo: 0.006, suciedad: 0.4 }); break;
      case 'cuero': m = crearMaterialCuero({ color: new THREE.Color(0.06, 0.028, 0.012), desgaste: 0.6, semilla: 1 }); break;
      case 'forro': m = crearMaterialTela({ color: new THREE.Color(0.05, 0.035, 0.025), acolchado: 0.8, escalaTrama: 700 }); break;
      case 'gambeson': m = crearMaterialTela({ color: new THREE.Color(0.3, 0.23, 0.14), acolchado: 0.6, escalaTrama: 900 }); break;
      default: m = crearMaterialTela({ color: new THREE.Color(0.25, 0.05, 0.04), acolchado: 0, escalaTrama: 1200 });
    }
    this.cache.set(clave, m);
    return m;
  }
}

/** Crea un metal con recorte de agujeros que usa los MISMOS uniformes que otro (se ajustan juntos). */
function crearMaterialMetalConUniformes(u: UniformesMetal, agujeros?: Agujeros): THREE.Material {
  const base: ParamsMetal = {
    color: (u.color.value as THREE.Color).clone(), pulido: u.pulido.value, martillado: u.martillado.value, rayado: u.rayado.value,
    desgaste: u.desgaste.value, suciedad: u.suciedad.value, oxido: u.oxido.value, aceite: u.aceite.value, humedad: u.humedad.value, semilla: u.semilla.value,
  };
  return crearMaterialMetal(base, false, agujeros, u).material;
}
