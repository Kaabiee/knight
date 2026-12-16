import { guardarArchivo } from './guardar.ts';

const estado = document.querySelector<HTMLDivElement>('#estado')!;
document.querySelector<HTMLButtonElement>('#probar')!.addEventListener('click', async () => {
  try {
    const r = await guardarArchivo('game/.cache/prueba-taller.txt', `Guardado desde el Taller: ${new Date().toISOString()}\n`);
    estado.textContent = `OK: ${r.ruta} (${r.bytes} bytes)`;
  } catch (e) {
    estado.textContent = `Error: ${(e as Error).message}`;
  }
});
