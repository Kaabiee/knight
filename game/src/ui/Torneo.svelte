<script lang="ts">
  import { ui, acciones } from './estado.svelte.ts';

  const RONDAS = ['Cuartos de final', 'Semifinal', 'Final'];
  const t = $derived(ui.torneo);
  const nombre = (i: number) => t.participantes[i]?.nombre ?? '—';
  const apodo = (i: number) => t.participantes[i]?.apodo ?? '';
  const terminado = $derived(t.campeon >= 0);
  // Las rondas que aún no se han sorteado se muestran con puestos vacíos.
  const combates = (r: number) => t.rondas[r] ?? (r === 1 ? [null, null] : [null]);
  const proximo = $derived.by(() => {
    const r = t.rondas[t.ronda];
    const c = r?.find((x) => (x.a === 0 || x.b === 0) && x.ganador < 0);
    return c ? (c.a === 0 ? c.b : c.a) : -1;
  });
</script>

<div class="velo">
  {#if ui.pantalla === 'ceremonia'}
    <div class="ceremonia">
      <p class="sobre">La Gran Liza de Varcastro</p>
      <h1>¡Campeón!</h1>
      <p class="sub">{nombre(0)} se lleva la corona del torneo.<br />El heraldo canta tu nombre y la grada se pone en pie.</p>
      <footer>
        <button class="principal" data-accion="menu" onclick={() => acciones.menu()}>Volver al menú</button>
      </footer>
    </div>
  {:else}
    <div class="torneo">
      <header>
        <h1>Torneo de la Gran Liza</h1>
        <p class="sub">
          {#if terminado}{t.campeon === 0 ? '¡Has ganado el torneo!' : `${nombre(t.campeon)} gana el torneo`}
          {:else if t.eliminado}Has caído en {RONDAS[t.ronda]?.toLowerCase()}
          {:else}{RONDAS[t.ronda]} · eliminación directa, al mejor de 3, se gana por rendición{/if}
        </p>
      </header>
      <div class="cuadro">
        {#each [0, 1, 2] as r}
          <div class="ronda">
            <h2>{RONDAS[r]}</h2>
            {#each combates(r) as c}
              <div class="combate" class:mio={c && (c.a === 0 || c.b === 0)}>
                {#if c}
                  {#each [c.a, c.b] as p}
                    <div class="puesto" class:gana={c.ganador === p} class:pierde={c.ganador >= 0 && c.ganador !== p} class:yo={p === 0}>
                      <span>{nombre(p)}</span>{#if c.ganador === p && c.marcador}<b>{c.marcador}</b>{/if}
                    </div>
                  {/each}
                {:else}
                  <div class="puesto vacio"><span>—</span></div><div class="puesto vacio"><span>—</span></div>
                {/if}
              </div>
            {/each}
          </div>
        {/each}
      </div>
      {#if proximo >= 0 && !terminado}
        <p class="proximo">Tu próximo rival: <b>{nombre(proximo)}</b>, {apodo(proximo)}</p>
      {/if}
      <footer>
        {#if !terminado}
          <button class="principal" data-accion="siguiente" onclick={() => acciones.torneoSiguiente()}>{t.eliminado ? 'Ver el resto del torneo' : 'A la liza'}</button>
        {/if}
        <button data-accion="menu" onclick={() => acciones.menu()}>{terminado ? 'Menú' : 'Abandonar'}</button>
      </footer>
    </div>
  {/if}
</div>

<style>
  .velo { position: fixed; inset: 0; display: grid; place-items: center; background: radial-gradient(ellipse at 50% 40%, rgba(20, 16, 12, 0.5), rgba(8, 7, 6, 0.88)); }
  h1 { font-family: var(--serif); font-weight: 400; letter-spacing: 0.06em; margin: 0; font-size: 40px; color: var(--tinta); }
  h2 { font: 600 11px/1 var(--sans); letter-spacing: 0.14em; text-transform: uppercase; color: var(--oro); margin: 0 0 12px; }
  .sub { margin: 6px 0 0; color: var(--tinta-suave); font-family: var(--serif); font-style: italic; font-size: 16px; line-height: 1.5; }
  .torneo, .ceremonia { width: min(920px, 94vw); padding: 30px 36px 24px; background: var(--fondo); border: 1px solid rgba(214, 178, 106, 0.22); border-radius: 4px; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5); }
  .ceremonia { width: auto; min-width: 460px; text-align: center; background: rgba(18, 15, 11, 0.82); }
  .sobre { margin: 0 0 6px; font: 600 11px var(--sans); letter-spacing: 0.18em; text-transform: uppercase; color: var(--oro); }
  header { border-bottom: 1px solid rgba(214, 178, 106, 0.18); padding-bottom: 16px; margin-bottom: 20px; }
  .cuadro { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; align-items: center; }
  .ronda { display: flex; flex-direction: column; gap: 14px; justify-content: space-around; height: 100%; }
  .combate { border: 1px solid #3d352a; border-radius: 3px; background: #1b1713; }
  .combate.mio { border-color: rgba(214, 178, 106, 0.55); }
  .puesto { display: flex; justify-content: space-between; gap: 8px; padding: 7px 10px; font-size: 13px; color: var(--tinta); }
  .puesto + .puesto { border-top: 1px solid #2e2820; }
  .puesto.yo span { color: var(--oro); }
  .puesto.gana { font-weight: 600; }
  .puesto.pierde { color: #6f6656; text-decoration: line-through; text-decoration-color: rgba(200, 80, 60, 0.6); }
  .puesto.vacio { color: #554d40; }
  .puesto b { font: 500 12px var(--sans); color: var(--tinta-suave); }
  .proximo { margin: 20px 0 0; color: var(--tinta-suave); font-size: 14px; }
  .proximo b { color: var(--tinta); }
  footer { display: flex; gap: 10px; margin-top: 22px; justify-content: center; }
  button { font: 500 14px/1 var(--sans); color: var(--tinta); background: #221d17; border: 1px solid #4a4031; padding: 11px 18px; border-radius: 3px; cursor: pointer; }
  button:hover { border-color: var(--oro); }
  button.principal { background: var(--oro); color: #1a140c; border-color: var(--oro); font-weight: 600; }
</style>
