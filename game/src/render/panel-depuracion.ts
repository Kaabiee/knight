import type * as THREE from 'three/webgpu';

export interface Estadisticas {
  fps: number;
  cpuMs: number;
  gpuMs: number | null;
  memoriaJsMb: number | null;
  memoriaGpuMb: number;
  llamadas: number;
  triangulos: number;
  backend: string;
}

/**
 * Panel de depuración (sección 17, principio 5): FPS, milisegundos de CPU y GPU, memoria,
 * llamadas de dibujo y triángulos. Se muestra u oculta con la tecla ` (a la izquierda del 1).
 */
export class PanelDepuracion {
  readonly el: HTMLDivElement;
  readonly stats: Estadisticas;
  visible = true;
  private cuadros = 0;
  private acumCpu = 0;
  private desde = performance.now();
  private inicioCuadro = 0;
  private resolviendo = false;
  private cuadrosDesdeGpu = 0;
  private extras = new Map<string, string>();
  /** Duraciones de cada cuadro (ms), para el informe de rendimiento. */
  readonly tiemposCuadro: number[] = [];
  private ultimoCuadro = 0;
  grabarTiempos = false;

  constructor(private readonly renderer: THREE.WebGPURenderer, backend: string, private readonly gpuTiempos: boolean) {
    this.el = document.createElement('div');
    this.el.className = 'panel-depuracion';
    document.body.appendChild(this.el);
    this.stats = { fps: 0, cpuMs: 0, gpuMs: null, memoriaJsMb: null, memoriaGpuMb: 0, llamadas: 0, triangulos: 0, backend };
    (window as unknown as { __liza: Record<string, unknown> }).__liza ??= {};
    (window as unknown as { __liza: Record<string, unknown> }).__liza.stats = this.stats;
    (window as unknown as { __liza: Record<string, unknown> }).__liza.panel = this;
  }

  alternar(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? '' : 'none';
  }

  ponerExtra(clave: string, valor: string): void {
    this.extras.set(clave, valor);
  }

  inicio(): void {
    this.inicioCuadro = performance.now();
    if (this.grabarTiempos && this.ultimoCuadro) this.tiemposCuadro.push(this.inicioCuadro - this.ultimoCuadro);
    this.ultimoCuadro = this.inicioCuadro;
  }

  fin(): void {
    const ahora = performance.now();
    this.acumCpu += ahora - this.inicioCuadro;
    this.cuadros++;
    const info = this.renderer.info.render as { drawCalls?: number; calls?: number; triangles: number };
    this.stats.llamadas = info.drawCalls ?? 0;
    this.stats.triangulos = info.triangles;
    this.cuadrosDesdeGpu++;
    if (this.gpuTiempos && !this.resolviendo && this.cuadros % 10 === 0) {
      this.resolviendo = true;
      // Three suma todas las consultas desde la última lectura: se divide por los cuadros que abarcan.
      const n = this.cuadrosDesdeGpu;
      this.cuadrosDesdeGpu = 0;
      this.renderer.resolveTimestampsAsync('render').then((ms) => {
        if (typeof ms === 'number' && ms > 0) this.stats.gpuMs = ms / Math.max(1, n);
        this.resolviendo = false;
      }).catch(() => (this.resolviendo = false));
    }
    if (ahora - this.desde >= 500) {
      const seg = (ahora - this.desde) / 1000;
      this.stats.fps = this.cuadros / seg;
      this.stats.cpuMs = this.acumCpu / this.cuadros;
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      this.stats.memoriaJsMb = mem ? mem.usedJSHeapSize / 1048576 : null;
      this.stats.memoriaGpuMb = ((this.renderer.info.memory as { total?: number }).total ?? 0) / 1048576;
      this.cuadros = 0;
      this.acumCpu = 0;
      this.desde = ahora;
      if (this.visible) this.dibujar();
    }
  }

  private dibujar(): void {
    const s = this.stats;
    const f = (n: number | null, d = 1) => (n === null ? '—' : n.toFixed(d));
    const color = s.fps >= 58 ? 'ok' : s.fps >= 45 ? 'medio' : 'mal';
    const extras = [...this.extras].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    this.el.innerHTML = `
      <div class="fps ${color}">${f(s.fps, 0)} <small>FPS</small></div>
      <div><span>CPU</span><b>${f(s.cpuMs, 2)} ms</b></div>
      <div><span>GPU</span><b>${s.gpuMs === null ? '—' : f(s.gpuMs, 2) + ' ms'}</b></div>
      <div><span>Llamadas</span><b>${s.llamadas}</b></div>
      <div><span>Triángulos</span><b>${s.triangulos.toLocaleString('es')}</b></div>
      <div><span>Memoria JS</span><b>${s.memoriaJsMb === null ? '—' : f(s.memoriaJsMb, 0) + ' MB'}</b></div>
      <div><span>Memoria GPU</span><b>${f(s.memoriaGpuMb, 0)} MB</b></div>
      <div><span>Motor</span><b>${s.backend}</b></div>${extras}`;
  }
}
