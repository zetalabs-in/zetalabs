/** Tiny synthesized sound kit: no audio files, everything is generated with WebAudio. Off until the visitor turns it on. */
export class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  on = false;
  private rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private noise: AudioBuffer | null = null;

  enable(v: boolean) {
    this.on = v;
    if (v && !this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx) void (v ? this.ctx.resume() : this.ctx.suspend());
  }

  private env(g: GainNode, t: number, a: number, peak: number, r: number) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
  }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", peak = 0.3, glideTo?: number, delay = 0) {
    if (!this.on || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    this.env(g, t, 0.008, peak, dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(dur: number, freq: number, q: number, peak: number, type: BiquadFilterType = "bandpass", delay = 0) {
    if (!this.on || !this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    this.env(g, t, 0.02, peak, dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.1);
  }

  /** pencil scratching while a room sketches itself in */
  scribble() { for (let i = 0; i < 5; i++) this.hiss(0.09 + Math.random() * 0.06, 3200 + Math.random() * 2500, 2.5, 0.12, "bandpass", i * 0.11 + Math.random() * 0.05); }
  tap() { this.tone(880, 0.08, "triangle", 0.18, 660); }
  pop() { this.tone(520, 0.12, "sine", 0.25, 900); }
  page() { this.hiss(0.35, 1800, 0.7, 0.22); }
  chime() { [0, 4, 7, 12].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 1.2, "sine", 0.14, undefined, i * 0.07)); }
  bell() { this.tone(2093, 0.5, "triangle", 0.2, undefined, 0); this.tone(2093, 0.5, "triangle", 0.2, undefined, 0.18); }
  meow() { this.tone(700, 0.45, "sawtooth", 0.06, 420); this.tone(1050, 0.45, "sine", 0.08, 640); }
  plop() { this.tone(300, 0.2, "sine", 0.3, 1100); this.hiss(0.2, 900, 1, 0.08, "bandpass", 0.05); }
  whoosh() { this.hiss(0.5, 600, 0.5, 0.15, "lowpass"); }

  setRain(v: boolean) {
    if (!this.ctx || !this.master || !this.noise) return;
    if (v && !this.rain && this.on) {
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
      src.buffer = this.noise; src.loop = true;
      f.type = "lowpass"; f.frequency.value = 2600;
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(0.18, this.ctx.currentTime + 1.2);
      src.connect(f).connect(gain).connect(this.master);
      src.start();
      this.rain = { src, gain };
    } else if (!v && this.rain) {
      const r = this.rain;
      r.gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.8);
      setTimeout(() => r.src.stop(), 900);
      this.rain = null;
    }
  }
}
