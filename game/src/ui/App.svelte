<script lang="ts">
  import { ui, acciones, guardarOpciones } from './estado.svelte.ts';
  import Hud from './Hud.svelte';
  import Armeria from './Armeria.svelte';
  import { ASISTENCIA, PERFILES_IA } from '../combat/datos.ts';
  import { PREDISENADOS } from '../characters/equipo.ts';
  import { AMBIENTES } from '../world/ambientes.ts';

  const asistencias = Object.entries(ASISTENCIA);
  const dificultades = Object.entries(PERFILES_IA);
  const prediseñados = Object.values(PREDISENADOS);
  const ambientes = Object.entries(AMBIENTES);

  $effect(() => {
    guardarOpciones($state.snapshot(ui.opciones));
  });

  const controles: [string, string][] = [
    ['Moverse / correr', 'WASD · Shift'],
    ['Mirar y elegir dirección', 'Ratón'],
    ['Atacar (la dirección la marca el ratón)', 'Clic izquierdo'],
    ['Estocada', 'Rueda arriba · F'],
    ['Bloquear / parar', 'Clic derecho'],
    ['Finta', 'Q'],
    ['Patada', 'E'],
    ['Esquiva', 'Espacio + dirección'],
    ['Primera / tercera persona', 'V'],
    ['Cambiar de hombro', 'C'],
    ['Fijar objetivo', 'Rueda (clic) · Tab'],
    ['Pausa', 'Esc'],
  ];
  const depuracion: [string, string][] = [
    ['Hitboxes y trayectorias', 'F1'],
    ['Cámara lenta', 'F2'],
    ['Cámara libre', 'F3'],
    ['Panel de la IA', 'F4'],
    ['Estadísticas', '` (junto al 1)'],
  ];
</script>

