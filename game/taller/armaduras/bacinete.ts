import * as THREE from 'three/webgpu';
import { superficie, engrosar, tubo, borde, remaches, correa, bisagra, variar, type FnSuperficie } from '../geometria/superficie.ts';

/**
 * Receta: bacinete con visera de "cara de perro" (hundsgugel), finales del siglo XIV.
 * Coordenadas: el origen está a la altura de los ojos, en el centro de la cabeza; mira hacia −Z.
 * Todo sale de estos parámetros y de la semilla.
 */
export const PARAMS_BACINETE = {
  semilla: 7,
  // Cráneo
  anchoCraneo: 0.108,
  largoCraneo: 0.13,
  altoCraneo: 0.172,
  punta: 0.42, // 0 redondo · 1 muy apuntado
  puntaAtras: 0.035, // la punta se va hacia atrás
  nuca: -0.175,
  mejilla: -0.115,
  frente: 0.03,
  // Visera
  hocico: 0.135,
  alturaHocico: -0.045,
  abombado: 0.016,
  ranuraOjos: 0.03,
  respiraderos: 1,
  aperturaVisera: 0, // grados
  // Detalles
  remaches: 22,
  espesor: 0.0018,
  abolladuras: 7,
  profundidadAbolladuras: 0.0016,
  asimetria: 0.01,
  // Almófar de malla (aventail)
  caidaMalla: 0.2,
  vueloMalla: 0.85,
  // Resolución (la sala de inspección admite mucho más que el juego)
  detalle: 1,
  // Retoques a mano con el pincel de escultura: se guardan en la receta y se repiten al regenerar.
  retoques: [] as Retoque[],
};

/** Una pincelada: punto (en el espacio del yelmo, visera cerrada), radio, fuerza y tipo. */
export interface Retoque { p: [number, number, number]; r: number; f: number; tipo: 'hundir' | 'levantar' | 'suavizar' }

