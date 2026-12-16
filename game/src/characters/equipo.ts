import piezasJson from '../data/piezas.json';
import reglasJson from '../data/reglas.json';
import type { Armadura, Hueco, Proteccion } from '../combat/datos.ts';
import type { Zona } from '../core/comandos.ts';
import type { Proporciones } from './cuerpo.ts';
import { CASAS, type Blason } from '../heraldica/heraldica.ts';
import { calcularDanio } from '../combat/danio.ts';
import { factorPeso } from '../combat/estamina.ts';

/**
 * Equipo de un caballero (F5, sección 7): 16 ranuras, cada pieza con su ficha de datos, reglas de
 * compatibilidad, datos honestos para el jugador y la armadura que usa la simulación del combate.
 * Todo es lógica pura (sin Three.js): se prueba en Node.
 */

export type Ranura =
  | 'yelmo' | 'visera' | 'cuello' | 'torsoAcolchado' | 'torsoMalla' | 'torsoPlacas' | 'hombros' | 'brazos'
  | 'manos' | 'cintura' | 'muslos' | 'rodillas' | 'espinillas' | 'pies' | 'sobreveste' | 'capa';

export interface FichaPieza {
  nombre: string;
  ranura: Ranura;
  epoca: string;
  proteccion: Partial<Record<Zona, Proteccion>>;
  peso: number;
  ruido: number;
  vision?: number;
  visionConVisera?: number;
  grosor?: number;
  largo?: number;
  mangas?: 'codo' | 'muneca';
  placas?: boolean;
  oculta?: string[];
  requiere?: Partial<Record<Ranura, string[]>>;
  incompatible?: Partial<Record<Ranura, string[]>>;
}

export const NOMBRES_RANURAS = piezasJson.ranuras as Record<Ranura, string>;
export const RANURAS = Object.keys(NOMBRES_RANURAS) as Ranura[];
export const PIEZAS = piezasJson.piezas as Record<string, FichaPieza>;
export function piezasDe(r: Ranura): string[] {
  return Object.keys(PIEZAS).filter((k) => PIEZAS[k]!.ranura === r);
}

export type Equipo = Record<Ranura, string>;
export type Acabado = 'blanco' | 'satinado' | 'cepillado' | 'ennegrecido' | 'pavonado' | 'campana';
export type Tinte = 'garanza' | 'grana' | 'glasto' | 'gualda' | 'verde' | 'agallas' | 'pardo' | 'lino';
export type Adorno = 'laton' | 'dorado' | 'cobre';
export type Escudo = 'ninguno' | 'cometa' | 'heater' | 'broquel';

export const ACABADOS: Record<Acabado, { nombre: string; color: [number, number, number]; pulido: number; rayado: number; martillado: number; iridiscencia?: number }> = {
  blanco: { nombre: 'En blanco (pulido espejo)', color: [0.6, 0.6, 0.62], pulido: 0.97, rayado: 0.08, martillado: 0.12 },
  satinado: { nombre: 'Satinado', color: [0.55, 0.55, 0.57], pulido: 0.62, rayado: 0.4, martillado: 0.25 },
  cepillado: { nombre: 'Cepillado', color: [0.52, 0.52, 0.54], pulido: 0.55, rayado: 0.95, martillado: 0.25 },
  ennegrecido: { nombre: 'Ennegrecido', color: [0.06, 0.06, 0.065], pulido: 0.42, rayado: 0.3, martillado: 0.55 },
  pavonado: { nombre: 'Pavonado azul', color: [0.07, 0.1, 0.22], pulido: 0.8, rayado: 0.15, martillado: 0.15, iridiscencia: 0.55 },
  campana: { nombre: 'De campaña (opaco)', color: [0.42, 0.42, 0.43], pulido: 0.25, rayado: 0.6, martillado: 0.65 },
};
export const TINTES: Record<Tinte, { nombre: string; color: [number, number, number] }> = {
  garanza: { nombre: 'Garanza (rojo)', color: [0.42, 0.06, 0.04] },
  grana: { nombre: 'Grana (carmesí)', color: [0.38, 0.015, 0.06] },
  glasto: { nombre: 'Glasto (azul)', color: [0.06, 0.12, 0.34] },
  gualda: { nombre: 'Gualda (amarillo)', color: [0.55, 0.42, 0.08] },
  verde: { nombre: 'Gualda y glasto (verde)', color: [0.07, 0.22, 0.08] },
  agallas: { nombre: 'Agallas (negro)', color: [0.035, 0.032, 0.03] },
  pardo: { nombre: 'Lana parda sin teñir', color: [0.22, 0.16, 0.1] },
  lino: { nombre: 'Lino crudo', color: [0.55, 0.5, 0.4] },
};
export const ADORNOS: Record<Adorno, { nombre: string; color: [number, number, number] }> = {
  laton: { nombre: 'Latón', color: [0.8, 0.46, 0.13] },
  dorado: { nombre: 'Dorado', color: [1.0, 0.72, 0.29] },
  cobre: { nombre: 'Cobre', color: [0.85, 0.38, 0.22] },
};
/** El desgaste de la armadura en palabras (control deslizante de 0 a 1). */
export function nombreDesgaste(d: number): string {
  return d < 0.15 ? 'Nuevo' : d < 0.45 ? 'De campaña' : d < 0.75 ? 'Veterano' : 'Herrumbroso';
}

