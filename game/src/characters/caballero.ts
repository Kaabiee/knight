import * as THREE from 'three/webgpu';
import { crearEsqueleto, type NombreHueso, type Proporciones } from './cuerpo.ts';
import { clonarConMateriales, type PiezaCargada } from './cargar-armadura.ts';
import { armarCaballero } from './armero.ts';
import { MaterialesCaballero } from './materiales-caballero.ts';
import { definicionDeClave, type DefinicionCaballero } from './equipo.ts';

export interface OpcionesCaballero {
  definicion: DefinicionCaballero;
  /** Bacinete del Taller (glTF); si falta, el armero hace uno sencillo. */
  bacinete?: PiezaCargada | null;
  /** Color de equipo que sustituye al tinte principal (modos por equipos). */
  colorEquipo?: THREE.Color;
}

/** Compatibilidad con el prototipo: caballero a partir de la clave de armadura del menú antiguo. */
export function opcionesDeClave(clave: string, bacinete?: PiezaCargada | null): OpcionesCaballero {
  return { definicion: definicionDeClave(clave), bacinete };
}

/**
 * Un caballero completo a partir de su definición (F5): esqueleto, cuerpo y todas las piezas de su
 * equipo fundidas en una sola malla con pieles. El `Animador` mueve los huesos; la simulación
 * decide dónde está y qué hace.
 */
export class Caballero {
  readonly grupo = new THREE.Group();
  readonly huesos: Record<NombreHueso, THREE.Bone>;
  readonly reposo: Record<NombreHueso, THREE.Vector3>;
  readonly malla: THREE.SkinnedMesh;
  readonly cabeza: THREE.Object3D[] = [];
  readonly visera: THREE.Group | null = null;
  readonly proporciones: Proporciones;
  readonly definicion: DefinicionCaballero;
  readonly materiales: MaterialesCaballero;
  /** Milisegundos que tardó en construirse (objetivo de la Armería: < 100 ms). */
  readonly msConstruccion: number;

  constructor(op: OpcionesCaballero) {
    const t0 = performance.now();
    const d = (this.definicion = op.definicion);
    const p = (this.proporciones = d.cuerpo);
    const { huesos, esqueleto, reposo } = crearEsqueleto(p);
    this.huesos = huesos;
    this.reposo = reposo;
    this.materiales = new MaterialesCaballero(d, op.colorEquipo);
    const res = armarCaballero(d, p, reposo, (c) => this.materiales.idx(c), !!op.bacinete);
    this.malla = new THREE.SkinnedMesh(res.geo, this.materiales.lista);
    this.malla.castShadow = this.malla.receiveShadow = true;
    this.malla.frustumCulled = false;
    this.malla.add(huesos.raiz);
    this.malla.bind(esqueleto);
    this.grupo.add(this.malla);

    // El bacinete del Taller va colgado del hueso de la cabeza (su visera se abre y se cierra).
    if (res.bacinete && op.bacinete) {
      const ojos = 0.065 * (p.altura / 1.78);
      const y = clonarConMateriales(op.bacinete, this.materiales.metal);
      y.raiz.position.set(0, ojos, -0.005);
      y.raiz.scale.setScalar(p.altura / 1.78);
      huesos.cabeza.add(y.raiz);
      this.cabeza.push(y.raiz);
      const v = y.moviles.visera ?? null;
      if (v) {
        v.visible = res.conVisera;
        if (res.conVisera && !d.acabados.viseraBajada) v.rotation.x = -1.2;
      }
      (this as { visera: THREE.Group | null }).visera = res.conVisera ? v : null;
    }
    this.msConstruccion = performance.now() - t0;
  }

  /** En primera persona se ocultan cabeza y yelmo (la cámara está dentro). */
  ocultarCabeza(ocultar: boolean): void {
    for (const o of this.cabeza) o.visible = !ocultar;
  }

  destellar(f: number): void {
    for (const m of this.materiales.destellables) m.emissive.setRGB(f * 0.6, f * 0.55, f * 0.5);
  }

  /** Libera la geometría (los materiales se comparten o los recoge el registro). */
  liberar(): void {
    this.malla.geometry.dispose();
    this.grupo.removeFromParent();
  }
}
