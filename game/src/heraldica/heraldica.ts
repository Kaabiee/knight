/**
 * Heráldica (F5, sección 7 y Apéndice B): campo, particiones, piezas honorables, figuras, esmaltes,
 * metales y forros. Se genera como SVG (vector, nítido a cualquier tamaño) y se convierte en textura
 * con la pintura envejecida encima (ver `textura-heraldica.ts`). Este módulo no toca el DOM: se puede
 * probar en Node.
 */

export type Metal = 'oro' | 'plata';
export type Esmalte = 'gules' | 'azur' | 'sinople' | 'sable' | 'purpura';
export type Forro = 'armino' | 'veros';
export type Tintura = Metal | Esmalte | Forro;

export type Particion = 'pleno' | 'partido' | 'cortado' | 'tronchado' | 'tajado' | 'cuartelado' | 'jironado';
export type PiezaHonorable = 'ninguna' | 'jefe' | 'faja' | 'palo' | 'banda' | 'barra' | 'cruz' | 'sotuer' | 'cheuron' | 'bordura' | 'campana';
export type Disposicion = 'centro' | 'tres' | 'jefe';

export interface Blason {
  campo: Tintura;
  particion: Particion;
  /** Segunda tintura de la partición (si no es "pleno"). */
  campo2: Tintura;
  pieza: PiezaHonorable;
  piezaTintura: Tintura;
  figura: string | null;
  figuraTintura: Tintura;
  disposicion: Disposicion;
}

export const TINTURAS: Record<Tintura, { nombre: string; color: string; tipo: 'metal' | 'esmalte' | 'forro' }> = {
  oro: { nombre: 'Oro', color: '#c99a2e', tipo: 'metal' },
  plata: { nombre: 'Plata', color: '#e4e0d4', tipo: 'metal' },
  gules: { nombre: 'Gules (rojo)', color: '#9e1f17', tipo: 'esmalte' },
  azur: { nombre: 'Azur (azul)', color: '#1d3c86', tipo: 'esmalte' },
  sinople: { nombre: 'Sinople (verde)', color: '#2b6531', tipo: 'esmalte' },
  sable: { nombre: 'Sable (negro)', color: '#191715', tipo: 'esmalte' },
  purpura: { nombre: 'Púrpura', color: '#5f2a59', tipo: 'esmalte' },
  armino: { nombre: 'Armiño', color: '#ece8dc', tipo: 'forro' },
  veros: { nombre: 'Veros', color: '#2a4a94', tipo: 'forro' },
};

export const PARTICIONES: Record<Particion, string> = {
  pleno: 'Pleno', partido: 'Partido', cortado: 'Cortado', tronchado: 'Tronchado', tajado: 'Tajado', cuartelado: 'Cuartelado', jironado: 'Jironado',
};
export const PIEZAS: Record<PiezaHonorable, string> = {
  ninguna: 'Ninguna', jefe: 'Jefe', faja: 'Faja', palo: 'Palo', banda: 'Banda', barra: 'Barra', cruz: 'Cruz', sotuer: 'Sotuer', cheuron: 'Cheurón', bordura: 'Bordura', campana: 'Campaña',
};

// ---------------------------------------------------------------------------------------------
// Figuras: siluetas en una caja de 100 × 100. Las simétricas se definen por la mitad y se reflejan.

const r = (n: number) => Math.round(n * 10) / 10;

/** Polígono simétrico respecto a x = 50: se dan los puntos de la mitad izquierda, de arriba abajo. */
function simetrico(mitad: [number, number][]): string {
  const ida = mitad.map(([x, y]) => `${r(x)},${r(y)}`);
  const vuelta = [...mitad].reverse().map(([x, y]) => `${r(100 - x)},${r(y)}`);
  return `M${ida.join('L')}L${vuelta.join('L')}Z`;
}