export interface Rostro {
  base: number; // 0–11
  mandibula: number; // -1 … 1
  nariz: number;
  cejas: number;
  piel: number; // 0 claro … 1 oscuro
  edad: number; // 0 joven … 1 anciano
  cicatriz: 'ninguna' | 'mejilla' | 'ceja' | 'labio';
  pelo: 'rapado' | 'corto' | 'largo' | 'tonsura';
  colorPelo: 'negro' | 'castano' | 'rubio' | 'pelirrojo' | 'canoso';
  barba: 'ninguna' | 'perilla' | 'corta' | 'larga';
}

export interface DefinicionCaballero {
  version: 1;
  id: string;
  nombre: string;
  equipo: Equipo;
  acabados: { acero: Acabado; adorno: Adorno; desgaste: number; tela: Tinte; tela2: Tinte; cuero: 'natural' | 'tenido' | 'negro'; viseraBajada: boolean };
  heraldica: Blason;
  escudo: Escudo;
  cuerpo: Proporciones;
  rostro: Rostro;
  /** Armas (F6): la principal, la secundaria y la hechura de la hoja (Armería). Si falta, espada larga. */
  arma?: ArmaCaballero;
}

export interface ArmaCaballero {
  principal: string;
  secundaria: string | null;
  hoja?: string;
  guarda?: string;
  pomo?: string;
  adornosLaton?: boolean;
  variante?: string;
}
const ARMAS_VALIDAS = ['espada_armas', 'espada_larga', 'hacha_armas', 'maza', 'martillo', 'lanza', 'alabarda', 'daga_rondel'];
const HOJAS_VALIDAS = ['X', 'XII', 'XIV', 'XV', 'XVIIIa', 'rondel'];
const GUARDAS_VALIDAS = ['recta', 'curva', 'anillo', 'rondel'];
const POMOS_VALIDOS = ['disco', 'rueda', 'pera', 'escudete', 'rondel'];

/** Arma del caballero, validada (o la espada larga si no trae ninguna). */
export function armaDe(d: Pick<DefinicionCaballero, 'arma'>): ArmaCaballero {
  const a = d.arma;
  const principal = a && ARMAS_VALIDAS.includes(a.principal) ? a.principal : 'espada_larga';
  const de = <T extends string>(v: unknown, lista: string[]) => (typeof v === 'string' && lista.includes(v) ? (v as T) : undefined);
  return {
    principal,
    secundaria: a?.secundaria === 'daga_rondel' && principal !== 'daga_rondel' ? 'daga_rondel' : null,
    hoja: de(a?.hoja, HOJAS_VALIDAS), guarda: de(a?.guarda, GUARDAS_VALIDAS), pomo: de(a?.pomo, POMOS_VALIDOS),
    adornosLaton: !!a?.adornosLaton,
    variante: principal === 'hacha_armas' && a?.variante === 'hacha' ? 'hacha' : undefined,
  };
}

