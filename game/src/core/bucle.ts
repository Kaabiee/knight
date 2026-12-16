/**
 * Bucle de juego: la lógica avanza a pasos fijos (60 por segundo) y el dibujo interpola entre
 * el paso anterior y el actual con `alfa`. Así la simulación no depende de los FPS.
 */
export class BucleFijo {
  readonly dt: number;
  acumulado = 0;
  escalaTiempo = 1;
  pausado = false;
  private ultimo = -1;

  constructor(pasosPorSegundo: number, private readonly alPaso: () => void, private readonly alDibujar: (alfa: number, dtReal: number) => void) {
    this.dt = 1 / pasosPorSegundo;
  }

  cuadro(ahoraMs: number): void {
    const ahora = ahoraMs / 1000;
    const dtReal = this.ultimo < 0 ? 0 : Math.min(0.25, ahora - this.ultimo);
    this.ultimo = ahora;
    if (!this.pausado) {
      this.acumulado += dtReal * this.escalaTiempo;
      let n = 0;
      const max = Math.max(8, Math.ceil(this.escalaTiempo * 3));
      while (this.acumulado >= this.dt && n < max) {
        this.alPaso();
        this.acumulado -= this.dt;
        n++;
      }
      if (n === max) this.acumulado = 0; // no intentar recuperar si la pestaña se congeló
    }
    this.alDibujar(this.pausado ? 1 : this.acumulado / this.dt, dtReal);
  }
}
