import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asegurarAtributosHorneado } from '../render/materiales.ts';

/**
 * Escudo embrazado (F6): el mismo contorno que el escudo colgado del armero, pero suelto, para
 * llevarlo en el brazo izquierdo mientras se pelea con un arma de una mano. El frente mira a -Z
 * (hacia delante del caballero) y el origen está en la mano.
 */
export interface GeometriasEscudo { frente: THREE.BufferGeometry; dorso: THREE.BufferGeometry; canto?: THREE.BufferGeometry }

const cache = new Map<string, GeometriasEscudo>();

export function geometriaEscudo(tipo: string): GeometriasEscudo | null {
  if (tipo === 'ninguno') return null;
  const hecha = cache.get(tipo);
  if (hecha) return hecha;
  let g: GeometriasEscudo;
  if (tipo === 'broquel') {
    // Disco abombado de acero con su umbo; se empuña con el puño cerrado.
    const disco = new THREE.SphereGeometry(0.17, 28, 6, 0, Math.PI * 2, 0, 0.42);
    const umbo = new THREE.SphereGeometry(0.05, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    umbo.translate(0, 0.15, 0);
    const frente = mergeGeometries([disco.toNonIndexed(), umbo.toNonIndexed()])!;
    frente.rotateX(-Math.PI / 2);
    frente.translate(0, 0, 0.12);
    const dorso = new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8);
    dorso.rotateZ(Math.PI / 2);
    g = { frente: asegurarAtributosHorneado(frente), dorso: asegurarAtributosHorneado(dorso) };
  } else {
    const cometa = tipo === 'cometa';
    const ancho = cometa ? 0.46 : 0.5, alto = cometa ? 0.82 : 0.6;
    const medio = (k: number) => cometa
      ? 0.5 * (1 - Math.pow(k, 1.5)) * (k < 0.14 ? 0.86 + k : 1)
      : k < 0.35 ? 0.5 : 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow((k - 0.35) / 0.65, 2)));
    const contorno: THREE.Vector2[] = [];
    const N = 24;
    for (let i = 0; i < N; i++) { const t = i / N; contorno.push(new THREE.Vector2((t - 0.5) * ancho, (0.5 + (cometa ? 0.05 * Math.sin(Math.PI * t) : 0)) * alto)); }
    for (let i = 0; i < N; i++) { const k = i / N; contorno.push(new THREE.Vector2(medio(k) * ancho, (0.5 - k) * alto)); }
    for (let i = 0; i < N; i++) { const k = 1 - i / N; contorno.push(new THREE.Vector2(-medio(k) * ancho, (0.5 - k) * alto)); }
    const forma = new THREE.Shape(contorno);
    const frente = new THREE.ShapeGeometry(forma, 6);
    const pos = frente.getAttribute('position'), uvs = frente.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) uvs.setXY(i, pos.getX(i) / ancho + 0.5, pos.getY(i) / alto + 0.5);
    const curvar = (geo: THREE.BufferGeometry, dz: number) => {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, dz + Math.pow(p.getX(i) / ancho, 2) * 0.12);
    };
    curvar(frente, 0);
    const dorso = frente.clone();
    curvar(dorso, 0.014);
    // El dorso mira hacia el caballero: se invierte el orden de los triángulos.
    const idx = dorso.getIndex()!;
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
    // El frente mira hacia -Z: la forma se gira media vuelta.
    for (const geo of [frente, dorso]) {
      geo.rotateY(Math.PI);
      geo.translate(0, cometa ? -0.12 : -0.05, -0.06);
      geo.computeVertexNormals();
    }
    g = { frente: asegurarAtributosHorneado(frente), dorso: asegurarAtributosHorneado(dorso) };
  }
  cache.set(tipo, g);
  return g;
}

/** Vaina de cuero con contera y brocal de acero, para colgar de la cadera. El eje va por -Y. */
export function geometriaVaina(largo: number, ancho = 0.05): { cuero: THREE.BufferGeometry; acero: THREE.BufferGeometry } {
  const cuero = new THREE.CylinderGeometry(ancho * 0.5, ancho * 0.32, largo, 8, 1);
  cuero.scale(1, 1, 0.38);
  cuero.translate(0, -largo / 2, 0);
  const brocal = new THREE.CylinderGeometry(ancho * 0.56, ancho * 0.56, 0.035, 8);
  brocal.scale(1, 1, 0.42);
  brocal.translate(0, -0.02, 0);
  const contera = new THREE.ConeGeometry(ancho * 0.36, 0.07, 8);
  contera.scale(1, 1, 0.42);
  contera.rotateX(Math.PI);
  contera.translate(0, -largo - 0.02, 0);
  return { cuero: asegurarAtributosHorneado(cuero), acero: asegurarAtributosHorneado(mergeGeometries([brocal, contera])!) };
}