export const ROSTRO_BASE: Rostro = { base: 0, mandibula: 0, nariz: 0, cejas: 0, piel: 0.3, edad: 0.3, cicatriz: 'ninguna', pelo: 'corto', colorPelo: 'castano', barba: 'corta' };

const equipoVacio = (): Equipo => ({
  yelmo: 'yelmo_ninguno', visera: 'visera_ninguna', cuello: 'cuello_ninguno', torsoAcolchado: 'camisa', torsoMalla: 'malla_ninguna', torsoPlacas: 'placas_ninguna',
  hombros: 'hombros_ninguno', brazos: 'brazos_ninguno', manos: 'guantes', cintura: 'cinturon', muslos: 'calzas', rodillas: 'rodillas_ninguna',
  espinillas: 'espinillas_ninguna', pies: 'zapatos', sobreveste: 'sobreveste_ninguna', capa: 'capa_ninguna',
});

function def(id: string, nombre: string, equipo: Partial<Equipo>, extra: Partial<Omit<DefinicionCaballero, 'equipo'>> = {}): DefinicionCaballero {
  return {
    version: 1, id, nombre,
    equipo: { ...equipoVacio(), ...equipo },
    acabados: { acero: 'satinado', adorno: 'laton', desgaste: 0.35, tela: 'garanza', tela2: 'gualda', cuero: 'natural', viseraBajada: true, ...(extra.acabados ?? {}) },
    heraldica: structuredClone(extra.heraldica ?? CASAS.ardemar.blason),
    escudo: extra.escudo ?? 'ninguno',
    cuerpo: { altura: 1.78, complexion: 1, tipo: 'masculino', ...(extra.cuerpo ?? {}) },
    rostro: { ...ROSTRO_BASE, ...(extra.rostro ?? {}) },
  };
}

