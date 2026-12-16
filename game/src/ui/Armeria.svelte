<script lang="ts">
  import { ui, acciones, avisar } from './estado.svelte.ts';
  import {
    RANURAS, NOMBRES_RANURAS, PIEZAS, PREDISENADOS, ACABADOS, ADORNOS, TINTES, piezasDe, validarEquipo, datosJugador, nombreDesgaste,
    type DefinicionCaballero, type Ranura, type Correccion,
  } from '../characters/equipo.ts';
  import { TINTURAS, PARTICIONES, PIEZAS as PIEZAS_H, FIGURAS, CASAS, blasonASvg, blasonar, reglaDeTinturas } from '../heraldica/heraldica.ts';
  import { guardarCaballero, borrarCaballero, listarGuardados, idNuevo, MAX_GUARDADOS } from '../characters/almacen.ts';
  import { definicionDeCarta } from '../characters/carta.ts';
  import { armaDe } from '../characters/equipo.ts';
  import { ARMAS, ARMAS_DEMO, golpeDe } from '../combat/datos.ts';
  import { HOJAS, GUARDAS, POMOS, generarArma, recetaDe } from '../armas/generador.ts';

  let def = $state<DefinicionCaballero>(structuredClone($state.snapshot(ui.armeria.editando) ?? PREDISENADOS.brigantina!) as DefinicionCaballero);
  let pestana = $state<'equipo' | 'armas' | 'acabados' | 'heraldica' | 'rostro'>('equipo');
  let correcciones = $state<Correccion[]>([]);
  let modoHeraldista = $state(true);
  let arrastrando = $state(false);
  let aviso = $state<{ texto: string; sub: string } | null>(null);
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const idInicial = ui.mensaje.id;
  $effect(() => {
    if (ui.mensaje.id === idInicial) return;
    aviso = { texto: ui.mensaje.texto, sub: ui.mensaje.sub };
    clearTimeout(temporizador);
    temporizador = setTimeout(() => (aviso = null), 2600);
  });

  const datos = $derived(datosJugador(def));
  const avisosHeraldica = $derived(modoHeraldista ? reglaDeTinturas(def.heraldica) : []);
  const svgBlason = $derived(blasonASvg(def.heraldica, 'escudo', 150));
  const esPrediseñado = $derived(def.id in PREDISENADOS);
  // Armas (F6): la principal y su hechura; el generador da el peso y el equilibrio reales.
  const arma = $derived(armaDe(def));
  const datosArma = $derived(ARMAS[arma.principal]!);
  const generada = $derived(generarArma(arma.principal, { hoja: arma.hoja as never, guarda: arma.guarda as never, pomo: arma.pomo as never, variante: arma.variante }));
  const recetaBase = $derived(recetaDe(arma.principal));
  function cambiarArma(cambio: Partial<NonNullable<DefinicionCaballero['arma']>>) {
    def.arma = { ...armaDe(def), ...cambio };
  }

  $effect(() => {
    acciones.armeriaMostrar($state.snapshot(def) as DefinicionCaballero);
  });

  function ponerPieza(r: Ranura, id: string) {
    const res = validarEquipo({ ...def.equipo, [r]: id }, r);
    def.equipo = res.equipo;
    correcciones = res.correcciones;
  }
  function cargar(d: DefinicionCaballero) {
    def = structuredClone($state.snapshot(d)) as DefinicionCaballero;
    correcciones = [];
  }
  async function guardar(): Promise<boolean> {
    if (esPrediseñado) def.id = idNuevo();
    try {
      await guardarCaballero($state.snapshot(def) as DefinicionCaballero);
      ui.caballeros = await listarGuardados();
      avisar('Caballero guardado', def.nombre);
      return true;
    } catch (e) {
      avisar('No se pudo guardar', (e as Error).message);
      return false;
    }
  }
  async function usar() {
    const guardado = ui.caballeros.find((c) => c.id === def.id);
    const igual = guardado && JSON.stringify(guardado) === JSON.stringify($state.snapshot(def));
    const prediseñadoSinCambios = esPrediseñado && JSON.stringify(PREDISENADOS[def.id]) === JSON.stringify($state.snapshot(def));
    if (!igual && !prediseñadoSinCambios && !(await guardar())) return;
    ui.opciones.caballero = def.id;
    acciones.cerrarArmeria();
  }
  async function borrar(id: string) {
    await borrarCaballero(id);
    ui.caballeros = await listarGuardados();
  }
  async function importar(archivo: File) {
    const d = definicionDeCarta(new Uint8Array(await archivo.arrayBuffer()));
    if (!d) return avisar('Esa imagen no es una carta de Liza de Acero');
    d.id = idNuevo();
    cargar(d);
    avisar('Carta importada', `${d.nombre} · guárdalo para conservarlo`);
  }
  function soltar(e: DragEvent) {
    e.preventDefault();
    arrastrando = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) void importar(f);
  }
  const color = (c: [number, number, number]) => `rgb(${c.map((x) => Math.round(Math.pow(x, 1 / 2.2) * 255)).join(',')})`;
  const barras: [keyof typeof datos.proteccion, string][] = [['cabeza', 'Cabeza'], ['torso', 'Torso'], ['brazos', 'Brazos'], ['piernas', 'Piernas']];
  const tinturas = Object.entries(TINTURAS);
  const enfoques: [string, string][] = [['completo', 'Completo'], ['cabeza', 'Cabeza'], ['torso', 'Torso'], ['brazos', 'Brazos'], ['piernas', 'Piernas'], ['pies', 'Pies'], ['espalda', 'Espalda']];
