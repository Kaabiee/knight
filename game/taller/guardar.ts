/** Envía un archivo al servidor de desarrollo, que lo escribe en la carpeta del proyecto (plugin "guardar"). */
export async function guardarArchivo(ruta: string, datos: string | Blob | ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<{ ruta: string; bytes: number }> {
  const r = await fetch(`/__guardar?ruta=${encodeURIComponent(ruta)}`, { method: 'POST', body: datos });
  const json = (await r.json()) as { ok: boolean; ruta: string; bytes: number; error?: string };
  if (!r.ok || !json.ok) throw new Error(json.error ?? `HTTP ${r.status}`);
  return { ruta: json.ruta, bytes: json.bytes };
}