/** Caballeros prediseñados (sección 7) con las piezas que ya existen. */
export const PREDISENADOS: Record<string, DefinicionCaballero> = {
  normando: def('normando', 'El Normando', {
    yelmo: 'nasal', cuello: 'almofar', torsoAcolchado: 'gambeson', torsoMalla: 'loriga', muslos: 'calzas_malla', pies: 'zapatos',
  }, { acabados: { acero: 'campana', adorno: 'laton', desgaste: 0.5, tela: 'pardo', tela2: 'garanza', cuero: 'natural', viseraBajada: true }, heraldica: CASAS.verdalia.blason, escudo: 'cometa', rostro: { ...ROSTRO_BASE, base: 3, barba: 'larga', pelo: 'corto', colorPelo: 'rubio' } }),
  brigantina: def('brigantina', 'El de la Brigantina', {
    yelmo: 'bacinete', visera: 'visera_perro', cuello: 'camal', torsoAcolchado: 'gambeson', torsoMalla: 'camisote', torsoPlacas: 'brigantina', hombros: 'hombreras',
    brazos: 'brazales', manos: 'guanteletes', cintura: 'cinturon', muslos: 'quijotes', rodillas: 'rodilleras', espinillas: 'grebas', pies: 'botas',
  }, { acabados: { acero: 'satinado', adorno: 'dorado', desgaste: 0.4, tela: 'grana', tela2: 'gualda', cuero: 'tenido', viseraBajada: true }, heraldica: CASAS.ardemar.blason, escudo: 'heater' }),
  milanes: def('milanes', 'El Milanés', {
    yelmo: 'almete', visera: 'penacho', cuello: 'gorjal', torsoAcolchado: 'jubon', torsoMalla: 'camisote', torsoPlacas: 'peto', hombros: 'guardabrazos', brazos: 'brazales',
    manos: 'manoplas', cintura: 'escarcelas', muslos: 'quijotes', rodillas: 'rodilleras', espinillas: 'grebas', pies: 'escarpes',
  }, { acabados: { acero: 'blanco', adorno: 'laton', desgaste: 0.1, tela: 'glasto', tela2: 'lino', cuero: 'negro', viseraBajada: true }, heraldica: CASAS.brenhal.blason }),
  gotico: def('gotico', 'El Gótico', {
    yelmo: 'almete', cuello: 'gorjal', torsoAcolchado: 'jubon', torsoMalla: 'camisote', torsoPlacas: 'peto', hombros: 'hombreras', brazos: 'brazales',
    manos: 'guanteletes', cintura: 'faldar', muslos: 'quijotes', rodillas: 'rodilleras', espinillas: 'grebas', pies: 'escarpes_goticos',
  }, { acabados: { acero: 'cepillado', adorno: 'cobre', desgaste: 0.25, tela: 'agallas', tela2: 'gualda', cuero: 'negro', viseraBajada: true }, heraldica: CASAS.torrenegra.blason }),
  campeon: def('campeon', 'El Campeón de Varcastro', {
    yelmo: 'bacinete', visera: 'visera_perro', cuello: 'gorjal', torsoAcolchado: 'jubon', torsoMalla: 'camisote', torsoPlacas: 'peto', hombros: 'guardabrazos', brazos: 'brazales',
    manos: 'guanteletes', cintura: 'escarcelas', muslos: 'quijotes', rodillas: 'rodilleras', espinillas: 'grebas', pies: 'escarpes', capa: 'manto',
  }, {
    acabados: { acero: 'pavonado', adorno: 'dorado', desgaste: 0.0, tela: 'grana', tela2: 'gualda', cuero: 'tenido', viseraBajada: true },
    heraldica: { campo: 'purpura', particion: 'pleno', campo2: 'oro', pieza: 'bordura', piezaTintura: 'oro', figura: 'corona', figuraTintura: 'oro', disposicion: 'centro' },
  }),
  escudero: def('escudero', 'El Escudero', {
    yelmo: 'capelina', cuello: 'almofar', torsoAcolchado: 'gambeson', torsoMalla: 'camisote', manos: 'guantes', muslos: 'calzas', rodillas: 'rodilleras', pies: 'botas', sobreveste: 'sobreveste_corta',
  }, { acabados: { acero: 'campana', adorno: 'laton', desgaste: 0.7, tela: 'pardo', tela2: 'lino', cuero: 'natural', viseraBajada: false }, heraldica: CASAS.torrenegra.blason, escudo: 'broquel', rostro: { ...ROSTRO_BASE, base: 7, edad: 0.1, barba: 'ninguna', pelo: 'corto', colorPelo: 'castano' } }),
  sin_yelmo: def('sin_yelmo', 'Caballero en gambesón', {
    torsoAcolchado: 'gambeson', muslos: 'calzas', pies: 'botas', sobreveste: 'sobreveste',
  }, { acabados: { acero: 'satinado', adorno: 'laton', desgaste: 0.3, tela: 'glasto', tela2: 'lino', cuero: 'natural', viseraBajada: false }, heraldica: CASAS.brenhal.blason, escudo: 'cometa', rostro: { ...ROSTRO_BASE, base: 5, cicatriz: 'mejilla', colorPelo: 'negro', barba: 'perilla' } }),
};

/** Armaduras del prototipo (F1–F3) → prediseñado equivalente, para no romper opciones guardadas. */
export function definicionDeClave(clave: string): DefinicionCaballero {
  if (PREDISENADOS[clave]) return structuredClone(PREDISENADOS[clave]!);
  if (clave.includes('placas')) return structuredClone(PREDISENADOS.brigantina!);
  if (clave.includes('malla')) return structuredClone(PREDISENADOS.normando!);
  if (clave === 'sin_armadura') return structuredClone(def('sin_armadura', 'Sin armadura', {}));
  return structuredClone(PREDISENADOS.sin_yelmo!);
}

// ---------------------------------------------------------------------------------------------
// Reglas de compatibilidad

export interface Correccion { ranura: Ranura; antes: string; despues: string; motivo: string }

