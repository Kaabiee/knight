import * as THREE from 'three/webgpu';
import { Rng } from '../core/rng.ts';
import { ALTO, blasonASvg, contorno, type Blason, type Forma } from './heraldica.ts';

/** Dibuja un SVG en un lienzo (el navegador lo rasteriza nítido al tamaño pedido). */
export async function svgALienzo(svg: string, ancho: number, alto: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  c.getContext('2d')!.drawImage(img, 0, 0, ancho, alto);
  return c;
}

/**
 * Pintura envejecida sobre el blasón (sección 7): rayones finos, descascarillado en los bordes
 * (donde se ve la madera o el yeso de debajo), suciedad y un leve desvaído. `desgaste` 0–1.
 */
export function envejecer(c: HTMLCanvasElement, forma: Forma, desgaste: number, semilla = 1): void {
  if (desgaste <= 0) return;
  const g = c.getContext('2d')!;
  const rng = new Rng(semilla);
  const w = c.width, h = c.height;
  const k = w / 100;
  g.save();
  g.clip(new Path2D(scalePath(contorno(forma), k)));
  // Desvaído y suciedad en manchas suaves.
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 40 * desgaste; i++) {
    const x = rng.rango(0, w), y = rng.rango(0, h), rr = rng.rango(0.05, 0.2) * w;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, `rgba(90,70,45,${0.18 * desgaste})`);
    gr.addColorStop(1, 'rgba(90,70,45,0)');
    g.fillStyle = gr;
    g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  // Rayones: trazos finos claros (la pintura levantada deja ver la imprimación).
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (let i = 0; i < 90 * desgaste; i++) {
    const x = rng.rango(0, w), y = rng.rango(0, h), a = rng.rango(0, Math.PI), l = rng.rango(0.02, 0.12) * w;
    g.strokeStyle = `rgba(214,200,170,${rng.rango(0.15, 0.5) * desgaste})`;
    g.lineWidth = rng.rango(0.5, 1.6) * (w / 512);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // Descascarillado: lascas irregulares, más cerca del borde (por donde pegan los golpes).
  for (let i = 0; i < 26 * desgaste; i++) {
    const borde = rng.prob(0.7);
    const x = borde ? (rng.prob(0.5) ? rng.rango(0, 0.12) : rng.rango(0.88, 1)) * w : rng.rango(0, w);
    const y = rng.rango(0, h);
    const rr = rng.rango(0.006, 0.03) * w;
    g.fillStyle = rng.prob(0.5) ? 'rgba(176,150,112,0.9)' : 'rgba(120,92,60,0.85)';
    g.beginPath();
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * Math.PI * 2;
      const q = rr * rng.rango(0.5, 1.3);
      if (j === 0) g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      else g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.fill();
  }
  g.restore();
}

function scalePath(d: string, k: number): string {
  // El contorno solo usa comandos absolutos con coordenadas: basta con escalar los números.
  return d.replace(/-?\d+(\.\d+)?/g, (n) => String(Number(n) * k));
}

const cache = new Map<string, Promise<THREE.CanvasTexture>>();

/** Textura del blasón (en caché por contenido): lista para el escudo, la sobreveste o un estandarte. */
export function texturaBlason(b: Blason, forma: Forma, desgaste = 0.4, px = 512): Promise<THREE.CanvasTexture> {
  const clave = JSON.stringify([b, forma, Math.round(desgaste * 20), px]);
  let p = cache.get(clave);
  if (!p) {
    p = (async () => {
      const alto = Math.round((px * ALTO[forma]) / 100);
      const c = await svgALienzo(blasonASvg(b, forma, px), px, alto);
      envejecer(c, forma, desgaste, 7);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    })();
    cache.set(clave, p);
  }
  return p;
}
