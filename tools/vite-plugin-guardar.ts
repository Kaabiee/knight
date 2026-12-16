import type { Plugin } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, relative, resolve, sep } from 'node:path';

/** Carpetas (relativas a la raíz del repositorio) donde el Taller puede escribir. */
export const CARPETAS_PERMITIDAS = ['game/public/assets', 'game/taller', 'game/.cache', 'art', 'docs'];
const LIMITE_BYTES = 512 * 1024 * 1024;

/**
 * Valida una ruta pedida por el Taller. Devuelve la ruta absoluta o lanza un error.
 * No permite salir del repositorio ni escribir fuera de las carpetas permitidas.
 */
export function resolverRutaSegura(raiz: string, pedida: string): string {
  if (!pedida || isAbsolute(pedida) || pedida.includes('\0')) throw new Error('Ruta no válida');
  const limpia = normalize(pedida).replaceAll('\\', '/');
  if (limpia.startsWith('..')) throw new Error('Ruta fuera del proyecto');
  const absoluta = resolve(raiz, limpia);
  const rel = relative(raiz, absoluta).split(sep).join('/');
  if (rel.startsWith('..')) throw new Error('Ruta fuera del proyecto');
  const permitida = CARPETAS_PERMITIDAS.some((c) => rel === c || rel.startsWith(`${c}/`));
  if (!permitida || rel.split('/').includes('node_modules') || rel.split('/').includes('.git')) {
    throw new Error(`Solo se puede escribir en: ${CARPETAS_PERMITIDAS.join(', ')}`);
  }
  return absoluta;
}

/** Plugin de Vite (solo en desarrollo): POST /__guardar?ruta=... escribe el cuerpo en el proyecto. */
export function guardar(opciones: { raiz: string }): Plugin {
  return {
    name: 'liza:guardar',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__guardar', (req, res) => {
        const responder = (codigo: number, cuerpo: object) => {
          res.statusCode = codigo;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(cuerpo));
        };
        if (req.method !== 'POST') return responder(405, { ok: false, error: 'Usa POST' });
        // Solo desde la propia página (mismo origen) para que otra web no pueda escribir en el disco.
        const origen = req.headers.origin;
        if (origen && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen)) {
          return responder(403, { ok: false, error: 'Origen no permitido' });
        }
        let ruta: string;
        let destino: string;
        try {
          ruta = new URL(req.url ?? '', 'http://x').searchParams.get('ruta') ?? '';
          destino = resolverRutaSegura(opciones.raiz, ruta);
        } catch (e) {
          return responder(400, { ok: false, error: (e as Error).message });
        }
        const trozos: Buffer[] = [];
        let total = 0;
        req.on('data', (t: Buffer) => {
          total += t.length;
          if (total > LIMITE_BYTES) req.destroy(new Error('Archivo demasiado grande'));
          else trozos.push(t);
        });
        req.on('error', (e) => responder(413, { ok: false, error: e.message }));
        req.on('end', async () => {
          try {
            await mkdir(dirname(destino), { recursive: true });
            await writeFile(destino, Buffer.concat(trozos));
            responder(200, { ok: true, ruta, bytes: total });
          } catch (e) {
            responder(500, { ok: false, error: (e as Error).message });
          }
        });
      });
    },
  };
}