function cumple(e: Equipo, ficha: FichaPieza): string | null {
  for (const [r, lista] of Object.entries(ficha.requiere ?? {}) as [Ranura, string[]][]) {
    if (!lista.includes(e[r])) return `necesita ${lista.map((p) => PIEZAS[p]?.nombre.toLowerCase() ?? p).join(' o ')}`;
  }
  for (const [r, lista] of Object.entries(ficha.incompatible ?? {}) as [Ranura, string[]][]) {
    if (lista.includes(e[r])) return `no cabe con ${PIEZAS[e[r]]?.nombre.toLowerCase() ?? e[r]}`;
  }
  return null;
}

const llevaPlacas = (e: Equipo) => RANURAS.some((r) => PIEZAS[e[r]]?.placas && ['torsoPlacas', 'brazos', 'muslos', 'espinillas', 'hombros'].includes(r));

/**
 * Aplica las reglas de la sección 7 y devuelve el equipo corregido con lo que se cambió y por qué:
 * - Las placas exigen una capa acolchada debajo (si llevas camisa, se cambia por un jubón).
 * - El almete exige un gorjal.
 * - La sobreveste larga pasa sola a la corta con escarcelas grandes.
 * - Cada pieza con requisitos (visera, camal, faldar…) se quita si falta lo que necesita.
 * `fija` es la ranura que acaba de elegir el jugador: se respeta y se ajusta lo demás.
 */
export function validarEquipo(entrada: Equipo, fija?: Ranura): { equipo: Equipo; correcciones: Correccion[] } {
  const e = { ...entrada };
  const correcciones: Correccion[] = [];
  const cambiar = (r: Ranura, despues: string, motivo: string) => {
    if (e[r] === despues) return;
    correcciones.push({ ranura: r, antes: e[r], despues, motivo });
    e[r] = despues;
  };
  for (const r of RANURAS) if (!PIEZAS[e[r]] || PIEZAS[e[r]]!.ranura !== r) cambiar(r, equipoVacio()[r], 'pieza desconocida');
  if (e.yelmo === 'almete' && e.cuello !== 'gorjal') {
    if (fija === 'cuello') cambiar('yelmo', 'bacinete', 'el almete exige un gorjal');
    else cambiar('cuello', 'gorjal', 'el almete exige un gorjal');
  }
  if (llevaPlacas(e) && e.torsoAcolchado === 'camisa') cambiar('torsoAcolchado', 'jubon', 'las placas exigen una capa acolchada debajo');
  if (e.cintura === 'escarcelas' && e.sobreveste === 'sobreveste') cambiar('sobreveste', 'sobreveste_corta', 'la sobreveste larga no cabe sobre las escarcelas');
  // Requisitos e incompatibilidades de cada pieza: si la elegida acaba de ponerse, se ajusta la otra
  // ranura cuando se puede; si no, se quita la pieza que no cumple.
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    for (const r of RANURAS) {
      const ficha = PIEZAS[e[r]]!;
      const fallo = cumple(e, ficha);
      if (!fallo) continue;
      if (r === fija) {
        // Se intenta satisfacer el requisito cambiando la otra ranura.
        const [rr, lista] = (Object.entries(ficha.requiere ?? {}) as [Ranura, string[]][]).find(([x, l]) => !l.includes(e[x])) ?? [];
        if (rr && lista) { cambiar(rr, lista[0]!, `${ficha.nombre.toLowerCase()} ${fallo}`); continue; }
        const [ri] = (Object.entries(ficha.incompatible ?? {}) as [Ranura, string[]][]).find(([x, l]) => l.includes(e[x])) ?? [];
        if (ri) { cambiar(ri, equipoVacio()[ri], `${ficha.nombre.toLowerCase()} ${fallo}`); continue; }
      }
      cambiar(r, equipoVacio()[r], `${ficha.nombre.toLowerCase()} ${fallo}`);
    }
  }
  return { equipo: e, correcciones };
}

// ---------------------------------------------------------------------------------------------
// Capas: grosores apilados (la prueba automática de "clipping")

export interface Pila { torso: number[]; brazos: number[]; piernas: number[]; nombres: Record<'torso' | 'brazos' | 'piernas', string[]> }

/**
 * Separación de cada capa respecto al cuerpo, de dentro hacia fuera. Cada capa se coloca sobre la
 * anterior (grosor acumulado): así una pieza nunca puede quedar por dentro de lo que tapa.
 */