function estrella(puntas: number, rExt: number, rInt: number, cx = 50, cy = 50, giro = -Math.PI / 2): string {
  const p: string[] = [];
  for (let i = 0; i < puntas * 2; i++) {
    const a = giro + (i * Math.PI) / puntas;
    const rr = i % 2 ? rInt : rExt;
    p.push(`${r(cx + Math.cos(a) * rr)},${r(cy + Math.sin(a) * rr)}`);
  }
  return `M${p.join('L')}Z`;
}

function circulo(cx: number, cy: number, rr: number): string {
  return `M${r(cx - rr)},${cy}a${rr},${rr} 0 1,0 ${r(rr * 2)},0a${rr},${rr} 0 1,0 ${r(-rr * 2)},0Z`;
}

function sol(): string {
  // Disco con 16 rayos alternos rectos y ondulados (aquí, rectos y cortos).
  let d = circulo(50, 50, 20);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const l = i % 2 ? 38 : 46;
    const w = 0.11;
    const p = [[a - w, 22], [a, l], [a + w, 22]].map(([an, rr]) => `${r(50 + Math.cos(an!) * rr!)},${r(50 + Math.sin(an!) * rr!)}`);
    d += `M${p.join('L')}Z`;
  }
  return d;
}

function rosa(): string {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    d += circulo(50 + Math.cos(a) * 18, 50 + Math.sin(a) * 18, 17);
  }
  return d + circulo(50, 50, 9);
}

function venera(): string {
  // Concha de vieira: abanico de costillas y orejetas.
  const p: string[] = ['50,88'];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (1.08 + (i / 12) * 0.84);
    const rr = i % 2 ? 40 : 44;
    p.push(`${r(50 + Math.cos(a) * rr)},${r(84 + Math.sin(a) * rr * 1.05)}`);
  }
  return `M${p.join('L')}ZM34,80L22,92L40,92ZM66,80L78,92L60,92Z`;
}

