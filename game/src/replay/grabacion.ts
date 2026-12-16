import { compactar, expandir, type Comando, type ComandoCompacto } from '../core/comandos.ts';
import { Duelo, type ConfigDuelo } from '../modes/duelo.ts';

/** Una repetición es la configuración, la semilla y los comandos de cada paso: nada más. */
export interface Grabacion {
  version: 1;
  config: ConfigDuelo;
  comandos: [ComandoCompacto, ComandoCompacto][];
  /** Huellas de control cada 60 pasos, para comprobar que la reproducción es idéntica. */
  huellas: Record<number, string>;
}

export class Grabador {
  readonly grabacion: Grabacion;
  constructor(config: ConfigDuelo) {
    this.grabacion = { version: 1, config: structuredClone(config), comandos: [], huellas: {} };
  }
  anotar(comandos: readonly [Comando, Comando], dueloTrasPaso: Duelo): void {
    this.grabacion.comandos.push([compactar(comandos[0]), compactar(comandos[1])]);
    if (dueloTrasPaso.tick % 60 === 0) this.grabacion.huellas[dueloTrasPaso.tick] = dueloTrasPaso.huella();
  }
}

/** Reproduce una grabación paso a paso (para verla) o entera (para comprobarla). */
export class Reproductor {
  readonly duelo: Duelo;
  indice = 0;
  divergencias: number[] = [];
  constructor(readonly grabacion: Grabacion) {
    this.duelo = new Duelo(grabacion.config);
  }
  get terminado(): boolean {
    return this.indice >= this.grabacion.comandos.length;
  }
  paso(): void {
    const k = this.grabacion.comandos[this.indice++];
    if (!k) return;
    this.duelo.paso([expandir(k[0]), expandir(k[1])]);
    const esperada = this.grabacion.huellas[this.duelo.tick];
    if (esperada && esperada !== this.duelo.huella()) this.divergencias.push(this.duelo.tick);
  }
  reproducirTodo(): string {
    while (!this.terminado) this.paso();
    return this.duelo.huella();
  }
}