export function pilaDeCapas(e: Equipo): Pila {
  const pila: Pila = { torso: [], brazos: [], piernas: [], nombres: { torso: [], brazos: [], piernas: [] } };
  const g = (id: string) => PIEZAS[id]?.grosor ?? 0;
  const poner = (zona: 'torso' | 'brazos' | 'piernas', id: string, extra = 0) => {
    const ant = pila[zona][pila[zona].length - 1] ?? 0;
    pila[zona].push(ant + g(id) + extra);
    pila.nombres[zona].push(id);
  };
  poner('torso', e.torsoAcolchado);
  poner('brazos', e.torsoAcolchado);
  if (e.torsoMalla !== 'malla_ninguna') { poner('torso', e.torsoMalla); poner('brazos', e.torsoMalla); }
  if (e.torsoPlacas !== 'placas_ninguna') poner('torso', e.torsoPlacas);
  if (e.brazos !== 'brazos_ninguno') poner('brazos', e.brazos);
  if (e.sobreveste !== 'sobreveste_ninguna') poner('torso', e.sobreveste, e.torsoPlacas !== 'placas_ninguna' ? 0.008 : 0);
  poner('piernas', e.muslos === 'quijotes' ? 'calzas' : e.muslos);
  if (e.muslos === 'quijotes') poner('piernas', 'quijotes');
  if (e.espinillas === 'grebas') poner('piernas', 'grebas');
  return pila;
}