export const FIGURAS: Record<string, { nombre: string; d: string }> = {
  sol: { nombre: 'Sol', d: sol() },
  lobo: {
    nombre: 'Lobo (cabeza)',
    d: 'M18,30L30,8L40,26L60,26L70,8L82,30L84,50L74,66L62,74L58,92L50,96L42,92L38,74L26,66L16,50Z',
  },
  torre: { nombre: 'Torre', d: 'M28,92L32,34L24,34L24,14L33,14L33,22L42,22L42,14L58,14L58,22L67,22L67,14L76,14L76,34L68,34L72,92ZM44,92L44,72Q50,62 56,72L56,92Z' },
  ciervo: {
    nombre: 'Ciervo (cabeza)',
    d: simetrico([[46, 44], [34, 34], [22, 30], [14, 16], [22, 22], [24, 10], [28, 24], [34, 26], [32, 12], [38, 28], [44, 36], [44, 46], [40, 56], [44, 80], [48, 92]]),
  },
  leon: {
    nombre: 'León (cabeza)',
    d: 'M50,10L60,16L72,12L76,24L88,30L82,42L90,54L80,62L80,76L66,84L58,94L50,88L42,94L34,84L20,76L20,62L10,54L18,42L12,30L24,24L28,12L40,16Z',
  },
  aguila: {
    nombre: 'Águila',
    d: simetrico([[48, 12], [42, 16], [44, 24], [40, 30], [30, 22], [20, 20], [8, 26], [16, 30], [6, 38], [18, 40], [8, 48], [22, 48], [30, 46], [38, 50], [36, 64], [26, 74], [34, 74], [30, 86], [40, 78], [44, 90], [48, 80]]),
  },
  flor_de_lis: {
    nombre: 'Flor de lis',
    d: 'M50,6C58,20 62,32 56,52L70,48C66,36 72,26 84,28C94,30 94,46 84,52C80,46 76,48 74,54L62,60L66,66L58,66L56,92L44,92L42,66L34,66L38,60L26,54C24,48 20,46 16,52C6,46 6,30 16,28C28,26 34,36 30,48L44,52C38,32 42,20 50,6Z',
  },
  estrella: { nombre: 'Estrella', d: estrella(5, 46, 19) },
  creciente: { nombre: 'Creciente', d: 'M50,8A42,42 0 1,0 50,92A34,34 0 1,1 50,8Z' },
  roel: { nombre: 'Roel', d: circulo(50, 50, 36) },
  losange: { nombre: 'Losange', d: 'M50,4L82,50L50,96L18,50Z' },
  cruz_patada: { nombre: 'Cruz patada', d: 'M40,8L60,8L54,40L92,36L92,64L54,60L60,92L40,92L46,60L8,64L8,36L46,40Z' },
  llave: { nombre: 'Llave', d: `${circulo(50, 20, 15)}${circulo(50, 20, 7)}M46,34L54,34L54,74L66,74L66,82L54,82L54,88L64,88L64,94L46,94Z` },
  espada: { nombre: 'Espada', d: 'M47,4L53,4L54,64L49,72L46,64ZM30,64L70,64L70,70L30,70ZM46,70L54,70L54,86L46,86ZM50,84A6,6 0 1,1 49.9,84Z' },
  rosa: { nombre: 'Rosa', d: rosa() },
  castillo: { nombre: 'Castillo', d: 'M6,92L6,40L4,40L4,28L10,28L10,34L16,34L16,28L22,28L22,40L30,40L30,30L28,30L28,16L34,16L34,22L40,22L40,16L46,16L46,22L54,22L54,16L60,16L60,22L66,22L66,16L72,16L72,30L70,30L70,40L78,40L78,28L84,28L84,34L90,34L90,28L96,28L96,40L94,40L94,92ZM42,92L42,70Q50,58 58,70L58,92Z' },
  corona: { nombre: 'Corona', d: 'M12,70L8,30L28,50L36,22L50,44L64,22L72,50L92,30L88,70ZM12,76L88,76L88,88L12,88Z' },
  ancla: { nombre: 'Ancla', d: `${circulo(50, 14, 8)}M46,22L54,22L54,30L68,30L68,36L54,36L54,84C64,82 74,74 78,62L72,60L86,52L88,68L82,66C76,82 64,92 50,94C36,92 24,82 18,66L12,68L14,52L28,60L22,62C26,74 36,82 46,84L46,36L32,36L32,30L46,30Z` },
  arbol: { nombre: 'Árbol', d: `${circulo(50, 36, 30)}M44,62L56,62L58,88L70,94L30,94L42,88Z` },
  venera: { nombre: 'Venera', d: venera() },
};

// ---------------------------------------------------------------------------------------------
// Formas del soporte

export type Forma = 'escudo' | 'rectangulo' | 'estandarte';
export const ALTO: Record<Forma, number> = { escudo: 120, rectangulo: 100, estandarte: 150 };
const CONTORNO: Record<Forma, string> = {
  escudo: 'M4,4H96V52C96,86 72,106 50,116C28,106 4,86 4,52Z',
  rectangulo: 'M0,0H100V100H0Z',
  estandarte: 'M0,0H100V128L50,150L0,128Z',
};

function color(t: Tintura): string {
  return TINTURAS[t].color;
}

/** Relleno con su patrón para los forros (armiño: motas negras sobre blanco; veros: campanas azules y blancas). */
function relleno(t: Tintura, id: string): { def: string; fill: string } {
  if (t === 'armino') {
    const mota = 'M6,2 L7.5,9 L6,8 L4.5,9 Z M3,4 h6 v1 h-6 Z';
    return {
      def: `<pattern id="${id}" width="14" height="16" patternUnits="userSpaceOnUse"><rect width="14" height="16" fill="${color('armino')}"/><path d="${mota}" fill="#151413"/><path d="${mota}" transform="translate(7 8)" fill="#151413"/></pattern>`,
      fill: `url(#${id})`,
    };
  }
  if (t === 'veros') {
    return {
      def: `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${color('plata')}"/><path d="M0,8 L2,2 L6,0 L10,0 L14,2 L16,8 Z M-8,16 L-6,10 L-2,8 L2,8 L6,10 L8,16 Z M8,16 L10,10 L14,8 L18,8 L22,10 L24,16 Z" fill="${color('veros')}"/></pattern>`,
      fill: `url(#${id})`,
    };
  }
  return { def: '', fill: color(t) };
}

