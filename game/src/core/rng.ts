/** Generador pseudoaleatorio determinista (mulberry32). Misma semilla → misma secuencia. */
export class Rng {
  estado: number;
  constructor(semilla: number) {
    this.estado = semilla >>> 0;
  }
  siguiente(): number {
    this.estado = (this.estado + 0x6d2b79f5) >>> 0;
    let t = this.estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rango(min: number, max: number): number {
    return min + (max - min) * this.siguiente();
  }
  entero(min: number, maxIncl: number): number {
    return Math.floor(this.rango(min, maxIncl + 1));
  }
  prob(p: number): boolean {
    return this.siguiente() < p;
  }
  elegir<T>(opciones: readonly T[], pesos?: readonly number[]): T {
    if (!pesos) return opciones[Math.floor(this.siguiente() * opciones.length)]!;
    const total = pesos.reduce((a, b) => a + b, 0);
    let r = this.siguiente() * total;
    for (let i = 0; i < opciones.length; i++) {
      r -= pesos[i]!;
      if (r < 0) return opciones[i]!;
    }
    return opciones[opciones.length - 1]!;
  }
}