/** Aplica las pinceladas a una geometría (en el espacio del yelmo). */
export function aplicarRetoques(g: THREE.BufferGeometry, retoques: Retoque[]): void {
  if (!retoques.length) return;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  g.computeVertexNormals();
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (const t of retoques) {
    c.fromArray(t.p);
    const afectados: { i: number; w: number }[] = [];
    const media = new THREE.Vector3();
    let peso = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const d = v.distanceTo(c);
      if (d > t.r) continue;
      const w = Math.pow(1 - (d / t.r) ** 2, 2);
      afectados.push({ i, w });
      media.addScaledVector(v, w);
      peso += w;
    }
    if (peso) media.divideScalar(peso);
    for (const { i, w } of afectados) {
      v.fromBufferAttribute(pos, i);
      if (t.tipo === 'suavizar') v.lerp(media, w * t.f * 0.5);
      else {
        const s = (t.tipo === 'hundir' ? -1 : 1) * t.f * 0.004 * w;
        v.x += nor.getX(i) * s; v.y += nor.getY(i) * s; v.z += nor.getZ(i) * s;
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}
export type ParamsBacinete = typeof PARAMS_BACINETE;

const TAU = Math.PI * 2;
const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Altura del borde inferior del cráneo según el ángulo (0 = frente). */
function bordeInferior(p: ParamsBacinete, theta: number): number {
  const c = Math.cos(theta); // 1 frente · −1 nuca
  const frenteALado = suave(0.25, 0.85, c);
  const ladoANuca = suave(-0.2, -0.9, c);
  const lado = p.mejilla;
  return lado + (p.frente - lado) * frenteALado + (p.nuca - lado) * ladoANuca;
}

export function fnCraneo(p: ParamsBacinete, escala = 1): FnSuperficie {
  const y0 = 0.0;
  const yA = p.altoCraneo;
  return (u, v) => {
    const theta = u * TAU;
    const yE = bordeInferior(p, theta);
    const y = yA + (yE - yA) * Math.pow(v, 1.15);
    let r: number;
    let atras = 0;
    if (y >= y0) {
      const t = (y - y0) / (yA - y0);
      const elipse = Math.sqrt(Math.max(0, 1 - t * t));
      const cono = Math.pow(Math.max(0, 1 - t), 0.85);
      r = elipse + (cono - elipse) * p.punta;
      atras = p.puntaAtras * t * t;
    } else {
      // Paredes casi verticales que se cierran un poco hacia la nuca y se abren al final.
      const t = (y0 - y) / (y0 - p.nuca);
      r = 1 - 0.1 * Math.sin(Math.min(1, t) * Math.PI * 0.9) + 0.04 * suave(0.85, 1, t);
    }
    const rx = p.anchoCraneo * r * escala, rz = p.largoCraneo * r * escala;
    return new THREE.Vector3(Math.sin(theta) * rx, y * (escala < 1 ? 1 - (1 - escala) * 0.5 : 1), -Math.cos(theta) * rz + atras);
  };
}

/** Visera: va del contorno de la cara (v = 0) a la punta del hocico (v = 1). u da la vuelta alrededor del eje. */
export function fnVisera(p: ParamsBacinete): FnSuperficie {
  const yc = (p.frente + p.mejilla - 0.06) / 2;
  const a = p.anchoCraneo * 1.04;
  const b = (p.frente - (p.mejilla - 0.06)) / 2 + 0.01;
  const punta = new THREE.Vector3(0, p.alturaHocico, -p.largoCraneo - p.hocico);
  return (u, v) => {
    const alfa = u * TAU; // π/2 = arriba
    const x = Math.cos(alfa) * a;
    const y = yc + Math.sin(alfa) * b;
    // El contorno abraza el frente del cráneo (elipse en planta), así llega a los pivotes laterales.
    const zBase = -p.largoCraneo * 1.04 * Math.sqrt(Math.max(0.0, 1 - (x / (a * 1.02)) ** 2)) - 0.004;
    // Perfil elíptico: el contorno se encoge según √(1 − v²), así la punta queda roma, sin pico.
    const f = Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.2)));
    const yEje = yc + (p.alturaHocico - yc) * v;
    const q = new THREE.Vector3(x * f, yEje + (y - yc) * f, zBase + (punta.z - zBase) * Math.pow(v, 0.85));
    // Abombado: el hocico se hincha a mitad de camino (más arriba y abajo que a los lados).
    const radial = new THREE.Vector3(q.x, q.y - yEje, 0);
    const lr = radial.length();
    if (lr > 1e-6) q.addScaledVector(radial.divideScalar(lr), Math.sin(Math.PI * Math.min(1, v * 1.1)) * p.abombado * (0.6 + 0.4 * Math.sin(alfa) ** 2) * f);
    return q;
  };
}

export interface PiezaReceta { nombre: string; geometria: THREE.BufferGeometry; material: 'acero' | 'laton' | 'malla' | 'cuero' | 'forro'; grupo?: 'visera' }

/** Ranuras de los ojos en el espacio (u, v) de la visera. */
export function enRanura(p: ParamsBacinete, u: number, v: number): boolean {
  const alfa = u * TAU;
  const d = alfa - Math.PI / 2; // 0 = arriba en el centro (la nariz)
  const vC = 0.3, vA = p.ranuraOjos * 2.2;
  const enV = Math.abs(v - vC) < vA / 2;
  return enV && Math.abs(d) > 0.1 && Math.abs(d) < 0.95;
}

/** Zona de respiraderos (lado derecho de quien lo lleva) en coordenadas (u, v): la usa el material. */
export const RESPIRADEROS = { u0: 0.86, u1: 0.98, v0: 0.42, v1: 0.82, nu: 4, nv: 6, r: 0.28 };