/** Comprueba que las capas crecen de dentro hacia fuera (con un margen mínimo). Devuelve los choques. */
export function choquesDeCapas(e: Equipo, margen = 0.003): string[] {
  const p = pilaDeCapas(e);
  const res: string[] = [];
  for (const z of ['torso', 'brazos', 'piernas'] as const) {
    for (let i = 1; i < p[z].length; i++) if (p[z][i]! - p[z][i - 1]! < margen) res.push(`${z}: ${p.nombres[z][i]} atraviesa ${p.nombres[z][i - 1]}`);
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
// Armadura para el combate y datos para el jugador

const ORDEN: Proteccion[] = ['placas', 'malla', 'acolchado'];
const ZONAS: Zona[] = ['cabeza', 'cuello', 'torso', 'brazos', 'manos', 'piernas'];

/** Lo que usa la simulación del duelo: capas por zona (de fuera hacia dentro), huecos y peso. */
export function armaduraDeEquipo(e: Equipo, nombre = 'Personalizada'): Armadura {
  const capas: Record<Zona, Set<Proteccion>> = Object.fromEntries(ZONAS.map((z) => [z, new Set<Proteccion>()])) as Record<Zona, Set<Proteccion>>;
  let peso = 0;
  for (const r of RANURAS) {
    const f = PIEZAS[e[r]]!;
    peso += f.peso;
    for (const [z, p] of Object.entries(f.proteccion) as [Zona, Proteccion][]) capas[z].add(p);
  }
  const zonas = Object.fromEntries(ZONAS.map((z) => [z, ORDEN.filter((p) => capas[z].has(p))])) as Record<Zona, Proteccion[]>;
  // Huecos de las placas (sección 10.7): la rendija del yelmo cerrado, las axilas bajo las placas
  // del brazo o del peto, las ingles y las corvas bajo las del muslo. Solo cuentan donde hay placas.
  const huecos: Hueco[] = [];
  const cerrado = e.yelmo === 'almete' || e.yelmo === 'gran_yelmo' || (e.yelmo === 'bacinete' && e.visera === 'visera_perro');
  if (cerrado && zonas.cabeza[0] === 'placas') huecos.push('rendija');
  if (zonas.brazos[0] === 'placas' || zonas.torso[0] === 'placas') huecos.push('axila');
  if (zonas.piernas[0] === 'placas' || zonas.torso[0] === 'placas') huecos.push('ingle');
  if (zonas.piernas[0] === 'placas') huecos.push('corva');
  return { nombre, peso: Math.round(peso * 10) / 10, zonas, huecos };
}

export interface DatosJugador {
  proteccion: Record<'cabeza' | 'torso' | 'brazos' | 'piernas', number>;
  peso: number;
  movilidad: number;
  estamina: number;
  vision: number;
  ruido: number;
}

/** Factor de daño medio que deja pasar una zona (media de corte, estocada y contundente), con la fórmula del combate. */
function factorZona(a: Armadura, z: Zona): number {
  const tipos = ['corte', 'estocada', 'contundente'] as const;
  const zonaMult = (reglasJson.zonas as Record<Zona, number>)[z];
  return tipos.reduce((s, t) => s + calcularDanio(100, t, z, a).danio / 100 / zonaMult, 0) / tipos.length;
}

/** Datos simples y honestos (sección 7): protección por zona, peso, movilidad, estamina, visión y ruido. */
export function datosJugador(d: DefinicionCaballero): DatosJugador {
  const a = armaduraDeEquipo(d.equipo);
  const prot = (z: Zona) => Math.round((1 - factorZona(a, z)) * 100);
  const yelmo = PIEZAS[d.equipo.yelmo]!;
  const conVisera = d.equipo.visera === 'visera_perro' && d.acabados.viseraBajada;
  const ruido = RANURAS.reduce((s, r) => s + PIEZAS[d.equipo[r]]!.ruido, 0);
  return {
    proteccion: { cabeza: prot('cabeza'), torso: prot('torso'), brazos: Math.round((prot('brazos') * 2 + prot('manos')) / 3), piernas: prot('piernas') },
    peso: a.peso,
    // Movilidad: el peso cuenta, y las placas articuladas estorban menos que la malla larga.
    movilidad: Math.max(20, Math.round(100 - a.peso * 1.25 - (d.equipo.torsoMalla === 'loriga' ? 6 : 0))),
    // Gasto de estamina relativo (100 = sin armadura), con la fórmula de estamina.ts.
    estamina: Math.round(100 * (1 + 0.2 * factorPeso(a.peso))),
    vision: conVisera ? (yelmo.visionConVisera ?? 60) : (yelmo.vision ?? 180),
    ruido: Math.min(10, ruido),
  };
}

/** ¿Se ve la cara y el pelo? (sin yelmo o con yelmos abiertos, y sin almófar). */
export function caraVisible(e: Equipo): boolean {
  return !['gran_yelmo', 'almete'].includes(e.yelmo) && !(e.yelmo === 'bacinete' && e.visera === 'visera_perro');
}

/** Copia validada de una definición recibida de fuera (carta importada, guardado antiguo). */
export function sanearDefinicion(x: unknown): DefinicionCaballero | null {
  if (!x || typeof x !== 'object') return null;
  const d = x as Partial<DefinicionCaballero>;
  if (d.version !== 1 || typeof d.nombre !== 'string' || !d.equipo) return null;
  const base = structuredClone(PREDISENADOS.sin_yelmo!);
  const equipo = validarEquipo({ ...base.equipo, ...d.equipo }).equipo;
  const num = (v: unknown, a: number, b: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
  return {
    version: 1,
    id: typeof d.id === 'string' ? d.id.slice(0, 40) : `c${Date.now()}`,
    nombre: d.nombre.slice(0, 40),
    equipo,
    acabados: { ...base.acabados, ...(d.acabados ?? {}), desgaste: num(d.acabados?.desgaste, 0, 1, 0.3) },
    heraldica: { ...base.heraldica, ...(d.heraldica ?? {}) },
    escudo: (['ninguno', 'cometa', 'heater', 'broquel'] as const).includes(d.escudo as Escudo) ? d.escudo as Escudo : 'ninguno',
    cuerpo: {
      altura: num(d.cuerpo?.altura, 1.64, 1.92, 1.78), complexion: num(d.cuerpo?.complexion, 0.85, 1.2, 1),
      tipo: d.cuerpo?.tipo === 'femenino' ? 'femenino' : 'masculino',
    },
    rostro: { ...ROSTRO_BASE, ...(d.rostro ?? {}), base: Math.round(num(d.rostro?.base, 0, 11, 0)) },
    ...(d.arma ? { arma: armaDe(d) } : {}),
  };
}