function rectanguloParticion(p: Particion, alto: number): string {
  const w = 100, h = alto, mx = 50, my = alto * 0.45;
  switch (p) {
    case 'partido': return `M${mx},0H${w}V${h}H${mx}Z`;
    case 'cortado': return `M0,${my}H${w}V${h}H0Z`;
    case 'tronchado': return `M0,0L${w},${h}H0Z`;
    case 'tajado': return `M${w},0L0,${h}H${w}Z`;
    case 'cuartelado': return `M${mx},0H${w}V${my}H${mx}ZM0,${my}H${mx}V${h}H0Z`;
    case 'jironado': {
      // Ocho jirones alternos desde el centro.
      let d = '';
      const cx = 50, cy = my, R = 200;
      for (let i = 0; i < 8; i += 2) {
        const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
        d += `M${cx},${cy}L${r(cx + Math.cos(a0) * R)},${r(cy + Math.sin(a0) * R)}L${r(cx + Math.cos(a1) * R)},${r(cy + Math.sin(a1) * R)}Z`;
      }
      return d;
    }
    default: return '';
  }
}

function caminoPieza(p: PiezaHonorable, alto: number): string {
  const h = alto, my = alto * 0.45, k = 20; // ancho de banda: un quinto del escudo
  switch (p) {
    case 'jefe': return `M0,0H100V${r(h * 0.28)}H0Z`;
    case 'faja': return `M0,${r(my - k / 2)}H100V${r(my + k / 2)}H0Z`;
    case 'palo': return `M${50 - k / 2},0H${50 + k / 2}V${h}H${50 - k / 2}Z`;
    case 'banda': return `M0,${-k * 0.7}L${k * 0.7},0L100,${h - k * 0.7}V${h + k * 0.7}L${100 - k * 0.7},${h}L0,${k * 0.7}Z`;
    case 'barra': return `M100,${-k * 0.7}L${100 - k * 0.7},0L0,${h - k * 0.7}V${h + k * 0.7}L${k * 0.7},${h}L100,${k * 0.7}Z`;
    case 'cruz': return `M${50 - k / 2},0H${50 + k / 2}V${my - k / 2}H100V${my + k / 2}H${50 + k / 2}V${h}H${50 - k / 2}V${my + k / 2}H0V${my - k / 2}H${50 - k / 2}Z`;
    case 'sotuer': return `M0,${-k * 0.6}L50,${my - k * 0.85}L100,${-k * 0.6}V${k * 0.6}L${50 + k * 0.85},${my}L100,${h - k * 0.6}V${h + k}L50,${my + k * 0.85}L0,${h + k}V${h - k * 0.6}L${50 - k * 0.85},${my}L0,${k * 0.6}Z`;
    case 'cheuron': return `M0,${r(h * 0.78)}L50,${r(my - 6)}L100,${r(h * 0.78)}V${r(h * 0.78 + k)}L50,${r(my - 6 + k)}L0,${r(h * 0.78 + k)}Z`;
    case 'campana': return `M0,${r(h * 0.74)}H100V${h}H0Z`;
    default: return '';
  }
}

