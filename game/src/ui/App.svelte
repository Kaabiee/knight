<script lang="ts">
  import { ui, acciones, guardarOpciones, jugando } from './estado.svelte.ts';
  import Hud from './Hud.svelte';
  import Armeria from './Armeria.svelte';
  import Torneo from './Torneo.svelte';
  import { ARMAS, ARMAS_DEMO, ASISTENCIA, PERFILES_IA } from '../combat/datos.ts';
  import { PREDISENADOS } from '../characters/equipo.ts';
  import { AMBIENTES } from '../world/ambientes.ts';

  const asistencias = Object.entries(ASISTENCIA);
  const dificultades = Object.entries(PERFILES_IA);
  const prediseñados = Object.values(PREDISENADOS);
  const ambientes = Object.entries(AMBIENTES);
  const armas = ARMAS_DEMO.map((id) => [id, ARMAS[id]!.nombre] as const);
  type Pestana = 'partida' | 'reglas' | 'entrenamiento' | 'opciones' | 'controles';
  let pestana = $state<Pestana>('partida');
  const pestanas: [Pestana, string][] = [['partida', 'Partida'], ['reglas', 'Reglas'], ['entrenamiento', 'Entrenamiento'], ['opciones', 'Opciones'], ['controles', 'Controles']];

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
    ['Patada (golpe de escudo con escudo)', 'E'],
    ['Esquiva', 'Espacio + dirección'],
    ['Cambiar agarre (media espada, pomo, pico)', 'R'],
    ['Recoger un arma del suelo', 'R (desarmado)'],
    ['Arma secundaria', 'X'],
    ['Perdonar a un rendido', 'G'],
    ['Órdenes al equipo', '1–4 · T (menú radial)'],
    ['Primera / tercera persona', 'V'],
    ['Cambiar de hombro', 'C'],
    ['Fijar objetivo', 'Rueda (clic) · Tab'],
    ['Pausa', 'Esc'],
  ];
  const depuracion: [string, string][] = [
    ['Hitboxes, huecos y trayectorias', 'F1'],
    ['Cámara lenta', 'F2'],
    ['Cámara libre', 'F3'],
    ['Panel de la IA · siguiente IA', 'F4 · F6'],
    ['Estadísticas', '` (junto al 1)'],
  ];
  const titulos: Record<string, string> = { duelo: 'Duelo', equipos: 'Equipos', todos: 'Todos contra todos', torneo: 'Torneo', entrenamiento: 'Entrenamiento', espectador: 'IA contra IA', repeticion: 'Repetición' };
  const resultado = $derived.by(() => {
    const h = ui.hud;
    if (ui.modo === 'espectador' || ui.modo === 'repeticion' || h.numEquipos > 2 && !jugando(ui.modo)) {
      const g = h.todos.find((l) => l.equipo === h.ganador) ?? (h.ganador === 0 ? h.jugador : h.rival);
      return h.ganador < 0 ? 'Empate' : h.numEquipos === 2 && h.todos.length > 2 ? `Ganan los ${h.ganador === 0 ? 'azules' : 'rojos'}` : `Gana ${g.nombre}`;
    }
    if (h.ganador < 0) return 'Empate';
    return h.ganador === h.miEquipo ? 'Victoria' : 'Derrota';
  });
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
  {@const pausa = ui.pantalla === 'pausa'}
  <div class="velo">
    <div class="menu">
      <header>
        <h1>Liza de Acero</h1>
        <p class="sub">{pausa ? `Pausa · ${titulos[ui.modo]}` : 'La Gran Liza de Varcastro · demo en construcción'}</p>
      </header>

      <nav class="pestanas">
        {#each pestanas as [k, t]}<button class:activa={pestana === k} onclick={() => (pestana = k)} data-pestana={k}>{t}</button>{/each}
      </nav>

      <div class="cuerpo">
        {#if pestana === 'partida'}
          <section class="rejilla">
            <label>
              <span>Asistencia</span>
              <select bind:value={ui.opciones.asistencia} disabled={pausa}>
                {#each asistencias as [k, a]}<option value={k}>{a.nombre}</option>{/each}
              </select>
            </label>
            <label>
              <span>Dificultad de la IA</span>
              <select bind:value={ui.opciones.dificultad} disabled={pausa}>
                {#each dificultades as [k, d]}<option value={k}>{d.nombre} · {d.reaccionMs} ms</option>{/each}
              </select>
            </label>
            <p class="nota ancha">
              {#if ui.opciones.asistencia === 'asistido'}El bloqueo se orienta solo, ves siempre de dónde viene el golpe y la ventana de parada es amplia.
              {:else if ui.opciones.asistencia === 'clasico'}El bloqueo se orienta solo, pero el momento es tuyo. Ves la dirección del rival al inicio de su golpe.
              {:else}Tú eliges la dirección del bloqueo con el ratón, sin indicador, y la ventana de parada es estrecha.{/if}
            </p>
            <label>
              <span>Tu caballero</span>
              <select bind:value={ui.opciones.caballero} disabled={pausa} data-opcion="caballero">
                {#if ui.caballeros.length}
                  <optgroup label="Tus caballeros">{#each ui.caballeros as c}<option value={c.id}>{c.nombre}</option>{/each}</optgroup>
                {/if}
                <optgroup label="Prediseñados">{#each prediseñados as p}<option value={p.id}>{p.nombre}</option>{/each}</optgroup>
              </select>
            </label>
            <label>
              <span>Tu arma</span>
              <select bind:value={ui.opciones.arma} disabled={pausa} data-opcion="arma">
                <option value="caballero">La de tu caballero (Armería)</option>
                {#each armas as [k, n]}<option value={k}>{n}</option>{/each}
              </select>
            </label>
            <label>
              <span>Caballero rival (duelo)</span>
              <select bind:value={ui.opciones.caballeroRival} disabled={pausa}>
                <option value="azar">Al azar</option>
                {#if ui.caballeros.length}
                  <optgroup label="Tus caballeros">{#each ui.caballeros as c}<option value={c.id}>{c.nombre}</option>{/each}</optgroup>
                {/if}
                <optgroup label="Prediseñados">{#each prediseñados as p}<option value={p.id}>{p.nombre}</option>{/each}</optgroup>
              </select>
            </label>
            <label>
              <span>Equipos</span>
              <select bind:value={ui.opciones.tamEquipo} disabled={pausa} data-opcion="equipos">
                <option value={2}>2 contra 2 (en la liza)</option>
                <option value={3}>3 contra 3 (campo de la arena)</option>
              </select>
            </label>
            <label>
              <span>Todos contra todos</span>
              <select bind:value={ui.opciones.rivalesTodos} disabled={pausa}>
                {#each [2, 3, 4, 5] as n}<option value={n}>Tú y {n} rivales</option>{/each}
              </select>
            </label>
            <label>
              <span>Ambiente</span>
              <select bind:value={ui.opciones.ambiente} data-opcion="ambiente">
                {#each ambientes as [k, a]}<option value={k}>{a.nombre}</option>{/each}
              </select>
            </label>
          </section>
        {:else if pestana === 'reglas'}
          <section class="rejilla">
            <label>
              <span>Combate</span>
              <select bind:value={ui.opciones.reglas.asaltos} disabled={pausa}>
                <option value={1}>A un asalto</option>
                <option value={3}>Al mejor de 3</option>
                <option value={5}>Al mejor de 5</option>
              </select>
            </label>
            <label>
              <span>Se gana el asalto por</span>
              <select bind:value={ui.opciones.reglas.victoria} disabled={pausa}>
                <option value="muerte">Muerte (o rendición)</option>
                <option value="rendicion">Rendición</option>
                <option value="primeraSangre">Primera sangre</option>
              </select>
            </label>
            <label>
              <span>Tiempo por asalto</span>
              <select bind:value={ui.opciones.reglas.tiempoAsaltoSeg} disabled={pausa}>
                <option value={0}>Sin límite</option>
                <option value={60}>1 minuto</option>
                <option value={90}>1 minuto y medio</option>
                <option value={180}>3 minutos</option>
              </select>
            </label>
            <label>
              <span>Daño</span>
              <input type="range" min="0.5" max="2" step="0.25" bind:value={ui.opciones.reglas.danio} disabled={pausa} />
              <b>×{ui.opciones.reglas.danio}</b>
            </label>
            <label>
              <span>Armas permitidas (rivales)</span>
              <select bind:value={ui.opciones.armasPermitidas} disabled={pausa}>
                <option value="todas">Todas</option>
                <option value="espadas">Solo espadas y dagas</option>
                <option value="asta">Solo armas de asta</option>
                <option value="contundentes">Solo contundentes</option>
              </select>
            </label>
            <label>
              <span>Época</span>
              <select bind:value={ui.opciones.epoca} disabled={pausa}>
                <option value="todas">Todas</option>
                <option value="xiii">Siglos XIII–XIV</option>
                <option value="xv">Siglo XV</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" bind:checked={ui.opciones.reglas.remates} disabled={pausa} /><span>Remates (rendido: rematar o perdonar)</span></label>
            <label class="check"><input type="checkbox" bind:checked={ui.opciones.reglas.sangre} disabled={pausa} /><span>Sangre</span></label>
          </section>
        {:else if pestana === 'entrenamiento'}
          <section class="rejilla">
            <label>
              <span>Lección</span>
              <select bind:value={ui.opciones.entrenamiento.submodo} data-opcion="submodo">
                <option value="tutorial">Tutorial con el maestro de armas</option>
                <option value="poste">Poste de práctica (mide el daño)</option>
                <option value="maniqui">Maniquí que ataca</option>
                <option value="libre">Práctica libre (con hitboxes)</option>
              </select>
            </label>
            <label>
              <span>Armadura del poste y del maniquí</span>
              <select bind:value={ui.opciones.entrenamiento.armadura}>
                <option value="sin_armadura">Sin armadura</option>
                <option value="maniqui_gambeson">Acolchado</option>
                <option value="maniqui_malla">Malla</option>
                <option value="maniqui_placas">Placas</option>
              </select>
            </label>
            <label>
              <span>El maniquí ataca por</span>
              <select bind:value={ui.opciones.entrenamiento.direccion}>
                <option value="arriba">Arriba</option>
                <option value="abajo">Abajo</option>
                <option value="izquierda">Su izquierda</option>
                <option value="derecha">Su derecha</option>
                <option value="estocada">Estocada</option>
              </select>
            </label>
            <p class="nota ancha">El poste dice cuánto daño hace cada golpe, por dónde entra y contra qué material: sirve para ver que contra las placas rinden la maza, el martillo y la punta en los huecos.</p>
          </section>
        {:else if pestana === 'opciones'}
          <section class="rejilla">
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
            <label class="check"><input type="checkbox" bind:checked={ui.opciones.sacudidas} /><span>Sacudidas de cámara</span></label>
            <label class="check"><input type="checkbox" bind:checked={ui.opciones.sangre} /><span>Mostrar sangre</span></label>
          </section>
        {:else}
          <section class="controles">
            <dl>{#each controles as [a, t]}<dt>{a}</dt><dd>{t}</dd>{/each}</dl>
            <h2>Depuración</h2>
            <dl>{#each depuracion as [a, t]}<dt>{a}</dt><dd>{t}</dd>{/each}</dl>
            <p class="nota">También con control de Xbox o PlayStation.</p>
          </section>
        {/if}
      </div>

      <footer>
        {#if pausa}
          <button class="principal" onclick={() => acciones.reanudar()}>Continuar</button>
          {#if ui.modo !== 'torneo'}<button onclick={() => acciones.revancha()}>Reiniciar</button>{/if}
          <button onclick={() => acciones.menu()}>{ui.modo === 'torneo' ? 'Abandonar el torneo' : 'Menú principal'}</button>
        {:else}
          <button class="principal" data-accion="duelo" onclick={() => acciones.empezar('duelo')}>Duelo</button>
          <button data-accion="equipos" onclick={() => acciones.empezar('equipos')}>Equipos</button>
          <button data-accion="todos" onclick={() => acciones.empezar('todos')}>Todos contra todos</button>
          <button data-accion="torneo" onclick={() => acciones.torneoNuevo()}>Torneo</button>
          <button data-accion="entrenamiento" onclick={() => acciones.empezar('entrenamiento')}>Entrenamiento</button>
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

{#if ui.pantalla === 'torneo' || ui.pantalla === 'ceremonia'}
  <Torneo />
{/if}

{#if ui.pantalla === 'fin'}
  <div class="velo claro">
    <div class="fin">
      <h1>{resultado}</h1>
      <p class="sub">{ui.hud.victorias.join(' – ')}</p>
      <footer>
        <button class="principal" data-accion="revancha" onclick={() => acciones.revancha()}>Revancha</button>
        {#if ui.modo !== 'entrenamiento'}<button data-accion="repeticion" onclick={() => acciones.verRepeticion()}>Ver repetición</button>
        <button onclick={() => acciones.descargarRepeticion()}>Guardar repetición</button>{/if}
        <button data-accion="menu" onclick={() => acciones.menu()}>Menú</button>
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
  .pestanas { display: flex; gap: 2px; margin: -6px 0 18px; border-bottom: 1px solid rgba(214, 178, 106, 0.18); }
  .pestanas button { background: transparent; border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 9px 14px; color: var(--tinta-suave); }
  .pestanas button.activa { color: var(--tinta); border-bottom-color: var(--oro); }
  .cuerpo { min-height: 330px; }
  .rejilla { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; align-content: start; }
  .ancha { grid-column: 1 / -1; }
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
