import { describe, expect, test } from 'vitest';
import { crc32, definicionDeCarta, insertarTexto, leerTexto, CLAVE_CARTA } from '../../src/characters/carta.ts';
import { PREDISENADOS } from '../../src/characters/equipo.ts';

// PNG mínimo válido (1×1, gris) generado a mano: firma + IHDR + IDAT + IEND.
function pngMinimo(): Uint8Array {
  const bloque = (tipo: string, datos: number[]) => {
    const t = [...tipo].map((c) => c.charCodeAt(0));
    const cuerpo = new Uint8Array([...t, ...datos]);
    const crc = crc32(cuerpo);
    const largo = datos.length;
    return [largo >>> 24, (largo >>> 16) & 255, (largo >>> 8) & 255, largo & 255, ...cuerpo, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255];
  };
  const ihdr = [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0];
  const idat = [0x78, 0x9c, 0x63, 0x60, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01];
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...bloque('IHDR', ihdr), ...bloque('IDAT', idat), ...bloque('IEND', [])]);
}

describe('carta PNG del caballero', () => {
  test('crc32 conocido', () => {
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });

  test('guarda y recupera la definición (con acentos) y el PNG sigue terminando en IEND', () => {
    const d = { ...structuredClone(PREDISENADOS.campeon!), nombre: 'Sir Íñigo de Peñafiel' };
    const png = insertarTexto(pngMinimo(), CLAVE_CARTA, JSON.stringify(d));
    expect(String.fromCharCode(...png.subarray(png.length - 8, png.length - 4))).toBe('IEND');
    const leida = definicionDeCarta(png)!;
    expect(leida.nombre).toBe('Sir Íñigo de Peñafiel');
    expect(leida.equipo).toEqual(d.equipo);
  });

  test('volver a insertar sustituye el bloque anterior', () => {
    let png = insertarTexto(pngMinimo(), CLAVE_CARTA, 'uno');
    png = insertarTexto(png, CLAVE_CARTA, 'dos');
    expect(leerTexto(png, CLAVE_CARTA)).toBe('dos');
  });

  test('una imagen sin carta, o con JSON roto, no importa nada', () => {
    expect(definicionDeCarta(pngMinimo())).toBeNull();
    expect(definicionDeCarta(insertarTexto(pngMinimo(), CLAVE_CARTA, '{roto'))).toBeNull();
    expect(() => definicionDeCarta(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