export function crearBacinete(p: ParamsBacinete): PiezaReceta[] {
  const d = p.detalle;
  const piezas: PiezaReceta[] = [];
  const craneo = fnCraneo(p);

  // Cráneo con espesor y abolladuras.
  const gCraneo = superficie(craneo, Math.round(160 * d), Math.round(90 * d), { cerradaU: true });
  variar(gCraneo, p.semilla, { abolladuras: p.abolladuras, profundidad: p.profundidadAbolladuras, radio: 0.03, asimetria: p.asimetria });
  aplicarRetoques(gCraneo, p.retoques);
  piezas.push({ nombre: 'craneo', geometria: engrosar(gCraneo, p.espesor), material: 'acero' });

  // Forro acolchado por dentro (se ve por las ranuras de la visera).
  piezas.push({ nombre: 'forro', geometria: superficie(fnCraneo(p, 0.95), 64, 40, { cerradaU: true }), material: 'forro' });

  // Reborde enrollado en todo el borde inferior.
  const filo = borde(craneo, () => 1, Math.round(200 * d));
  piezas.push({ nombre: 'reborde', geometria: tubo(filo.map((b) => b.p.clone().addScaledVector(b.n, 0.001)), 0.0028, Math.round(240 * d), 8, true), material: 'acero' });

  // Vervelles: remaches que sujetan el almófar, de una mejilla a la otra por la nuca.
  const lineaRem = borde(craneo, () => 0.955, p.remaches, 0.16, 0.84);
  piezas.push({ nombre: 'vervelles', geometria: remaches(lineaRem, 0.0042), material: 'laton' });
  // Tira de cuero bajo los remaches.
  piezas.push({ nombre: 'tira', geometria: correa(borde(craneo, () => 0.955, 120, 0.15, 0.85), 0.014, 0.0012), material: 'cuero' });

  // Almófar de malla: cuelga del borde y se abre sobre los hombros. Por delante empieza en la barbilla.
  const almofar: FnSuperficie = (u, v) => {
    const theta = u * TAU;
    const c = Math.cos(theta);
    const arriba = craneo(u, 0.955);
    const barbilla = -0.17;
    if (c > 0.3) arriba.y = Math.min(arriba.y, barbilla + (arriba.y - barbilla) * suave(0.95, 0.3, c));
    const centro = new THREE.Vector3(0, arriba.y, 0);
    const radial = arriba.clone().sub(centro);
    const k = 1 + p.vueloMalla * v * v;
    return new THREE.Vector3(radial.x * k, arriba.y - p.caidaMalla * v * (1 - 0.25 * Math.max(0, c)), radial.z * k);
  };
  piezas.push({ nombre: 'almofar', geometria: superficie(almofar, Math.round(120 * d), Math.round(30 * d), { cerradaU: true }), material: 'malla' });

  // Visera con ranuras para los ojos; respiraderos recortados en el material.
  const visera = fnVisera(p);
  const gVisera = superficie(visera, Math.round(180 * d), Math.round(110 * d), { cerradaU: true, conservar: (u, v) => !enRanura(p, u, v) });
  variar(gVisera, p.semilla + 1, { abolladuras: Math.ceil(p.abolladuras / 2), profundidad: p.profundidadAbolladuras, radio: 0.025, asimetria: p.asimetria * 0.5 });
  aplicarRetoques(gVisera, p.retoques);
  piezas.push({ nombre: 'visera', geometria: engrosar(gVisera, p.espesor), material: 'acero', grupo: 'visera' });
  // Rebordes: contorno de la visera y labio superior de cada ranura.
  const contorno = borde(visera, () => 0, Math.round(160 * d));
  piezas.push({ nombre: 'visera-reborde', geometria: tubo(contorno.map((b) => b.p), 0.0026, 200, 8, true), material: 'acero', grupo: 'visera' });
  for (const lado of [-1, 1]) {
    const labio: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const d0 = 0.12 + (0.81 * i) / 24;
      const u = (Math.PI / 2 + lado * d0) / TAU;
      const v = 0.3 - p.ranuraOjos * 1.1;
      labio.push(visera(u, v));
    }
    piezas.push({ nombre: `ranura-${lado > 0 ? 'izq' : 'der'}`, geometria: tubo(labio, 0.0024, 40, 6), material: 'acero', grupo: 'visera' });
  }

  // Pivotes de la visera a los lados del cráneo.
  for (const lado of [-1, 1]) {
    piezas.push({ nombre: `pivote-${lado > 0 ? 'der' : 'izq'}`, geometria: bisagra(new THREE.Vector3(lado * (p.anchoCraneo + 0.004), 0.0, -0.02), new THREE.Vector3(1, 0, 0), 0.006, 0.012), material: 'laton' });
  }
  return piezas;
}

/** Punto de giro de la visera (los pivotes laterales). */
export const PIVOTE_VISERA = new THREE.Vector3(0, 0.0, -0.02);
