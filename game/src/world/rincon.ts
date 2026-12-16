import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../core/rng.ts';
import { asegurarAtributosHorneado, crearMaterialArena, crearMaterialPiedra } from '../render/materiales.ts';

/**
 * Un rincón de la Gran Liza (F2): un tramo del muro del podio con un arco, en sillería de arenisca,
 * y el suelo de arena. Es el kit modular que crecerá en F4 hasta ser la arena entera.
 */
export interface ParamsMuro { largo: number; alto: number; grosor: number; anchoArco: number; altoArco: number; semilla: number }
export const MURO_POR_DEFECTO: ParamsMuro = { largo: 9, alto: 4.2, grosor: 0.9, anchoArco: 2.2, altoArco: 3.1, semilla: 11 };

export function crearMuro(p: ParamsMuro = MURO_POR_DEFECTO): THREE.Group {
  const rng = new Rng(p.semilla);
  const g = new THREE.Group();
  const sillares: THREE.BufferGeometry[] = [];
  const junta = 0.012;
  const altoHilada = 0.34;
  const rArco = p.anchoArco / 2;
  const yArranque = p.altoArco - rArco; // donde empieza la curva del arco
  // ¿El sillar (centro x, y; largo l) choca con el vano del arco, sus jambas o sus dovelas?
  const margen = 0.4;
  const enHueco = (x: number, y: number, l: number) => {
    const cerca = Math.max(0, Math.abs(x) - l / 2); // distancia horizontal del borde más cercano al eje
    if (cerca > rArco + margen) return false;
    if (y < yArranque) return true;
    return Math.hypot(cerca, y - yArranque) < rArco + margen;
  };
  // Hiladas de sillares de largo variable, con las juntas a matajunta.
  for (let fila = 0, y = 0; y < p.alto; fila++, y += altoHilada) {
    let x = -p.largo / 2 - (fila % 2) * 0.3;
    while (x < p.largo / 2) {
      const l = rng.rango(0.45, 0.85);
      const cx = x + l / 2;
      const cy = y + altoHilada / 2;
      if (!enHueco(cx, cy, l)) {
        const b = new RoundedBoxGeometry(l - junta, altoHilada - junta, p.grosor - rng.rango(0, 0.04), 1, 0.012);
        b.translate(cx + rng.rango(-0.004, 0.004), cy, rng.rango(-0.012, 0.012));
        b.rotateY(rng.rango(-0.004, 0.004));
        sillares.push(b);
      }
      x += l;
    }
  }
  // Dovelas del arco, en abanico.
  const nDovelas = 15;
  for (let i = 0; i < nDovelas; i++) {
    const a0 = Math.PI * (i / nDovelas), a1 = Math.PI * ((i + 1) / nDovelas);
    const am = (a0 + a1) / 2;
    const largoArco = (a1 - a0) * (rArco + 0.2);
    const d = new RoundedBoxGeometry(largoArco - junta, 0.4, p.grosor + 0.04, 2, 0.025);
    d.rotateZ(am - Math.PI / 2);
    d.translate(Math.cos(am) * (rArco + 0.2), yArranque + Math.sin(am) * (rArco + 0.2), 0);
    sillares.push(d);
  }
  // Jambas del arco (piezas verticales lisas).
  for (const lado of [-1, 1]) {
    for (let y = 0; y < yArranque; y += 0.5) {
      const j = new RoundedBoxGeometry(0.32, 0.5 - junta, p.grosor + 0.04, 2, 0.02);
      j.translate(lado * (rArco + 0.16), y + 0.25, 0);
      sillares.push(j);
    }
  }
  const geo = asegurarAtributosHorneado(mergeGeometries(sillares.map((s) => (s.index ? s.toNonIndexed() : s)))!);
  const piedra = new THREE.Mesh(geo, crearMaterialPiedra());
  piedra.castShadow = piedra.receiveShadow = true;
  g.add(piedra);
  // Mortero detrás de las juntas: dos paños y un dintel, dejando libre el vano del arco.
  const materialMortero = new THREE.MeshStandardMaterial({ color: 0x5a5046, roughness: 1 });
  const panos: THREE.BufferGeometry[] = [];
  const anchoLado = (p.largo - p.anchoArco) / 2;
  for (const lado of [-1, 1]) {
    const b = new THREE.BoxGeometry(anchoLado - 0.02, p.alto, p.grosor * 0.8);
    b.translate(lado * (p.anchoArco / 2 + anchoLado / 2), p.alto / 2, 0);
    panos.push(b);
  }
  const dintel = new THREE.BoxGeometry(p.anchoArco, p.alto - p.altoArco - 0.25, p.grosor * 0.8);
  dintel.translate(0, (p.alto + p.altoArco + 0.25) / 2, 0);
  panos.push(dintel);
  const m2 = new THREE.Mesh(mergeGeometries(panos)!, materialMortero);
  m2.receiveShadow = true;
  g.add(m2);
  return g;
}

export function crearSueloArena(tam = 40): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(tam, tam, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(asegurarAtributosHorneado(geo), crearMaterialArena());
  m.receiveShadow = true;
  return m;
}

/** Soporte de madera para exponer un yelmo (poste, cruceta y cabeza tallada). */
export function crearSoporte(): THREE.Group {
  const madera = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8 });
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 24), madera);
  base.position.y = 0.04;
  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.45, 12), madera);
  poste.position.y = 0.76;
  const hombros = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.09), madera);
  hombros.position.y = 1.42;
  const cabeza = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.12, 6, 16), madera);
  cabeza.position.y = 1.58;
  for (const o of [base, poste, hombros, cabeza]) { o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
