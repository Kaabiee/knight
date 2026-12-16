<script lang="ts">
  import { ui } from './estado.svelte.ts';
  import type { DireccionAtaque } from '../core/comandos.ts';

  const h = $derived(ui.hud);
  // El golpe del rival hacia su derecha llega por TU izquierda: el indicador se dibuja en espejo.
  const ladoRival = (d: DireccionAtaque | null) =>
    d === 'derecha' ? 'izquierda' : d === 'izquierda' ? 'derecha' : d;
  const flechas = ['arriba', 'derecha', 'abajo', 'izquierda'] as const;
  let mensajeVisible = $state(false);
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (ui.mensaje.id === 0) return;
    void ui.mensaje.id;
    mensajeVisible = true;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => (mensajeVisible = false), 1300);
  });
</script>

<div class="hud">
  <!-- Rival -->
  <div class="rival">
    <div class="nombre">{h.rival.nombre}</div>
    <div class="barra vida"><i style="width:{h.rival.vida}%"></i></div>
    <div class="barra estamina fina"><i style="width:{h.rival.estamina}%"></i></div>
  </div>

  <!-- Asaltos -->
  <div class="asaltos">
    <span class="marcas">{#each [0, 1] as k}<b class:ganado={h.victorias[0] > k}></b>{/each}</span>
    <span class="asalto">Asalto {h.asalto}</span>
    <span class="marcas">{#each [0, 1] as k}<b class:ganado={h.victorias[1] > k} class="rojo"></b>{/each}</span>
  </div>

  <!-- Jugador -->
  <div class="jugador">
    <div class="nombre">{h.jugador.nombre}</div>
    <div class="barra vida"><i style="width:{h.jugador.vida}%"></i></div>
    <div class="barra estamina"><i style="width:{h.jugador.estamina}%" class:baja={h.jugador.estamina < 20}></i></div>
  </div>

  <!-- Retícula: tu dirección (blanco) y el golpe del rival (rojo) -->
  {#if ui.modo === 'duelo'}
    <div class="reticula" class:bloqueando={h.bloqueando} class:contra={h.contraataque}>
      {#each flechas as f}
        <span class="flecha {f}" class:mia={h.miDir === f} class:peligro={ladoRival(h.dirRival) === f}></span>
      {/each}
      <span class="centro" class:peligro={h.dirRival === 'estocada'}></span>
      {#if h.fijado}<span class="fijado"></span>{/if}
    </div>
  {/if}

  {#if mensajeVisible && ui.mensaje.texto}
    {#key ui.mensaje.id}
      <div class="mensaje">
        <div class="texto">{ui.mensaje.texto}</div>
        {#if ui.mensaje.sub}<div class="subtexto">{ui.mensaje.sub}</div>{/if}
      </div>
    {/key}
  {/if}

  {#if ui.pantalla === 'juego' && ui.modo === 'duelo' && !h.capturado && !h.usandoMando}
    <div class="aviso">Haz clic para tomar el control</div>
  {/if}
  {#if ui.modo !== 'duelo'}
    <div class="modo">{ui.modo === 'repeticion' ? `Repetición · ${Math.round(ui.repeticion.progreso * 100)} %` : 'IA contra IA'} · V cambia la cámara · Esc para el menú</div>
  {/if}
  {#if ui.depuracion.camaraLenta !== 1}
    <div class="lenta">Cámara lenta ×{ui.depuracion.camaraLenta}</div>
  {/if}

  {#if ui.depuracion.panelIA && ui.depuracion.ia}
    {@const ia = ui.depuracion.ia}
    <div class="panel-ia">
      <h3>IA · {h.rival.nombre}</h3>
      <div><span>Intención</span><b>{ia.intencion}</b></div>
      <div><span>Ve de ti</span><b>{ia.vistoDelRival}</b></div>
      <div><span>Reacción</span><b>{ia.reaccionTicks} pasos ({Math.round((ia.reaccionTicks / 60) * 1000)} ms)</b></div>
      <div><span>Distancia</span><b>{ia.distancia.toFixed(2)} m</b></div>
      <div><span>Estado</span><b>{h.rival.estado}</b></div>
      {#each Object.entries(ia.puntajes).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)) as [k, v]}
        <div class="puntaje"><span>{k}</span><i style="width:{Math.min(100, (v ?? 0) * 50)}%"></i><b>{(v ?? 0).toFixed(2)}</b></div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .hud { position: fixed; inset: 0; pointer-events: none; font-family: var(--sans); }
  .nombre { font: 500 13px/1 var(--serif); letter-spacing: 0.08em; color: var(--tinta); margin-bottom: 6px; text-shadow: 0 1px 3px #000; }
  .barra { height: 9px; background: rgba(0, 0, 0, 0.55); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 1px; overflow: hidden; }
  .barra i { display: block; height: 100%; transition: width 120ms linear; }
  .vida i { background: linear-gradient(#c9483d, #8e2a22); }
  .estamina { height: 5px; margin-top: 4px; }
  .estamina i { background: linear-gradient(#e2cf8f, #b39a54); }
  .estamina i.baja { background: #e06a3a; }
  .fina { height: 3px; }
  .rival { position: absolute; top: 22px; left: 50%; transform: translateX(-50%); width: 360px; text-align: center; }
  .jugador { position: absolute; left: 32px; bottom: 30px; width: 300px; }
  .asaltos { position: absolute; top: 80px; left: 50%; transform: translateX(-50%); display: flex; gap: 14px; align-items: center; font: 12px var(--serif); color: var(--tinta-suave); letter-spacing: 0.1em; }
  .marcas { display: flex; gap: 5px; }
  .marcas b { width: 9px; height: 9px; border: 1px solid #8aa6d6; transform: rotate(45deg); }
  .marcas b.rojo { border-color: #d68a8a; }
  .marcas b.ganado { background: #8aa6d6; }
  .marcas b.rojo.ganado { background: #d68a8a; }

  .reticula { position: absolute; left: 50%; top: 50%; width: 84px; height: 84px; transform: translate(-50%, -50%); }
  .flecha { position: absolute; width: 0; height: 0; border: 7px solid transparent; opacity: 0.35; transition: opacity 80ms; }
  .flecha.arriba { left: 35px; top: 0; border-bottom: 11px solid #fff; border-top-width: 0; }
  .flecha.abajo { left: 35px; bottom: 0; border-top: 11px solid #fff; border-bottom-width: 0; }
  .flecha.izquierda { top: 35px; left: 0; border-right: 11px solid #fff; border-left-width: 0; }
  .flecha.derecha { top: 35px; right: 0; border-left: 11px solid #fff; border-right-width: 0; }
  .flecha.mia { opacity: 0.95; }
  .flecha.peligro { opacity: 1; filter: drop-shadow(0 0 6px #ff2a1a); }
  .flecha.arriba.peligro { border-bottom-color: #ff3b2b; }
  .flecha.abajo.peligro { border-top-color: #ff3b2b; }
  .flecha.izquierda.peligro { border-right-color: #ff3b2b; }
  .flecha.derecha.peligro { border-left-color: #ff3b2b; }
  .centro { position: absolute; left: 40px; top: 40px; width: 4px; height: 4px; border-radius: 50%; background: rgba(255, 255, 255, 0.8); }
  .centro.peligro { left: 34px; top: 34px; width: 16px; height: 16px; background: #ff3b2b; box-shadow: 0 0 10px #ff2a1a; }
  .reticula.bloqueando::after { content: ''; position: absolute; inset: 18px; border: 2px solid rgba(160, 200, 255, 0.7); border-radius: 50%; }
  .reticula.contra::before { content: ''; position: absolute; inset: 10px; border: 2px solid rgba(255, 215, 110, 0.9); border-radius: 50%; }
  .fijado { position: absolute; inset: -14px; border: 1px dashed rgba(255, 255, 255, 0.35); border-radius: 50%; }

  .mensaje { position: absolute; left: 0; right: 0; top: 30%; text-align: center; animation: entra 1.3s ease-out forwards; }
  .mensaje .texto { font: 400 42px/1 var(--serif); letter-spacing: 0.08em; color: var(--tinta); text-shadow: 0 2px 14px rgba(0, 0, 0, 0.8); }
  .mensaje .subtexto { margin-top: 8px; font: italic 16px var(--serif); color: var(--oro); text-shadow: 0 1px 6px #000; }
  @keyframes entra { 0% { opacity: 0; transform: scale(1.08); } 12% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; } }

  .aviso, .modo, .lenta { position: absolute; left: 50%; transform: translateX(-50%); font-size: 13px; color: var(--tinta); background: rgba(0, 0, 0, 0.55); padding: 7px 14px; border-radius: 3px; }
  .aviso { top: 70%; }
  .modo { bottom: 24px; color: var(--tinta-suave); }
  .lenta { top: 110px; color: var(--oro); }

  .panel-ia { position: absolute; left: 14px; top: 14px; width: 250px; padding: 10px 12px; background: rgba(10, 10, 10, 0.78); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px; font: 11px/1.5 ui-monospace, Menlo, monospace; color: #d9d4c8; }
  .panel-ia h3 { margin: 0 0 6px; font: 600 11px var(--sans); letter-spacing: 0.1em; text-transform: uppercase; color: var(--oro); }
  .panel-ia div { display: flex; justify-content: space-between; gap: 8px; }
  .panel-ia span { color: #8f897c; }
  .panel-ia .puntaje { position: relative; align-items: center; }
  .panel-ia .puntaje i { position: absolute; left: 88px; height: 4px; background: #6d8fc9; max-width: 110px; }
</style>
