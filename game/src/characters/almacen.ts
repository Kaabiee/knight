import { PREDISENADOS, definicionDeClave, sanearDefinicion, type DefinicionCaballero } from './equipo.ts';

/**
 * Caballeros guardados (F5): hasta 12 en IndexedDB, en este navegador. Sin servidor: para llevarlos
 * a otro sitio está la carta PNG (carta.ts).
 */
export const MAX_GUARDADOS = 12;
const BD = 'liza-de-acero';
const ALMACEN = 'caballeros';

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const pet = indexedDB.open(BD, 1);
    pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN, { keyPath: 'id' });
    pet.onsuccess = () => ok(pet.result);
    pet.onerror = () => mal(pet.error);
  });
}

async function transaccion<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const bd = await abrir();
  return new Promise<T>((ok, mal) => {
    const tx = bd.transaction(ALMACEN, modo);
    const pet = f(tx.objectStore(ALMACEN));
    tx.oncomplete = () => { ok(pet.result); bd.close(); };
    tx.onerror = () => { mal(tx.error); bd.close(); };
  });
}

export async function listarGuardados(): Promise<DefinicionCaballero[]> {
  try {
    const todos = await transaccion('readonly', (s) => s.getAll() as IDBRequest<unknown[]>);
    return todos.map(sanearDefinicion).filter((d): d is DefinicionCaballero => !!d).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  } catch {
    return [];
  }
}

/** Guarda (o sobrescribe por id). Falla si ya hay 12 y es uno nuevo. */
export async function guardarCaballero(d: DefinicionCaballero): Promise<void> {
  const lista = await listarGuardados();
  if (!lista.some((x) => x.id === d.id) && lista.length >= MAX_GUARDADOS) throw new Error(`Ya tienes ${MAX_GUARDADOS} caballeros guardados: borra uno antes.`);
  await transaccion('readwrite', (s) => s.put(structuredClone(d)));
}

export async function borrarCaballero(id: string): Promise<void> {
  await transaccion('readwrite', (s) => s.delete(id));
}

export function idNuevo(): string {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Busca una definición por id entre los guardados y los prediseñados (o una clave antigua del menú). */
export function resolverDefinicion(id: string, guardados: DefinicionCaballero[]): DefinicionCaballero {
  const g = guardados.find((x) => x.id === id);
  if (g) return JSON.parse(JSON.stringify(g)) as DefinicionCaballero; // (puede ser un proxy reactivo de Svelte)
  return definicionDeClave(id in PREDISENADOS ? id : id || 'brigantina');
}
