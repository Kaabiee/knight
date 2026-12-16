import type { Vec3 } from '../core/eventos.ts';

/**
 * Sonidos provisionales sintetizados con Web Audio (F1): sin sonido el combate se lee peor.
 * En F9 se cambian por grabaciones reales; las llamadas se quedan igual.
 */
export class Sonidos {
  private ctx: AudioContext | null = null;
  private maestro!: GainNode;
  private ruido!: AudioBuffer;
  volumen = 0.7;

  /** El navegador solo deja crear el audio tras un gesto del jugador. */
  activar(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.maestro = this.ctx.createGain();
    this.maestro.gain.value = this.volumen;
    const comp = this.ctx.createDynamicsCompressor();
    this.maestro.connect(comp).connect(this.ctx.destination);
    const n = this.ctx.sampleRate;
    this.ruido = this.ctx.createBuffer(1, n, n);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  oyente(pos: Vec3, yaw: number): void {
    const c = this.ctx;
    if (!c) return;
    const l = c.listener;
    const t = c.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos.x, t); l.positionY.setValueAtTime(pos.y, t); l.positionZ.setValueAtTime(pos.z, t);
      l.forwardX.setValueAtTime(-Math.sin(yaw), t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(-Math.cos(yaw), t);
      l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
    }
  }

  private salida(pos?: Vec3): AudioNode {
    const c = this.ctx!;
    if (!pos) return this.maestro;
    const p = c.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 1.5;
    p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    p.connect(this.maestro);
    return p;
  }

  private golpeRuido(dest: AudioNode, t: number, dur: number, frec: number, q: number, vol: number, tipo: BiquadFilterType = 'bandpass'): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.ruido;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = tipo;
    f.frequency.value = frec;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 0.5, dur + 0.05);
  }

  /** Campana metálica: parciales inarmónicos con caída rápida. */
  private campana(dest: AudioNode, t: number, base: number, dur: number, vol: number): void {
    const c = this.ctx!;
    for (const [k, a] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * k * (1 + (Math.random() - 0.5) * 0.02);
      const g = c.createGain();
      g.gain.setValueAtTime(vol * a, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur / k ** 0.3);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }

  golpe(material: string, fuerte: boolean, pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    const v = fuerte ? 1 : 0.6;
    if (material === 'placas') {
      this.campana(d, t, 520 + Math.random() * 120, 0.5, 0.25 * v);
      this.golpeRuido(d, t, 0.08, 2500, 1.2, 0.6 * v);
    } else if (material === 'malla') {
      this.golpeRuido(d, t, 0.18, 4200, 0.8, 0.5 * v);
      this.golpeRuido(d, t, 0.1, 900, 1, 0.5 * v);
    } else {
      this.golpeRuido(d, t, 0.14, 380, 1.4, 1.0 * v, 'lowpass');
      this.golpeRuido(d, t, 0.06, 1500, 1, 0.4 * v);
    }
  }

  bloqueo(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.campana(d, t, 880 + Math.random() * 80, 0.7, 0.22);
    this.golpeRuido(d, t, 0.05, 3000, 0.9, 0.7);
  }

  parada(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.campana(d, t, 1250, 1.1, 0.28);
    this.campana(d, t + 0.015, 1660, 0.9, 0.12);
    this.golpeRuido(d, t, 0.3, 6500, 2, 0.25, 'highpass');
  }

  /** Dos hojas que chocan en el aire: un tañido agudo y largo. */
  choque(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.campana(d, t, 1480 + Math.random() * 200, 1.3, 0.24);
    this.campana(d, t + 0.01, 2210, 0.8, 0.1);
    this.golpeRuido(d, t, 0.12, 5200, 1.5, 0.3, 'highpass');
  }

  /** El filo que resbala sobre la placa: un chirrido corto. */
  resbalon(pos: Vec3): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, d = this.salida(pos);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(2600, t);
    o.frequency.exponentialRampToValueAtTime(1200, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 3000;
    f.Q.value = 3;
    o.connect(f).connect(g).connect(d);
    o.start(t);
    o.stop(t + 0.3);
    this.golpeRuido(d, t, 0.2, 4800, 2.5, 0.25, 'highpass');
  }

  /** Arma que sale volando al desarmar. */
  desarme(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.campana(d, t, 990, 0.9, 0.25);
    this.golpeRuido(d, t, 0.08, 2200, 1, 0.5);
  }

  /** El escudo para el golpe sin que el defensor bloquee. */
  cubierto(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.golpeRuido(d, t, 0.16, 520, 1.2, 0.9, 'lowpass');
    this.campana(d, t, 420, 0.3, 0.08);
  }

  /** Un arma que cae al suelo. */
  armaCae(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.campana(d, t, 760, 0.35, 0.12);
    this.campana(d, t + 0.12, 700, 0.25, 0.07);
    this.golpeRuido(d, t, 0.1, 700, 1, 0.35, 'lowpass');
  }

  silbido(pos: Vec3): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, d = this.salida(pos);
    const s = c.createBufferSource();
    s.buffer = this.ruido;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.12);
    f.frequency.exponentialRampToValueAtTime(700, t + 0.22);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    s.connect(f).connect(g).connect(d);
    s.start(t, Math.random(), 0.3);
  }

  patada(acierto: boolean, pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    if (acierto) {
      this.golpeRuido(d, t, 0.16, 160, 1.2, 1.2, 'lowpass');
      this.campana(d, t, 300, 0.25, 0.08);
    } else {
      this.golpeRuido(d, t, 0.12, 700, 1, 0.15);
    }
  }

  caida(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.golpeRuido(d, t, 0.4, 120, 0.8, 1.2, 'lowpass');
    this.golpeRuido(d, t + 0.08, 0.5, 2600, 0.7, 0.35);
    this.campana(d, t + 0.05, 340, 0.8, 0.1);
  }

  /** Campana de inicio de asalto. */
  inicioAsalto(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.campana(this.maestro, t, 392, 2.2, 0.18);
    this.campana(this.maestro, t + 0.35, 392, 2.2, 0.14);
  }

  esquiva(pos: Vec3): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.salida(pos);
    this.golpeRuido(d, t, 0.18, 260, 0.7, 0.35, 'lowpass');
  }

  private multitud: { g: GainNode; f1: BiquadFilterNode; f2: BiquadFilterNode } | null = null;

  /**
   * Murmullo del público (F4): ruido filtrado en dos bandas, como muchas voces lejanas. Con el ánimo
   * (0–1) sube el volumen y se aclara (gritos). En F9 se cambia por grabaciones reales.
   */
  publico(animo: number): void {
    const c = this.ctx;
    if (!c) return;
    if (!this.multitud) {
      const s = c.createBufferSource();
      s.buffer = this.ruido;
      s.loop = true;
      const f1 = c.createBiquadFilter();
      f1.type = 'bandpass'; f1.frequency.value = 420; f1.Q.value = 0.6;
      const f2 = c.createBiquadFilter();
      f2.type = 'peaking'; f2.frequency.value = 1100; f2.Q.value = 1.2; f2.gain.value = 0;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f1).connect(f2).connect(g).connect(this.maestro);
      s.start();
      this.multitud = { g, f1, f2 };
    }
    const t = c.currentTime;
    const m = this.multitud;
    m.g.gain.setTargetAtTime(0.05 + animo * 0.42, t, 0.25);
    m.f1.frequency.setTargetAtTime(380 + animo * 520, t, 0.3);
    m.f2.gain.setTargetAtTime(animo * 9, t, 0.3);
  }
}
