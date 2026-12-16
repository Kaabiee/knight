import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MaterialesArmadura } from './materiales-armadura.ts';
import type { Agujeros } from '../render/materiales.ts';

const cargador = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export interface PiezaCargada { raiz: THREE.Group; moviles: Record<string, THREE.Group> }

/** Copia de una pieza cargada con los materiales de otro juego (otro acabado del acero). */
export function clonarConMateriales(p: PiezaCargada, mats: MaterialesArmadura): PiezaCargada {
  const raiz = p.raiz.clone(true);
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const ud = m.userData as { material?: string; agujeros?: Agujeros };
    m.material = mats.obtener(ud.material ?? 'acero', ud.agujeros);
  });
  const moviles: Record<string, THREE.Group> = {};
  for (const n of Object.keys(p.moviles)) { const g = raiz.getObjectByName(n); if (g) moviles[n] = g as THREE.Group; }
  return { raiz, moviles };
}

/**
 * Carga una pieza exportada por el Taller y le pone los materiales procedurales del juego.
 * Las partes con `extras.grupo` (la visera) quedan en su propio grupo, colgadas de su pivote.
 */
export async function cargarArmadura(url: string, mats: MaterialesArmadura): Promise<PiezaCargada> {
  const gltf = await cargador.loadAsync(url);
  const raiz = new THREE.Group();
  const escenaGltf = gltf.scene;
  const datos = (escenaGltf.children[0]?.userData ?? escenaGltf.userData) as { pivoteVisera?: number[] };
  const moviles: Record<string, THREE.Group> = {};
  const mallas: THREE.Mesh[] = [];
  escenaGltf.traverse((o) => { if ((o as THREE.Mesh).isMesh) mallas.push(o as THREE.Mesh); });
  escenaGltf.updateMatrixWorld(true);
  for (const m of mallas) {
    const g = m.geometry;
    descuantizar(g);
    // La cuantización guarda una escala y un desplazamiento en el nodo: se aplican a la geometría.
    g.applyMatrix4(m.matrixWorld);
    // GLTFLoader deja los atributos propios como "_oclusion" y "_curvatura".
    for (const n of ['oclusion', 'curvatura']) {
      const a = g.getAttribute(`_${n}`);
      if (a) { g.setAttribute(n, a); g.deleteAttribute(`_${n}`); }
    }
    if (!g.getAttribute('oclusion')) g.setAttribute('oclusion', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
    if (!g.getAttribute('curvatura')) g.setAttribute('curvatura', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
    const ud = m.userData as { material?: string; grupo?: string | null; agujeros?: Agujeros | null };
    const malla = new THREE.Mesh(g, mats.obtener(ud.material ?? 'acero', ud.agujeros ?? undefined));
    malla.name = m.name;
    malla.userData = { material: ud.material ?? 'acero', agujeros: ud.agujeros ?? undefined };
    malla.castShadow = malla.receiveShadow = true;
    if (ud.grupo) {
      let grupo = moviles[ud.grupo];
      if (!grupo) {
        grupo = moviles[ud.grupo] = new THREE.Group();
        grupo.name = ud.grupo;
        const piv = new THREE.Vector3().fromArray(datos.pivoteVisera ?? [0, 0, 0]);
        grupo.position.copy(piv);
        raiz.add(grupo);
      }
      g.translate(-grupo.position.x, -grupo.position.y, -grupo.position.z);
      grupo.add(malla);
    } else raiz.add(malla);
  }
  return { raiz, moviles };
}

/**
 * Pasa a coma flotante los atributos cuantizados (KHR_mesh_quantization). WebGPU no admite
 * formatos de vértice de 3 componentes de 8 o 16 bits.
 */
function descuantizar(g: THREE.BufferGeometry): void {
  for (const nombre of Object.keys(g.attributes)) {
    const a = g.getAttribute(nombre) as THREE.BufferAttribute;
    if (a.array instanceof Float32Array && !(a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) continue;
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(nombre, new THREE.BufferAttribute(f, a.itemSize));
  }
  if (g.getAttribute('normal')) g.normalizeNormals();
}
