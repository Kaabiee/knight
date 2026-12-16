import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ConstructorPiel, construirCapa, construirExtremos, construirAlmofar, crearEsqueleto, PROPORCIONES_BASE } from '../../src/characters/cuerpo.ts';

describe('cuerpo procedural', () => {
  it('todas las piezas tienen las caras hacia fuera y pesos válidos', () => {
    const p = PROPORCIONES_BASE;
    const { reposo } = crearEsqueleto(p);
    const cp = new ConstructorPiel();
    construirExtremos(cp, reposo, p, { piel: 0, guantes: 1, zapatos: 2 });
    construirCapa(cp, reposo, p, { grosor: 0.012, largoFaldon: 0.62, mangas: 'muneca', piernas: true }, { torso: 3, brazos: 4, piernas: 5 });
    construirCapa(cp, reposo, p, { grosor: 0.04, largoFaldon: 0.4, mangas: 'ninguna', piernas: false }, { torso: 6, brazos: 6, piernas: 6 });
    construirAlmofar(cp, reposo, p, 7);
    const g = cp.terminar(false); // una pieza por grupo para poder mirar cada una
    const pos = g.getAttribute('position'), idx = g.index!.array;
    const w = g.getAttribute('skinWeight');
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
    // Para cada grupo: el producto de la normal geométrica de cada triángulo con la dirección
    // desde el centro del grupo debe ser positivo en la gran mayoría.
    const malos: string[] = [];
    g.groups.forEach((gr, n) => {
      const centro = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let k = gr.start; k < gr.start + gr.count; k++) centro.add(v.fromBufferAttribute(pos, idx[k]!));
      centro.divideScalar(gr.count);
      let fuera = 0, total = 0;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let k = gr.start; k < gr.start + gr.count; k += 3) {
        a.fromBufferAttribute(pos, idx[k]!); b.fromBufferAttribute(pos, idx[k + 1]!); c.fromBufferAttribute(pos, idx[k + 2]!);
        const nrm = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
        const m = a.clone().add(b).add(c).divideScalar(3).sub(centro);
        // Solo la componente horizontal (los tubos son casi verticales o a lo largo del miembro).
        if (nrm.dot(m) > 0) fuera++;
        total++;
      }
      if (fuera / total < 0.6) malos.push(`grupo ${n} (material ${gr.materialIndex}): ${Math.round((fuera / total) * 100)} % hacia fuera`);
    });
    expect(malos).toEqual([]);
  });
});