/** Posiciones de la figura: una en el centro, tres (2 y 1) o una en el jefe. */
function posicionesFigura(b: Blason, alto: number): { x: number; y: number; s: number }[] {
  const conJefe = b.pieza === 'jefe';
  const cy = conJefe ? alto * 0.56 : alto * 0.44;
  if (b.disposicion === 'tres') return [{ x: 30, y: cy - 14, s: 0.3 }, { x: 70, y: cy - 14, s: 0.3 }, { x: 50, y: cy + 16, s: 0.3 }];
  if (b.disposicion === 'jefe') return [{ x: 50, y: alto * 0.15, s: 0.2 }];
  const s = b.pieza === 'ninguna' || b.pieza === 'bordura' ? 0.62 : b.pieza === 'campana' ? 0.5 : 0.42;
  return [{ x: 50, y: cy, s }];
}

/** SVG completo del blasón. `forma` decide el contorno (escudo, sobreveste rectangular o estandarte). */
export function blasonASvg(b: Blason, forma: Forma = 'escudo', px = 512): string {
  const alto = ALTO[forma];
  const defs: string[] = [];
  const capas: string[] = [];
  const f1 = relleno(b.campo, 'f1');
  defs.push(f1.def);
  capas.push(`<rect x="-10" y="-10" width="120" height="${alto + 20}" fill="${f1.fill}"/>`);
  if (b.particion !== 'pleno') {
    const f2 = relleno(b.campo2, 'f2');
    defs.push(f2.def);
    capas.push(`<path d="${rectanguloParticion(b.particion, alto)}" fill="${f2.fill}"/>`);
  }
  if (b.pieza !== 'ninguna') {
    const fp = relleno(b.piezaTintura, 'fp');
    defs.push(fp.def);
    if (b.pieza === 'bordura') capas.push(`<path d="${CONTORNO[forma]}" fill="none" stroke="${fp.fill}" stroke-width="18"/>`);
    else capas.push(`<path d="${caminoPieza(b.pieza, alto)}" fill="${fp.fill}"/>`);
  }
  if (b.figura && FIGURAS[b.figura]) {
    const ff = relleno(b.figuraTintura, 'ff');
    defs.push(ff.def);
    for (const p of posicionesFigura(b, alto)) {
      // Perfil oscuro fino, como el trazo de un pintor de escudos.
      capas.push(`<path d="${FIGURAS[b.figura]!.d}" transform="translate(${r(p.x - 50 * p.s)} ${r(p.y - 50 * p.s)}) scale(${p.s})" fill="${ff.fill}" fill-rule="evenodd" stroke="#120f0c" stroke-width="${r(1.6 / p.s)}" stroke-linejoin="round"/>`);
    }
  }
  const hPx = Math.round((px * alto) / 100);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${hPx}" viewBox="0 0 100 ${alto}"><defs>${defs.join('')}<clipPath id="contorno"><path d="${CONTORNO[forma]}"/></clipPath></defs><g clip-path="url(#contorno)">${capas.join('')}</g><path d="${CONTORNO[forma]}" fill="none" stroke="#120f0c" stroke-width="1.2"/></svg>`;
}

/** Contorno del soporte (para recortes y para el pintado envejecido). */
export function contorno(forma: Forma): string {
  return CONTORNO[forma];
}

// ---------------------------------------------------------------------------------------------
// Regla de tinturas ("modo heraldista")

const tipo = (t: Tintura) => TINTURAS[t].tipo;
/** Avisos si se rompe la regla de tinturas: ni color sobre color ni metal sobre metal (los forros valen con todo). */
export function reglaDeTinturas(b: Blason): string[] {
  const avisos: string[] = [];
  const choca = (a: Tintura, sobre: Tintura) => tipo(a) !== 'forro' && tipo(sobre) !== 'forro' && tipo(a) === tipo(sobre);
  const fondo = b.campo;
  const fondoMixto = b.particion !== 'pleno';
  if (b.pieza !== 'ninguna' && b.pieza !== 'bordura' && !fondoMixto && choca(b.piezaTintura, fondo)) {
    avisos.push(`${PIEZAS[b.pieza]} de ${TINTURAS[b.piezaTintura].nombre.toLowerCase()} sobre ${TINTURAS[fondo].nombre.toLowerCase()}: ${tipo(fondo) === 'metal' ? 'metal sobre metal' : 'color sobre color'}`);
  }
  if (b.figura) {
    // La figura descansa sobre la pieza si es una pieza central (cruz, palo, faja), si no sobre el campo.
    const sobrePieza = b.disposicion === 'centro' && ['cruz', 'palo', 'faja', 'sotuer'].includes(b.pieza);
    const debajo = sobrePieza ? b.piezaTintura : b.disposicion === 'jefe' && b.pieza === 'jefe' ? b.piezaTintura : fondo;
    if ((sobrePieza || !fondoMixto || b.disposicion === 'jefe') && choca(b.figuraTintura, debajo)) {
      avisos.push(`${FIGURAS[b.figura]?.nombre ?? b.figura} de ${TINTURAS[b.figuraTintura].nombre.toLowerCase()} sobre ${TINTURAS[debajo].nombre.toLowerCase()}: ${tipo(debajo) === 'metal' ? 'metal sobre metal' : 'color sobre color'}`);
    }
  }
  return avisos;
}

/** Blasonado en palabras (a la manera española, simplificado). */
export function blasonar(b: Blason): string {
  const t = (x: Tintura) => TINTURAS[x].nombre.split(' ')[0]!.toLowerCase();
  let s = b.particion === 'pleno' ? `De ${t(b.campo)}` : `${PARTICIONES[b.particion]} de ${t(b.campo)} y ${t(b.campo2)}`;
  if (b.pieza !== 'ninguna') s += `, ${PIEZAS[b.pieza].toLowerCase()} de ${t(b.piezaTintura)}`;
  if (b.figura) {
    const n = FIGURAS[b.figura]?.nombre.toLowerCase() ?? b.figura;
    s += b.disposicion === 'tres' ? `, tres ${n} de ${t(b.figuraTintura)}` : `, ${b.disposicion === 'jefe' ? 'en jefe ' : ''}${n} de ${t(b.figuraTintura)}`;
  }
  return s + '.';
}

// ---------------------------------------------------------------------------------------------
// Las cuatro casas de Varcastro (sección 7)

export interface Casa { nombre: string; lema: string; blason: Blason; colorTela: [number, number, number] }

const base = (o: Partial<Blason>): Blason => ({ campo: 'gules', particion: 'pleno', campo2: 'oro', pieza: 'ninguna', piezaTintura: 'oro', figura: null, figuraTintura: 'oro', disposicion: 'centro', ...o });

export const CASAS: Record<'ardemar' | 'brenhal' | 'torrenegra' | 'verdalia', Casa> = {
  ardemar: { nombre: 'Ardemar', lema: 'Ardo y no me consumo', blason: base({ campo: 'gules', figura: 'sol', figuraTintura: 'oro', pieza: 'bordura', piezaTintura: 'oro' }), colorTela: [0.42, 0.05, 0.035] },
  brenhal: { nombre: 'Brenhal', lema: 'Ni frío ni miedo', blason: base({ campo: 'azur', figura: 'lobo', figuraTintura: 'plata', pieza: 'jefe', piezaTintura: 'plata' }), colorTela: [0.06, 0.12, 0.34] },
  torrenegra: { nombre: 'Torrenegra', lema: 'Firme como la piedra', blason: base({ campo: 'sable', figura: 'torre', figuraTintura: 'oro', particion: 'pleno' }), colorTela: [0.035, 0.032, 0.03] },
  verdalia: { nombre: 'Verdalia', lema: 'Veloz y leal', blason: base({ campo: 'sinople', figura: 'ciervo', figuraTintura: 'plata', pieza: 'campana', piezaTintura: 'plata' }), colorTela: [0.07, 0.22, 0.08] },
};

export function blasonPorDefecto(): Blason {
  return structuredClone(CASAS.ardemar.blason);
}
