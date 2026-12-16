import * as THREE from 'three/webgpu';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, quantize, dedup, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

/**
 * Exporta un grupo del Taller a .glb comprimido con Meshopt (glTF-Transform).
 * Los materiales del juego son procedurales (TSL), así que no se exportan texturas: cada malla
 * lleva el nombre de su material en `extras.material` y el juego lo vuelve a crear al cargar.
 * Los atributos horneados `oclusion` y `curvatura` viajan como atributos propios (_OCLUSION, _CURVATURA).
 */
export async function exportarGLB(raiz: THREE.Object3D, receta: object, extras: Record<string, unknown> = {}): Promise<Uint8Array> {
  const copia = new THREE.Group();
  copia.name = raiz.name;
  copia.userData = { receta, ...extras };
  // Se exporta en el espacio de la propia pieza y con las partes móviles (visera) en reposo.
  const moviles: [THREE.Object3D, THREE.Euler][] = [];
  raiz.traverse((o) => { if (o !== raiz && !(o as THREE.Mesh).isMesh) { moviles.push([o, o.rotation.clone()]); o.rotation.set(0, 0, 0); } });
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry.clone();
    g.applyMatrix4(inversa.clone().multiply(m.matrixWorld));
    // GLTFExporter exige atributos propios con prefijo "_" y en mayúsculas.
    for (const nombre of ['oclusion', 'curvatura']) {
      const a = g.getAttribute(nombre);
      if (a) { g.setAttribute(`_${nombre.toUpperCase()}`, a); g.deleteAttribute(nombre); }
    }
    const mat = new THREE.MeshStandardMaterial({ name: String(m.userData.material ?? 'acero') });
    const nueva = new THREE.Mesh(g, mat);
    nueva.name = m.name;
    nueva.userData = { material: m.userData.material, grupo: m.userData.grupo ?? null, agujeros: m.userData.agujeros ?? null };
    copia.add(nueva);
  });
  for (const [o, r] of moviles) o.rotation.copy(r);
  raiz.updateMatrixWorld(true);
  const glb = await new GLTFExporter().parseAsync(copia as never, { binary: true }) as ArrayBuffer;

  await MeshoptEncoder.ready;
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.readBinary(new Uint8Array(glb));
  await doc.transform(dedup(), weld(), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}