{#if ui.pantalla === 'juego' || ui.pantalla === 'pausa' || ui.pantalla === 'fin'}
  <Hud />
{/if}

{#if ui.pantalla === 'cargando'}
  <div class="velo">
    <div class="carga">
      <h1>Liza de Acero</h1>
      {#if ui.error}<p class="error">{ui.error}</p>{:else}<p>Preparando la liza…</p>{/if}
    </div>
  </div>
{/if}

{#if ui.pantalla === 'menu' || ui.pantalla === 'pausa'}
  <div class="velo">
    <div class="menu">
      <header>
        <h1>Liza de Acero</h1>
        <p class="sub">{ui.pantalla === 'pausa' ? 'Pausa' : 'La Gran Liza de Varcastro · demo en construcción'}</p>
      </header>

      <div class="columnas">
        <section class="opciones">
          <label>
            <span>Asistencia</span>
            <select bind:value={ui.opciones.asistencia} disabled={ui.pantalla === 'pausa'}>
              {#each asistencias as [k, a]}<option value={k}>{a.nombre}</option>{/each}
            </select>
          </label>
          <p class="nota">
            {#if ui.opciones.asistencia === 'asistido'}El bloqueo se orienta solo, ves siempre de dónde viene el golpe y la ventana de parada es amplia.
            {:else if ui.opciones.asistencia === 'clasico'}El bloqueo se orienta solo, pero el momento es tuyo. Ves la dirección del rival al inicio de su golpe.
            {:else}Tú eliges la dirección del bloqueo con el ratón, sin indicador, y la ventana de parada es estrecha.{/if}
          </p>
          <label>
            <span>Rival</span>
            <select bind:value={ui.opciones.dificultad} disabled={ui.pantalla === 'pausa'}>
              {#each dificultades as [k, d]}<option value={k}>{d.nombre} · {d.reaccionMs} ms</option>{/each}
            </select>
          </label>
          <label>
            <span>Tu caballero</span>
            <select bind:value={ui.opciones.caballero} disabled={ui.pantalla === 'pausa'} data-opcion="caballero">
              {#if ui.caballeros.length}
                <optgroup label="Tus caballeros">{#each ui.caballeros as c}<option value={c.id}>{c.nombre}</option>{/each}</optgroup>
              {/if}
              <optgroup label="Prediseñados">{#each prediseñados as p}<option value={p.id}>{p.nombre}</option>{/each}</optgroup>
            </select>
          </label>
          <label>
            <span>Caballero rival</span>
            <select bind:value={ui.opciones.caballeroRival} disabled={ui.pantalla === 'pausa'}>
              <option value="azar">Al azar</option>
              {#if ui.caballeros.length}
                <optgroup label="Tus caballeros">{#each ui.caballeros as c}<option value={c.id}>{c.nombre}</option>{/each}</optgroup>
              {/if}
              <optgroup label="Prediseñados">{#each prediseñados as p}<option value={p.id}>{p.nombre}</option>{/each}</optgroup>
            </select>
          </label>
          <label>
            <span>Ambiente</span>
            <select bind:value={ui.opciones.ambiente} data-opcion="ambiente">
              {#each ambientes as [k, a]}<option value={k}>{a.nombre}</option>{/each}
            </select>
          </label>
          <label>
            <span>Cámara</span>
            <select bind:value={ui.opciones.camara}>
              <option value="tercera">Tercera persona</option>
              <option value="primera">Primera persona</option>
            </select>
          </label>
          <label>
            <span>Campo de visión (1.ª persona)</span>
            <input type="range" min="70" max="100" step="1" bind:value={ui.opciones.fov} />
            <b>{ui.opciones.fov}°</b>
          </label>
          <label>
            <span>Sensibilidad del ratón</span>
            <input type="range" min="0.3" max="2.5" step="0.05" bind:value={ui.opciones.sensibilidad} />
            <b>{ui.opciones.sensibilidad.toFixed(2)}</b>
          </label>
          <label>
            <span>Volumen</span>
            <input type="range" min="0" max="1" step="0.05" bind:value={ui.opciones.volumen} />
            <b>{Math.round(ui.opciones.volumen * 100)}</b>
          </label>
          <label class="check">
            <input type="checkbox" bind:checked={ui.opciones.sacudidas} />
            <span>Sacudidas de cámara</span>
          </label>
        </section>

        <section class="controles">
          <h2>Controles</h2>
          <dl>
            {#each controles as [a, t]}<dt>{a}</dt><dd>{t}</dd>{/each}
          </dl>
          <h2>Depuración</h2>
          <dl>
            {#each depuracion as [a, t]}<dt>{a}</dt><dd>{t}</dd>{/each}
          </dl>
          <p class="nota">También con control de Xbox o PlayStation.</p>
        </section>
      </div>

      <footer>
        {#if ui.pantalla === 'pausa'}
          <button class="principal" onclick={() => acciones.reanudar()}>Continuar</button>
          <button onclick={() => acciones.revancha()}>Reiniciar duelo</button>
          <button onclick={() => acciones.menu()}>Menú principal</button>
        {:else}
          <button class="principal" data-accion="duelo" onclick={() => acciones.empezar('duelo')}>Duelo</button>
          <button data-accion="espectador" onclick={() => acciones.empezar('espectador')}>IA contra IA</button>
          <button data-accion="armeria" onclick={() => acciones.abrirArmeria(ui.opciones.caballero)}>Armería</button>
          {#if ui.repeticion.disponible}<button onclick={() => acciones.verRepeticion()}>Ver última repetición</button>{/if}
          <button class="discreto" onclick={() => acciones.escenaPrueba()}>Escena de prueba (F0)</button>
        {/if}
      </footer>
      <p class="motor">Motor: {ui.backend}</p>
    </div>
  </div>
{/if}

{#if ui.pantalla === 'armeria'}
  <Armeria />
{/if}

{#if ui.pantalla === 'fin'}
  <div class="velo claro">
    <div class="fin">
      <h1>{ui.modo === 'duelo' ? (ui.hud.ganador === 0 ? 'Victoria' : 'Derrota') : `Gana ${ui.hud.ganador === 0 ? ui.hud.jugador.nombre : ui.hud.rival.nombre}`}</h1>
      <p class="sub">{ui.hud.victorias[0]} – {ui.hud.victorias[1]}</p>
      <footer>
        <button class="principal" data-accion="revancha" onclick={() => acciones.revancha()}>Revancha</button>
        <button data-accion="repeticion" onclick={() => acciones.verRepeticion()}>Ver repetición</button>
        <button onclick={() => acciones.descargarRepeticion()}>Guardar repetición</button>
        <button onclick={() => acciones.menu()}>Menú</button>
      </footer>
    </div>
  </div>
{/if}

<style>
  .velo {
    position: fixed; inset: 0; display: grid; place-items: center;
    background: radial-gradient(ellipse at 50% 40%, rgba(20, 16, 12, 0.55), rgba(8, 7, 6, 0.9));
    backdrop-filter: blur(3px);
  }
  .velo.claro { background: rgba(8, 7, 6, 0.45); backdrop-filter: none; }
  h1 { font-family: var(--serif); font-weight: 400; letter-spacing: 0.06em; margin: 0; font-size: 44px; color: var(--tinta); }
  h2 { font: 600 11px/1 var(--sans); letter-spacing: 0.14em; text-transform: uppercase; color: var(--oro); margin: 0 0 10px; }
  .sub { margin: 6px 0 0; color: var(--tinta-suave); font-family: var(--serif); font-style: italic; font-size: 16px; }
  .carga { text-align: center; }
  .carga p { color: var(--tinta-suave); }
  .error { color: #ef8b7b !important; max-width: 520px; }
  .menu, .fin {
    width: min(860px, 92vw); padding: 34px 38px 26px; background: var(--fondo);
    border: 1px solid rgba(214, 178, 106, 0.22); border-radius: 4px; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
  }
  .fin { width: auto; min-width: 420px; text-align: center; }
  header { border-bottom: 1px solid rgba(214, 178, 106, 0.18); padding-bottom: 18px; margin-bottom: 22px; }
  .columnas { display: grid; grid-template-columns: 1.1fr 1fr; gap: 36px; }
  .opciones { display: flex; flex-direction: column; gap: 12px; }
  label { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 12px; font-size: 13px; }
  label > span { grid-column: 1 / -1; color: var(--tinta-suave); font-size: 12px; }
  label.check { grid-template-columns: auto 1fr; }
  label.check > span { grid-column: auto; color: var(--tinta); font-size: 13px; }
  label b { font-weight: 500; font-variant-numeric: tabular-nums; min-width: 36px; text-align: right; }
  select {
    grid-column: 1 / -1; font: inherit; color: var(--tinta); background: #1f1b16; border: 1px solid #4a4031;
    border-radius: 3px; padding: 7px 8px;
  }
  input[type='range'] { accent-color: var(--oro); width: 100%; }
  input[type='checkbox'] { accent-color: var(--oro); }
  .nota { margin: -4px 0 2px; font-size: 12px; line-height: 1.45; color: #8f856f; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 5px 16px; margin: 0 0 18px; font-size: 12.5px; }
  dt { color: var(--tinta-suave); }
  dd { margin: 0; color: var(--tinta); text-align: right; font-variant-numeric: tabular-nums; }
  footer { display: flex; gap: 10px; margin-top: 24px; flex-wrap: wrap; justify-content: center; }
  .menu footer { justify-content: flex-start; }
  button {
    font: 500 14px/1 var(--sans); color: var(--tinta); background: #221d17; border: 1px solid #4a4031;
    padding: 11px 18px; border-radius: 3px; cursor: pointer; letter-spacing: 0.02em;
  }
  button:hover { border-color: var(--oro); }
  button.principal { background: var(--oro); color: #1a140c; border-color: var(--oro); font-weight: 600; }
  button.principal:hover { background: #e3c27e; }
  button.discreto { background: transparent; color: var(--tinta-suave); margin-left: auto; }
  .motor { margin: 14px 0 0; font-size: 11px; color: #6f6656; }
</style>