</script>

<svelte:window
  ondragover={(e) => { e.preventDefault(); arrastrando = true; }}
  ondragleave={() => (arrastrando = false)}
  ondrop={soltar}
/>

<div class="armeria" class:arrastrando>
  <aside class="izq">
    <header>
      <h1>Armería</h1>
      <input class="nombre" bind:value={def.nombre} maxlength="40" aria-label="Nombre del caballero" />
    </header>
    <nav>
      <button class:activa={pestana === 'equipo'} onclick={() => (pestana = 'equipo')}>Equipo</button>
      <button class:activa={pestana === 'armas'} onclick={() => (pestana = 'armas')} data-pestana="armas">Armas</button>
      <button class:activa={pestana === 'acabados'} onclick={() => (pestana = 'acabados')}>Acabados</button>
      <button class:activa={pestana === 'heraldica'} onclick={() => (pestana = 'heraldica')}>Heráldica</button>
      <button class:activa={pestana === 'rostro'} onclick={() => (pestana = 'rostro')}>Rostro</button>
    </nav>
    <div class="cuerpo">
      {#if pestana === 'equipo'}
        {#if correcciones.length}
          <div class="aviso">
            {#each correcciones as c}<p><b>{NOMBRES_RANURAS[c.ranura]}:</b> {PIEZAS[c.despues]?.nombre} — {c.motivo}.</p>{/each}
          </div>
        {/if}
        {#each RANURAS as r}
          <label class="ranura">
            <span>{NOMBRES_RANURAS[r]}</span>
            <select value={def.equipo[r]} onchange={(e) => ponerPieza(r, (e.currentTarget as HTMLSelectElement).value)} data-ranura={r}>
              {#each piezasDe(r) as id}<option value={id}>{PIEZAS[id]!.nombre}{PIEZAS[id]!.epoca !== '—' ? ` · ${PIEZAS[id]!.epoca}` : ''}</option>{/each}
            </select>
          </label>
        {/each}
        <label class="ranura">
          <span>Escudo</span>
          <select bind:value={def.escudo}>
            <option value="ninguno">Sin escudo</option>
            <option value="cometa">De cometa</option>
            <option value="heater">Triangular</option>
            <option value="broquel">Broquel</option>
          </select>
        </label>
        <p class="nota">Con un arma de una mano el escudo se embraza; con las de dos manos va a la espalda.</p>
      {:else if pestana === 'armas'}
        <label class="ranura">
          <span>Arma principal</span>
          <select value={arma.principal} onchange={(e) => cambiarArma({ principal: (e.currentTarget as HTMLSelectElement).value, hoja: undefined, guarda: undefined, pomo: undefined, variante: undefined })} data-armeria="arma">
            {#each ARMAS_DEMO as id}<option value={id}>{ARMAS[id]!.nombre}</option>{/each}
          </select>
        </label>
        <div class="ficha">
          <div><span>Peso</span><b>{generada.masa.toFixed(2)} kg</b></div>
          <div><span>Largo</span><b>{Math.round((datosArma.largoHoja + datosArma.largoMango) * 100)} cm</b></div>
          <div><span>Equilibrio</span><b>{Math.round(generada.equilibrio * 100)} cm de la mano</b></div>
          {#each Object.entries(datosArma.agarres) as [k, g]}
            {@const c = golpeDe(datosArma, k, 'corte')}{@const e = golpeDe(datosArma, k, 'estocada')}
            <div><span>{g.nombre}</span><b>{c.tipo} {Math.round(c.danio)} · {e.tipo} {Math.round(e.danio)}</b></div>
          {/each}
        </div>
        {#if recetaBase.hoja}
          <label class="ranura"><span>Hoja (tipología de Oakeshott)</span>
            <select value={arma.hoja ?? recetaBase.hoja} onchange={(e) => cambiarArma({ hoja: (e.currentTarget as HTMLSelectElement).value })}>
              {#each Object.entries(HOJAS) as [k, h]}<option value={k}>{h.nombre}</option>{/each}
            </select>
          </label>
          <p class="nota">{HOJAS[(arma.hoja ?? recetaBase.hoja) as keyof typeof HOJAS]?.nota}</p>
          <label class="ranura"><span>Guarda</span>
            <select value={arma.guarda ?? recetaBase.guarda} onchange={(e) => cambiarArma({ guarda: (e.currentTarget as HTMLSelectElement).value })}>
              {#each Object.entries(GUARDAS) as [k, n]}<option value={k}>{n}</option>{/each}
            </select>
          </label>
          <label class="ranura"><span>Pomo</span>
            <select value={arma.pomo ?? recetaBase.pomo} onchange={(e) => cambiarArma({ pomo: (e.currentTarget as HTMLSelectElement).value })}>
              {#each Object.entries(POMOS) as [k, n]}<option value={k}>{n}</option>{/each}
            </select>
          </label>
          <label class="check"><input type="checkbox" checked={arma.adornosLaton} onchange={(e) => cambiarArma({ adornosLaton: (e.currentTarget as HTMLInputElement).checked })} /><span>Guarda y pomo de latón</span></label>
        {/if}
        {#if arma.principal === 'hacha_armas'}
          <label class="ranura"><span>Cabeza</span>
            <select value={arma.variante ?? 'martillo'} onchange={(e) => cambiarArma({ variante: (e.currentTarget as HTMLSelectElement).value === 'hacha' ? 'hacha' : undefined })}>
              <option value="martillo">Martillo y pico (contundente)</option>
              <option value="hacha">Hoja de hacha y pico (corte)</option>
            </select>
          </label>
        {/if}
        {#if arma.principal !== 'daga_rondel'}
          <label class="check"><input type="checkbox" checked={arma.secundaria === 'daga_rondel'} onchange={(e) => cambiarArma({ secundaria: (e.currentTarget as HTMLInputElement).checked ? 'daga_rondel' : null })} /><span>Daga de rondel al cinto (X para sacarla)</span></label>
        {/if}
      {:else if pestana === 'acabados'}
        <label><span>Acero</span>
          <select bind:value={def.acabados.acero}>{#each Object.entries(ACABADOS) as [k, a]}<option value={k}>{a.nombre}</option>{/each}</select>
        </label>
        <label><span>Remaches y adornos</span>
          <select bind:value={def.acabados.adorno}>{#each Object.entries(ADORNOS) as [k, a]}<option value={k}>{a.nombre}</option>{/each}</select>
        </label>
        <label><span>Desgaste</span>
          <input type="range" min="0" max="1" step="0.05" bind:value={def.acabados.desgaste} />
          <b>{nombreDesgaste(def.acabados.desgaste)}</b>
        </label>
        <div class="tintes">
          <span>Tinte principal</span>
          <div class="muestras">
            {#each Object.entries(TINTES) as [k, t]}
              <button class="muestra" class:activa={def.acabados.tela === k} style:background={color(t.color)} title={t.nombre} aria-label={t.nombre} onclick={() => (def.acabados.tela = k as typeof def.acabados.tela)}></button>
            {/each}
          </div>
          <span>Tinte secundario</span>
          <div class="muestras">
            {#each Object.entries(TINTES) as [k, t]}
              <button class="muestra" class:activa={def.acabados.tela2 === k} style:background={color(t.color)} title={t.nombre} aria-label={t.nombre} onclick={() => (def.acabados.tela2 = k as typeof def.acabados.tela2)}></button>
            {/each}
          </div>
          <p class="nota">{TINTES[def.acabados.tela].nombre} · {TINTES[def.acabados.tela2].nombre}</p>
        </div>
        <label><span>Cuero</span>
          <select bind:value={def.acabados.cuero}>
            <option value="natural">Natural</option><option value="tenido">Teñido de rojo</option><option value="negro">Negro</option>
          </select>
        </label>
        {#if def.equipo.visera === 'visera_perro'}
          <label class="check"><input type="checkbox" bind:checked={def.acabados.viseraBajada} /><span>Visera bajada</span></label>
        {/if}
      {:else if pestana === 'heraldica'}
        <div class="blason">
          {@html svgBlason}
          <p class="blasonado">{blasonar(def.heraldica)}</p>
        </div>
        <div class="casas">
          {#each Object.values(CASAS) as c}<button onclick={() => (def.heraldica = structuredClone(c.blason))}>{c.nombre}</button>{/each}
        </div>
        <label class="check"><input type="checkbox" bind:checked={modoHeraldista} /><span>Modo heraldista (regla de tinturas)</span></label>
        {#if avisosHeraldica.length}<div class="aviso">{#each avisosHeraldica as a}<p>{a}</p>{/each}</div>{/if}
        <div class="dos">
          <label><span>Campo</span><select bind:value={def.heraldica.campo}>{#each tinturas as [k, t]}<option value={k}>{t.nombre}</option>{/each}</select></label>
          <label><span>Partición</span><select bind:value={def.heraldica.particion}>{#each Object.entries(PARTICIONES) as [k, n]}<option value={k}>{n}</option>{/each}</select></label>
          {#if def.heraldica.particion !== 'pleno'}
            <label><span>Segundo campo</span><select bind:value={def.heraldica.campo2}>{#each tinturas as [k, t]}<option value={k}>{t.nombre}</option>{/each}</select></label>
          {/if}
          <label><span>Pieza</span><select bind:value={def.heraldica.pieza}>{#each Object.entries(PIEZAS_H) as [k, n]}<option value={k}>{n}</option>{/each}</select></label>
          {#if def.heraldica.pieza !== 'ninguna'}
            <label><span>Tintura de la pieza</span><select bind:value={def.heraldica.piezaTintura}>{#each tinturas as [k, t]}<option value={k}>{t.nombre}</option>{/each}</select></label>
          {/if}
          <label><span>Figura</span>
            <select bind:value={def.heraldica.figura}>
              <option value="">Ninguna</option>
              {#each Object.entries(FIGURAS) as [k, f]}<option value={k}>{f.nombre}</option>{/each}
            </select>
          </label>
          {#if def.heraldica.figura}
            <label><span>Tintura de la figura</span><select bind:value={def.heraldica.figuraTintura}>{#each tinturas as [k, t]}<option value={k}>{t.nombre}</option>{/each}</select></label>
            <label><span>Disposición</span>
              <select bind:value={def.heraldica.disposicion}><option value="centro">Una, en el centro</option><option value="tres">Tres (2 y 1)</option><option value="jefe">En el jefe</option></select>
            </label>
          {/if}
        </div>
      {:else}
        <label><span>Cara base</span><input type="range" min="0" max="11" step="1" bind:value={def.rostro.base} /><b>{def.rostro.base + 1}</b></label>
        <label><span>Mandíbula</span><input type="range" min="-1" max="1" step="0.05" bind:value={def.rostro.mandibula} /></label>
        <label><span>Nariz</span><input type="range" min="-1" max="1" step="0.05" bind:value={def.rostro.nariz} /></label>
        <label><span>Cejas</span><input type="range" min="-1" max="1" step="0.05" bind:value={def.rostro.cejas} /></label>
        <label><span>Tez</span><input type="range" min="0" max="1" step="0.05" bind:value={def.rostro.piel} /></label>
        <label><span>Edad</span><input type="range" min="0" max="1" step="0.05" bind:value={def.rostro.edad} /></label>
        <div class="dos">
          <label><span>Cicatriz</span><select bind:value={def.rostro.cicatriz}><option value="ninguna">Ninguna</option><option value="mejilla">Mejilla</option><option value="ceja">Ceja</option><option value="labio">Labio</option></select></label>
          <label><span>Pelo</span><select bind:value={def.rostro.pelo}><option value="rapado">Rapado</option><option value="corto">Corto</option><option value="largo">Largo</option><option value="tonsura">Tonsura</option></select></label>
          <label><span>Color del pelo</span><select bind:value={def.rostro.colorPelo}><option value="negro">Negro</option><option value="castano">Castaño</option><option value="rubio">Rubio</option><option value="pelirrojo">Pelirrojo</option><option value="canoso">Canoso</option></select></label>
          <label><span>Barba</span><select bind:value={def.rostro.barba}><option value="ninguna">Afeitado</option><option value="perilla">Perilla</option><option value="corta">Corta</option><option value="larga">Larga</option></select></label>
        </div>
        <h2>Cuerpo</h2>
        <label><span>Altura</span><input type="range" min="1.64" max="1.92" step="0.01" bind:value={def.cuerpo.altura} /><b>{def.cuerpo.altura.toFixed(2)} m</b></label>
        <label><span>Complexión</span><input type="range" min="0.85" max="1.2" step="0.01" bind:value={def.cuerpo.complexion} /></label>
        <label><span>Tipo de cuerpo</span><select bind:value={def.cuerpo.tipo}><option value="masculino">Masculino</option><option value="femenino">Femenino</option></select></label>
        <p class="nota">La cara solo se ve sin yelmo o con yelmos abiertos.</p>
      {/if}
    </div>
  </aside>

  <aside class="der">
    <section>
      <h2>Datos</h2>
      {#each barras as [k, n]}
        <div class="barra"><span>{n}</span><i><s style:width="{datos.proteccion[k]}%"></s></i><b>{datos.proteccion[k]}</b></div>
      {/each}
      <dl>
        <dt>Peso</dt><dd>{datos.peso} kg</dd>
        <dt>Movilidad</dt><dd>{datos.movilidad}</dd>
        <dt>Gasto de estamina</dt><dd>{datos.estamina} %</dd>
        <dt>Visión</dt><dd>{datos.vision}°</dd>
        <dt>Ruido</dt><dd>{datos.ruido} / 10</dd>
      </dl>
      <p class="nota" data-ms={ui.armeria.ms.toFixed(0)}>Forjado en {ui.armeria.ms.toFixed(0)} ms</p>
    </section>
    <section>
      <h2>Vista</h2>
      <div class="enfoques">
        {#each enfoques as [k, n]}<button onclick={() => acciones.armeriaEnfocar(k)}>{n}</button>{/each}
      </div>
    </section>
    <section>
      <h2>Prediseñados</h2>
      <div class="lista">
        {#each Object.values(PREDISENADOS) as p}<button class:activa={def.id === p.id} onclick={() => cargar(p)}>{p.nombre}</button>{/each}
      </div>
    </section>
    <section>
      <h2>Tus caballeros ({ui.caballeros.length}/{MAX_GUARDADOS})</h2>
      <div class="lista">
        {#each ui.caballeros as c}
          <span class="guardado">
            <button class:activa={def.id === c.id} onclick={() => cargar(c)}>{c.nombre}</button>
            <button class="x" title="Borrar" aria-label="Borrar {c.nombre}" onclick={() => borrar(c.id)}>×</button>
          </span>
        {:else}<p class="nota">Aún no has guardado ninguno.</p>{/each}
      </div>
    </section>
    <footer>
      <button class="principal" data-accion="usar" onclick={usar}>Usar en el duelo</button>
      <button data-accion="guardar" onclick={guardar}>Guardar</button>
      <button onclick={() => acciones.armeriaCarta($state.snapshot(def) as DefinicionCaballero)}>Exportar carta</button>
      <label class="boton">Importar carta<input type="file" accept="image/png" onchange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void importar(f); }} /></label>
      <button class="discreto" onclick={() => acciones.cerrarArmeria()}>Volver</button>
    </footer>
  </aside>
  {#if aviso}<div class="toast"><b>{aviso.texto}</b>{#if aviso.sub}<span>{aviso.sub}</span>{/if}</div>{/if}
  {#if arrastrando}<div class="soltar">Suelta la carta para importar al caballero</div>{/if}
</div>

<style>
  .armeria { position: fixed; inset: 0; pointer-events: none; display: flex; justify-content: space-between; padding: 18px; gap: 18px; }
  aside {
    pointer-events: auto; background: rgba(20, 17, 13, 0.88); border: 1px solid rgba(214, 178, 106, 0.22); border-radius: 4px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45); display: flex; flex-direction: column; max-height: calc(100vh - 36px); backdrop-filter: blur(4px);
  }
  .izq { width: 360px; }
  .der { width: 290px; padding: 16px 18px; gap: 16px; overflow-y: auto; }
  header { padding: 16px 18px 10px; border-bottom: 1px solid rgba(214, 178, 106, 0.18); }
  h1 { font-family: var(--serif); font-weight: 400; letter-spacing: 0.06em; margin: 0 0 8px; font-size: 30px; color: var(--tinta); }
  h2 { font: 600 11px/1 var(--sans); letter-spacing: 0.14em; text-transform: uppercase; color: var(--oro); margin: 6px 0 10px; }
  .nombre { width: 100%; font: 18px var(--serif); color: var(--tinta); background: transparent; border: 0; border-bottom: 1px dashed #4a4031; padding: 4px 0; }
  .nombre:focus { outline: none; border-bottom-color: var(--oro); }
  nav { display: flex; gap: 2px; padding: 8px 12px 0; }
  nav button { flex: 1; padding: 8px 4px; font-size: 12.5px; background: transparent; border-color: transparent; border-bottom: 2px solid transparent; border-radius: 0; }
  nav button.activa { color: var(--oro); border-bottom-color: var(--oro); }
  .cuerpo { overflow-y: auto; padding: 12px 18px 18px; display: flex; flex-direction: column; gap: 9px; }
  label { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 3px 10px; font-size: 13px; }
  label > span { grid-column: 1 / -1; color: var(--tinta-suave); font-size: 11.5px; }
  label.check { grid-template-columns: auto 1fr; }
  label.check > span { grid-column: auto; color: var(--tinta); font-size: 12.5px; }
  label b { font-weight: 500; font-size: 12px; min-width: 40px; text-align: right; }
  .ranura { grid-template-columns: 110px 1fr; }
  .ranura > span { grid-column: auto; }
  select { grid-column: 1 / -1; font: inherit; font-size: 12.5px; color: var(--tinta); background: #1f1b16; border: 1px solid #4a4031; border-radius: 3px; padding: 5px 6px; min-width: 0; }
  .ranura select { grid-column: auto; }
  input[type='range'] { accent-color: var(--oro); width: 100%; }
  input[type='checkbox'] { accent-color: var(--oro); }
  .dos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 10px; }
  .aviso { background: rgba(214, 178, 106, 0.1); border-left: 2px solid var(--oro); padding: 6px 10px; font-size: 12px; color: var(--tinta); }
  .aviso p { margin: 3px 0; }
  .nota { margin: 0; font-size: 11.5px; color: #8f856f; }
  .tintes { display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; color: var(--tinta-suave); }
  .muestras { display: flex; gap: 6px; flex-wrap: wrap; }
  .muestra { width: 26px; height: 26px; padding: 0; border-radius: 50%; border: 2px solid #2a241c; }
  .muestra.activa { border-color: var(--oro); box-shadow: 0 0 0 2px rgba(214, 178, 106, 0.3); }
  .blason { display: grid; grid-template-columns: 110px 1fr; gap: 12px; align-items: center; }
  .blason :global(svg) { width: 110px; height: auto; filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.5)); }
  .blasonado { font-family: var(--serif); font-style: italic; font-size: 14px; color: var(--tinta); margin: 0; }
  .casas { display: flex; flex-wrap: wrap; gap: 6px; }
  .casas button { padding: 6px 10px; font-size: 12px; }
  .barra { display: grid; grid-template-columns: 64px 1fr 30px; align-items: center; gap: 8px; font-size: 12.5px; color: var(--tinta-suave); margin-bottom: 6px; }
  .barra i { height: 6px; background: #3a3126; border-radius: 3px; overflow: hidden; }
  .barra s { display: block; height: 100%; background: var(--oro); }
  .barra b { font-weight: 500; text-align: right; color: var(--tinta); font-variant-numeric: tabular-nums; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 10px 0 6px; font-size: 12.5px; }
  dt { color: var(--tinta-suave); }
  dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .enfoques, .lista { display: flex; flex-wrap: wrap; gap: 5px; }
  .enfoques button, .lista button { padding: 6px 9px; font-size: 12px; }
  .lista button.activa { border-color: var(--oro); color: var(--oro); }
  .guardado { display: inline-flex; }
  .guardado .x { padding: 6px 7px; border-left: 0; color: #a07060; }
  footer { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 8px; border-top: 1px solid rgba(214, 178, 106, 0.18); }
  button, .boton {
    font: 500 13px/1 var(--sans); color: var(--tinta); background: #221d17; border: 1px solid #4a4031;
    padding: 9px 12px; border-radius: 3px; cursor: pointer;
  }
  .boton { display: inline-block; }
  .boton input { display: none; }
  button:hover, .boton:hover { border-color: var(--oro); }
  button.principal { background: var(--oro); color: #1a140c; border-color: var(--oro); font-weight: 600; width: 100%; }
  button.discreto { background: transparent; color: var(--tinta-suave); }
  .toast {
    position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); background: rgba(20, 17, 13, 0.95); border: 1px solid var(--oro);
    padding: 10px 16px; border-radius: 3px; display: flex; flex-direction: column; gap: 3px; align-items: center; font-size: 13px;
  }
  .toast span { color: var(--tinta-suave); font-size: 12px; }
  .soltar {
    position: fixed; inset: 40px; border: 2px dashed var(--oro); border-radius: 8px; display: grid; place-items: center;
    font: 22px var(--serif); color: var(--tinta); background: rgba(10, 8, 6, 0.6); pointer-events: none;
  }
  .ficha { display: grid; gap: 3px; margin: 4px 0 12px; padding: 10px 12px; background: rgba(0, 0, 0, 0.25); border: 1px solid #3d352a; border-radius: 3px; font-size: 12px; }
  .ficha div { display: flex; justify-content: space-between; gap: 10px; }
  .ficha span { color: var(--tinta-suave); }
  .ficha b { font-weight: 500; color: var(--tinta); text-align: right; }
</style>
