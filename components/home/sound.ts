/** Tiny synthesized sound kit: no audio files, everything is generated with WebAudio. Off until the visitor turns it on. */
export class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  on = false;
  private rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private noise: AudioBuffer | null = null;

  /** create the shared AudioContext on first use (must follow a user gesture) */
  ensure() {
    if (!this.ctx) {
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
    void this.ctx.resume();
    return this.ctx;
  }

  enable(v: boolean) {
    this.on = v;
    if (v) this.ensure();
  }

  get noiseBuffer() { return this.noise; }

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
  /** explicit, user-triggered instruments play even when ambient fx are off */
  private force<T>(f: () => T) { const was = this.on; this.ensure(); this.on = true; try { return f(); } finally { this.on = was; } }
  dingDong() { this.force(() => { this.tone(784, 0.9, "sine", 0.22); this.tone(622, 1.2, "sine", 0.22, undefined, 0.45); }); }
  strum() { this.force(() => [62, 64, 66, 69, 71, 74].forEach((m, i) => { const f = 440 * Math.pow(2, (m - 69) / 12); this.tone(f, 1.4, "triangle", 0.12, f * 0.998, i * 0.045); this.tone(f * 2, 0.6, "sine", 0.03, undefined, i * 0.045); })); }
  thud() { this.tone(110, 0.25, "sine", 0.35, 55); this.hiss(0.15, 400, 1, 0.1); }
  rip() { this.hiss(0.25, 2600, 0.6, 0.18, "highpass"); }
  flick() { this.tone(1800, 0.03, "square", 0.06); }
  tune() { this.hiss(0.6, 1200, 6, 0.12); this.tone(900, 0.5, "sine", 0.05, 1500); }
  pour() { this.hiss(1.2, 900, 2, 0.12); this.tone(520, 0.3, "sine", 0.05, 780, 1.1); }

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

/* ───────────────────────── generative music ─────────────────────────
 * "Veranda lo-fi": a slow, warm loop in raga Mohanam (the major pentatonic, S R2 G3 P D2),
 * built live with WebAudio so there are no files and no licensing.
 * Layers: soft pad chords · plucked veena-like melody with tape echo · round bass ·
 * hushed tabla-ish pulse · birds by day / crickets by night.
 */
const MOHANAM = [0, 2, 4, 7, 9]; // semitones above Sa
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private echo: DelayNode | null = null;
  private verb: ConvolverNode | null = null;
  private timer: number | null = null;
  private next = 0; // next 8th-note time
  private step = 0;
  private melody = 2;
  playing = false;
  night = 0;
  private tempo = 74;

  constructor(private sfx: Sfx) {}

  private build() {
    const ctx = this.sfx.ensure();
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 5200; // a touch of tape warmth
    this.out.connect(lp).connect(ctx.destination);
    // room reverb from a generated impulse
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.32;
    this.verb.connect(vg).connect(this.out);
    // tape echo for the plucks
    this.echo = ctx.createDelay(1.5);
    this.echo.delayTime.value = (60 / this.tempo) * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const ef = ctx.createBiquadFilter(); ef.type = "lowpass"; ef.frequency.value = 2400;
    this.echo.connect(ef).connect(fb).connect(this.echo);
    const eg = ctx.createGain(); eg.gain.value = 0.35;
    ef.connect(eg).connect(this.out);
  }

  start() {
    if (this.playing) return;
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    this.playing = true;
    this.out!.gain.cancelScheduledValues(ctx.currentTime);
    this.out!.gain.setTargetAtTime(0.55, ctx.currentTime, 1.2);
    this.next = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 90);
  }

  stop() {
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    this.out!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
    if (this.timer) window.clearInterval(this.timer); // already-scheduled notes ring out under the fade
    this.timer = null;
  }

  private voice(type: OscillatorType, f: number, t: number, a: number, hold: number, r: number, peak: number, dest: AudioNode, detune = 0, cutoff = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    let node: AudioNode = o;
    if (cutoff) { const f2 = ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.value = cutoff; o.connect(f2); node = f2; }
    node.connect(g).connect(dest);
    o.start(t); o.stop(t + a + hold + r + 0.05);
    return o;
  }

  private schedule() {
    const ctx = this.ctx!;
    const eighth = 60 / this.tempo / 2;
    while (this.next < ctx.currentTime + 0.35) {
      this.play(this.next, this.step, eighth);
      this.next += eighth * (this.step % 2 ? 0.92 : 1.08); // lazy swing
      this.step = (this.step + 1) % 64;
    }
  }

  private play(t: number, s: number, e: number) {
    const out = this.out!, verb = this.verb!, echo = this.echo!;
    const n = this.night;
    const sa = 62; // D
    // I – vi – IV – V by day; vi – IV – I – V (moodier) by night. Each chord 2 bars (16 eighths)
    const prog = n > 0.5 ? [[-3, 0, 4], [5, 9, 12], [0, 4, 7], [7, 11, 14]] : [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]];
    const chord = prog[Math.floor(s / 16) % 4];
    const bar = s % 16;

    // pad: on each chord change, three detuned soft saws through a low filter, into reverb
    if (bar === 0) for (const iv of chord) for (const dt of [-7, 7]) this.voice("sawtooth", midi(sa - 12 + iv), t, 1.6, e * 13, 2.4, 0.016, verb, dt, n > 0.5 ? 650 : 900);
    // bass: root on beats 1 and the "and" of 2
    if (bar === 0 || bar === 3 || bar === 8 || bar === 11) this.voice("sine", midi(sa - 24 + chord[0]), t, 0.02, e * 1.2, 0.5, bar % 8 === 0 ? 0.2 : 0.12, out);
    // hushed tabla-ish: deep "dha" on 1, "na" ticks on offbeats
    if (bar % 8 === 0) { const o = this.voice("sine", 150, t, 0.005, 0.02, 0.35, 0.22, out); o.frequency.exponentialRampToValueAtTime(70, t + 0.25); }
    if (bar % 4 === 2 && Math.random() > 0.2) { const o = this.voice("triangle", 520, t, 0.002, 0.01, 0.12, 0.05, out); o.frequency.exponentialRampToValueAtTime(360, t + 0.1); }
    if (bar % 2 === 1) this.shaker(t, 0.018 * (1 - n * 0.5));
    // melody: veena-ish plucks walking the Mohanam scale, sparse and lazy
    const density = n > 0.5 ? 0.35 : 0.55;
    if (Math.random() < density && !(bar % 16 === 15)) {
      this.melody = Math.max(0, Math.min(9, this.melody + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      const deg = this.melody % 5, oct = Math.floor(this.melody / 5);
      const f = midi(sa + 12 + MOHANAM[deg] + oct * 12);
      const p = this.voice("triangle", f, t, 0.004, 0.02, 0.9, 0.07, out);
      p.frequency.setValueAtTime(f * 0.985, t); p.frequency.exponentialRampToValueAtTime(f, t + 0.06); // the little meend slide
      this.voice("sine", f * 2, t, 0.003, 0.01, 0.4, 0.025, echo);
      this.voice("triangle", f, t, 0.004, 0.02, 0.9, 0.03, echo);
    }
    // ambience
    if (n < 0.5 && Math.random() < 0.025) this.bird(t);
    if (n > 0.5 && bar % 2 === 0 && Math.random() < 0.7) this.cricket(t);
  }

  private shaker(t: number, peak: number) {
    const ctx = this.ctx!, nb = this.sfx.noiseBuffer;
    if (!nb) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nb; f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t, Math.random()); s.stop(t + 0.12);
  }

  private bird(t: number) {
    const base = 2600 + Math.random() * 1400;
    for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) {
      const o = this.voice("sine", base, t + k * 0.11, 0.01, 0.03, 0.06, 0.02, this.verb!);
      o.frequency.setValueAtTime(base, t + k * 0.11);
      o.frequency.exponentialRampToValueAtTime(base * 1.35, t + k * 0.11 + 0.07);
    }
  }

  private cricket(t: number) {
    for (let k = 0; k < 3; k++) this.voice("sine", 4600, t + k * 0.03, 0.004, 0.008, 0.015, 0.006, this.out!);
  }
}
