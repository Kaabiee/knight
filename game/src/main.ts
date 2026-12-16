import { mount } from 'svelte';
import App from './ui/App.svelte';
import { ui } from './ui/estado.svelte.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#lienzo')!;
const params = new URLSearchParams(location.search);
(window as unknown as { __liza: Record<string, unknown> }).__liza = { errores: [] as string[] };

async function arrancar(): Promise<void> {
  if (params.get('escena') === 'rincon') {
    const { iniciarEscenaRincon } = await import('./render/escena-rincon.ts');
    await iniciarEscenaRincon(canvas);
    return;
  }
  if (params.get('escena') === 'arena') {
    const { iniciarEscenaArena } = await import('./render/escena-arena.ts');
    await iniciarEscenaArena(canvas);
    return;
  }
  if (params.get('escena') === 'prueba') {
    const { iniciarEscenaPrueba } = await import('./render/escena-prueba.ts');
    await iniciarEscenaPrueba(canvas);
    return;
  }
  mount(App, { target: document.querySelector('#ui')! });
  const { Partida } = await import('./modes/partida.ts');
  await new Partida().iniciar(canvas);
}

arrancar().catch((e: unknown) => {
  console.error(e);
  ui.error = `No se pudo iniciar: ${(e as Error).message ?? e}`;
});
