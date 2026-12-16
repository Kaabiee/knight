/**
 * El heraldo (provisional, F7): anuncia los combates del torneo con la voz sintética del navegador
 * (Web Speech API), en español si hay una voz instalada. En la F9 se sustituirá por voz grabada.
 */
export class Heraldo {
  volumen = 0.8;
  private voz: SpeechSynthesisVoice | null = null;

  constructor() {
    if (typeof speechSynthesis === 'undefined') return;
    const elegir = () => {
      const voces = speechSynthesis.getVoices();
      this.voz = voces.find((v) => v.lang === 'es-ES') ?? voces.find((v) => v.lang.startsWith('es')) ?? null;
    };
    elegir();
    speechSynthesis.addEventListener?.('voiceschanged', elegir);
  }

  decir(texto: string): void {
    if (typeof speechSynthesis === 'undefined' || this.volumen <= 0) return;
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'es-ES';
    if (this.voz) u.voice = this.voz;
    u.rate = 0.92;
    u.pitch = 0.8;
    u.volume = this.volumen;
    speechSynthesis.speak(u);
  }

  callar(): void {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
}
