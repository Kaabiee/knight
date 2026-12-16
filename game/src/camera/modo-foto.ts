import * as THREE from 'three/webgpu';
import GUI from 'lil-gui';
import type { PipelineRender } from '../render/pipeline.ts';

/**
 * Modo foto básico (F2): distancia focal, apertura, foco, exposición y gradación;
 * exportación a PNG y grabación de clips (webm). El modo foto completo llega en F10.
 */
export class ModoFoto {
  readonly params = {
    focal: 50, // mm (sensor de 35 mm)
    apertura: 4, // f/
    foco: 2.5, // m
    exposicion: 0, // EV
    profundidad: false, // en vivo (cuesta ~14 ms de GPU)
    desenfoqueEnFoto: true, // la foto PNG sí lo lleva
    grano: 0.025,
    vineta: 0.3,
    calidez: 0.15,
    saturacion: 1.0,
    contraste: 1.05,
  };
  readonly gui: GUI;
  private grabando = false;
  private exposicionBase: number;

  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly camara: THREE.PerspectiveCamera,
    private pipeline: PipelineRender,
    private readonly guardar: (nombre: string, datos: Blob) => Promise<void>,
    titulo = 'Modo foto',
  ) {
    this.exposicionBase = renderer.toneMappingExposure;
    const p = this.params;
    this.gui = new GUI({ title: titulo });
    this.gui.add(p, 'focal', 14, 200, 1).name('Distancia focal (mm)').onChange(() => this.aplicar()).listen();
    this.gui.add(p, 'apertura', 1.4, 22, 0.1).name('Apertura (f/)').onChange(() => this.aplicar()).listen();
    this.gui.add(p, 'foco', 0.3, 30, 0.01).name('Foco (m)').onChange(() => this.aplicar()).listen();
    this.gui.add(p, 'profundidad').name('Desenfoque en vivo').onChange(() => this.aplicar());
    this.gui.add(p, 'desenfoqueEnFoto').name('Desenfoque en la foto');
    this.gui.add(p, 'exposicion', -3, 3, 0.05).name('Exposición (EV)').onChange(() => this.aplicar());
    const g = this.gui.addFolder('Revelado');
    g.add(p, 'calidez', -1, 1, 0.01).name('Calidez').onChange(() => this.aplicar());
    g.add(p, 'saturacion', 0, 1.6, 0.01).name('Saturación').onChange(() => this.aplicar());
    g.add(p, 'contraste', 0.6, 1.6, 0.01).name('Contraste').onChange(() => this.aplicar());
    g.add(p, 'vineta', 0, 0.8, 0.01).name('Viñeta').onChange(() => this.aplicar());
    g.add(p, 'grano', 0, 0.12, 0.001).name('Grano').onChange(() => this.aplicar());
    g.close();
    this.gui.add({ foto: () => this.foto() }, 'foto').name('Foto (PNG)');
    this.gui.add({ clip: () => this.grabar(10) }, 'clip').name('Grabar clip de 10 s');
    this.aplicar();
  }

  cambiarPipeline(p: PipelineRender): void {
    this.pipeline = p;
    this.aplicar();
  }

  /** Enfoca a la distancia del objeto que hay en el centro de la imagen. */
  enfocarEn(punto: THREE.Vector3): void {
    this.params.foco = this.camara.position.distanceTo(punto);
    this.aplicar();
  }

  aplicar(): void {
    const p = this.params, a = this.pipeline.ajustes;
    // Campo de visión vertical de un sensor de 24 mm de alto.
    this.camara.fov = THREE.MathUtils.radToDeg(2 * Math.atan(24 / (2 * p.focal)));
    this.camara.updateProjectionMatrix();
    this.renderer.toneMappingExposure = this.exposicionBase * 2 ** p.exposicion;
    a.dofFoco.value = p.foco;
    // Profundidad de campo óptica: 2·N·c·u²/f² (círculo de confusión de 0.03 mm en 35 mm).
    // El nodo de Three pide la distancia a la que el desenfoque es total: se usa varias veces esa cifra.
    const f = p.focal / 1000;
    const profundidad = (2 * p.apertura * 0.00003 * p.foco * p.foco) / (f * f);
    a.dofFocal.value = Math.max(0.25, profundidad * 8);
    a.dofBokeh.value = THREE.MathUtils.clamp(12 / p.apertura, 0.4, 8);
    a.grano.value = p.grano;
    a.vineta.value = p.vineta;
    a.calidez.value = p.calidez;
    a.saturacion.value = p.saturacion;
    a.contraste.value = p.contraste;
    this.pipeline.activarDOF(p.profundidad);
  }

  async foto(): Promise<void> {
    const conDOF = this.params.desenfoqueEnFoto && !this.params.profundidad;
    if (conDOF) this.pipeline.activarDOF(true);
    // Unos cuadros para que el antialiasing temporal se asiente con el desenfoque.
    for (let i = 0; i < 12; i++) await new Promise<void>((ok) => requestAnimationFrame(() => ok()));
    const blob = await new Promise<Blob | null>((ok) => this.renderer.domElement.toBlob(ok, 'image/png'));
    if (conDOF) this.pipeline.activarDOF(false);
    if (blob) await this.guardar(`foto-${marca()}.png`, blob);
  }

  /** Graba el lienzo con MediaRecorder (webm). La exportación a MP4 con WebCodecs llega en F10. */
  async grabar(segundos: number): Promise<void> {
    if (this.grabando) return;
    this.grabando = true;
    const flujo = this.renderer.domElement.captureStream(60);
    const tipo = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const rec = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 16_000_000 });
    const trozos: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);
    const fin = new Promise<void>((ok) => (rec.onstop = () => ok()));
    rec.start(500);
    await new Promise((ok) => setTimeout(ok, segundos * 1000));
    rec.stop();
    await fin;
    this.grabando = false;
    await this.guardar(`clip-${marca()}.webm`, new Blob(trozos, { type: 'video/webm' }));
  }
}

function marca(): string {
  return new Date().toISOString().slice(0, 19).replaceAll(':', '-');
}

/** Descarga un archivo en el navegador (en la demo publicada no hay plugin "guardar"). */
export async function descargar(nombre: string, datos: Blob): Promise<void> {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(datos);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
