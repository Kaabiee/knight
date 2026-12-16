import { datosJugador, nombreDesgaste, sanearDefinicion, PIEZAS, type DefinicionCaballero } from './equipo.ts';
import { blasonar, blasonASvg } from '../heraldica/heraldica.ts';

/**
 * Carta del caballero (F5): una imagen PNG con su retrato, su blasón y sus datos que, además, lleva
 * dentro la definición completa en un bloque de texto (iTXt, UTF-8). Se comparte como cualquier
 * imagen y se importa arrastrándola a la Armería.
 */

export const CLAVE_CARTA = 'liza-caballero';
const FIRMA = [137, 80, 78, 71, 13, 10, 26, 10];

let tablaCrc: Uint32Array | null = null;
export function crc32(datos: Uint8Array): number {
  if (!tablaCrc) {
    tablaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tablaCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of datos) c = tablaCrc[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Bloque { tipo: string; datos: Uint8Array; inicio: number; fin: number }
function bloques(png: Uint8Array): Bloque[] {
  if (FIRMA.some((b, i) => png[i] !== b)) throw new Error('No es un PNG');
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const res: Bloque[] = [];
  let p = 8;
  while (p + 12 <= png.length) {
    const largo = v.getUint32(p);
    const tipo = String.fromCharCode(...png.subarray(p + 4, p + 8));
    if (p + 12 + largo > png.length) throw new Error('PNG truncado');
    res.push({ tipo, datos: png.subarray(p + 8, p + 8 + largo), inicio: p, fin: p + 12 + largo });
    p += 12 + largo;
    if (tipo === 'IEND') break;
  }
  return res;
}

/** Inserta un bloque iTXt (texto UTF-8) justo antes de IEND. Sustituye uno anterior con la misma clave. */
export function insertarTexto(png: Uint8Array, clave: string, texto: string): Uint8Array {
  const enc = new TextEncoder();
  const k = enc.encode(clave), t = enc.encode(texto);
  // clave \0 · sin comprimir (0) · método (0) · idioma \0 · clave traducida \0 · texto
  const cuerpo = new Uint8Array(k.length + 5 + t.length);
  cuerpo.set(k, 0);
  cuerpo.set(t, k.length + 5);
  const bloque = new Uint8Array(12 + cuerpo.length);
  const v = new DataView(bloque.buffer);
  v.setUint32(0, cuerpo.length);
  bloque.set(enc.encode('iTXt'), 4);
  bloque.set(cuerpo, 8);
  v.setUint32(8 + cuerpo.length, crc32(bloque.subarray(4, 8 + cuerpo.length)));
  const bs = bloques(png).filter((b) => !(b.tipo === 'iTXt' && leerITXt(b.datos)?.clave === clave));
  const partes: Uint8Array[] = [png.subarray(0, 8)];
  for (const b of bs) {
    if (b.tipo === 'IEND') partes.push(bloque);
    partes.push(png.subarray(b.inicio, b.fin));
  }
  const total = partes.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const x of partes) { out.set(x, o); o += x.length; }
  return out;
}

function leerITXt(d: Uint8Array): { clave: string; texto: string } | null {
  const z = d.indexOf(0);
  if (z < 0) return null;
  const clave = new TextDecoder().decode(d.subarray(0, z));
  if (d[z + 1] !== 0) return null; // comprimido: no lo usamos
  let p = z + 3;
  p = d.indexOf(0, p) + 1; // idioma
  p = d.indexOf(0, p) + 1; // clave traducida
  if (p <= 0) return null;
  return { clave, texto: new TextDecoder().decode(d.subarray(p)) };
}

/** Lee el texto guardado con `clave` (iTXt o tEXt). */
export function leerTexto(png: Uint8Array, clave: string): string | null {
  for (const b of bloques(png)) {
    if (b.tipo === 'iTXt') { const r = leerITXt(b.datos); if (r?.clave === clave) return r.texto; }
    if (b.tipo === 'tEXt') {
      const z = b.datos.indexOf(0);
      if (z > 0 && new TextDecoder('latin1').decode(b.datos.subarray(0, z)) === clave) return new TextDecoder('latin1').decode(b.datos.subarray(z + 1));
    }
  }
  return null;
}

/** Definición guardada en una carta (validada: una carta manipulada no puede colar nada raro). */
export function definicionDeCarta(png: Uint8Array): DefinicionCaballero | null {
  const t = leerTexto(png, CLAVE_CARTA);
  if (!t || t.length > 20000) return null;
  try { return sanearDefinicion(JSON.parse(t)); } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Dibujo de la carta

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
}

/** Dibuja la carta (retrato + blasón + datos) y devuelve el PNG con la definición dentro. */
export async function crearCarta(d: DefinicionCaballero, retrato: CanvasImageSource): Promise<Blob> {
  const W = 600, H = 860;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const fondo = g.createLinearGradient(0, 0, 0, H);
  fondo.addColorStop(0, '#2a231b'); fondo.addColorStop(1, '#14110d');
  g.fillStyle = fondo;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#b8945a'; g.lineWidth = 3;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.strokeStyle = 'rgba(184,148,90,0.4)'; g.lineWidth = 1;
  g.strokeRect(22, 22, W - 44, H - 44);
  // Retrato recortado al centro.
  const rw = W - 64, rh = 470;
  const src = retrato as HTMLCanvasElement;
  const sw = src.width, sh = src.height;
  const esc = Math.max(rw / sw, rh / sh);
  const cw = rw / esc, ch = rh / esc;
  g.drawImage(retrato, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 32, 32, rw, rh);
  g.strokeStyle = '#b8945a'; g.strokeRect(32, 32, rw, rh);
  // Blasón.
  const svg = blasonASvg(d.heraldica, 'escudo', 160);
  try {
    const img = await cargarImagen(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    g.drawImage(img, W - 32 - 110, 32 + rh - 140, 100, 120);
  } catch { /* sin blasón */ }
  g.fillStyle = '#efe4cc';
  g.font = '34px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(d.nombre, W / 2, 548);
  g.fillStyle = '#a89878';
  g.font = 'italic 15px Georgia, serif';
  g.fillText(blasonar(d.heraldica), W / 2, 574, W - 80);
  // Datos.
  const datos = datosJugador(d);
  const filas: [string, number, number][] = [
    ['Cabeza', datos.proteccion.cabeza, 100], ['Torso', datos.proteccion.torso, 100], ['Brazos', datos.proteccion.brazos, 100], ['Piernas', datos.proteccion.piernas, 100],
    ['Movilidad', datos.movilidad, 100], ['Visión', datos.vision, 180],
  ];
  g.textAlign = 'left';
  g.font = '15px system-ui, sans-serif';
  filas.forEach(([n, v, max], i) => {
    const x = 50 + (i % 2) * 260, y = 612 + Math.floor(i / 2) * 34;
    g.fillStyle = '#a89878'; g.fillText(n, x, y);
    g.fillStyle = '#3a3126'; g.fillRect(x + 82, y - 11, 140, 10);
    g.fillStyle = '#d6b26a'; g.fillRect(x + 82, y - 11, 140 * Math.min(1, v / max), 10);
  });
  g.fillStyle = '#efe4cc';
  g.font = '14px system-ui, sans-serif';
  const yelmo = PIEZAS[d.equipo.yelmo]?.nombre ?? '';
  const torso = PIEZAS[d.equipo.torsoPlacas !== 'placas_ninguna' ? d.equipo.torsoPlacas : d.equipo.torsoMalla !== 'malla_ninguna' ? d.equipo.torsoMalla : d.equipo.torsoAcolchado]?.nombre ?? '';
  g.fillText(`${yelmo} · ${torso}`, 50, 730, W - 100);
  g.fillStyle = '#a89878';
  g.fillText(`${datos.peso} kg · ${nombreDesgaste(d.acabados.desgaste)} · ruido ${datos.ruido}/10`, 50, 754);
  g.textAlign = 'center';
  g.font = '12px system-ui, sans-serif';
  g.fillStyle = '#6f6656';
  g.fillText('Liza de Acero · arrastra esta carta a la Armería para importar al caballero', W / 2, H - 40);
  const blob = await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('toBlob'))), 'image/png'));
  const bytes = insertarTexto(new Uint8Array(await blob.arrayBuffer()), CLAVE_CARTA, JSON.stringify(d));
  return new Blob([bytes as BlobPart], { type: 'image/png' });
}
