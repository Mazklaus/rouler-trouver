/**
 * Ambiance de chaque région : un souffle de fond qui respire, et de petits évènements
 * (grincements, tic-tac, mouette lointaine…) placés au hasard dans l'espace stéréo.
 * Tout reste très bas : on doit les remarquer seulement si on tend l'oreille.
 */
import { envelope } from './synth';
import type { Ambience, AmbientEvent } from './themes';

export class AmbiencePlayer {
  private readonly bedFilter: BiquadFilterNode;
  private readonly bedGain: GainNode;
  private readonly swellLfo: OscillatorNode;
  private readonly swellDepth: GainNode;
  private ambience: Ambience | null = null;
  private readonly timers = new Map<AmbientEvent, number>();
  private tickPhase = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly reverb: AudioNode,
    private readonly noise: AudioBuffer,
  ) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    this.bedFilter = ctx.createBiquadFilter();
    this.bedFilter.type = 'lowpass';
    this.bedGain = ctx.createGain();
    this.bedGain.gain.value = 0;
    this.swellLfo = ctx.createOscillator();
    this.swellDepth = ctx.createGain();
    this.swellDepth.gain.value = 0;
    this.swellLfo.connect(this.swellDepth).connect(this.bedGain.gain);
    src.connect(this.bedFilter).connect(this.bedGain).connect(out);
    src.start();
    this.swellLfo.start();
  }

  set(ambience: Ambience): void {
    if (this.ambience === ambience) return;
    this.ambience = ambience;
    const t = this.ctx.currentTime;
    const { cutoff, gain, swell } = ambience.bed;
    this.bedFilter.frequency.setTargetAtTime(cutoff, t, 1.5);
    this.bedGain.gain.setTargetAtTime(gain * 0.6, t, 1.5);
    this.swellDepth.gain.setTargetAtTime(gain * 0.4, t, 1.5);
    this.swellLfo.frequency.setTargetAtTime(1 / swell, t, 0.5);
    this.timers.clear();
    for (const [e, perMin] of Object.entries(ambience.events) as [AmbientEvent, number][]) this.timers.set(e, this.nextDelay(perMin) * Math.random());
  }

  update(dt: number): void {
    const amb = this.ambience;
    if (!amb) return;
    for (const [e, left] of this.timers) {
      const perMin = amb.events[e] ?? 0;
      if (perMin <= 0) continue;
      const next = left - dt;
      if (next > 0) {
        this.timers.set(e, next);
        continue;
      }
      // Le tic-tac est régulier ; le reste arrive au hasard.
      this.timers.set(e, e === 'tick' ? 60 / perMin : this.nextDelay(perMin));
      this.trigger(e);
    }
  }

  /** Joue un évènement tout de suite (banc sonore). */
  trigger(e: AmbientEvent): void {
    const t = this.ctx.currentTime + 0.01;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = e === 'tick' ? 0.3 : Math.random() * 1.6 - 0.8;
    pan.connect(this.out);
    pan.connect(this.reverb);
    SYNTHS[e](this, t, pan);
  }

  private nextDelay(perMin: number): number {
    return (-Math.log(1 - Math.random()) * 60) / perMin;
  }

  // ---------- Briques ----------

  tone(f: number, t: number, decay: number, amp: number, out: AudioNode, type: OscillatorType = 'sine', glideTo?: number): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + decay * 0.8);
    o.connect(envelope(this.ctx, t, 0.004, decay, amp)).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  burst(t: number, dur: number, type: BiquadFilterType, freq: number, amp: number, out: AudioNode, q = 1, sweepTo?: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    src.connect(f).connect(envelope(this.ctx, t, Math.min(0.02, dur / 3), dur, amp)).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  /** Grincement : vibration grave et irrégulière à travers un filtre étroit. */
  creak(t: number, out: AudioNode, base: number, dur: number, amp: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * (0.8 + Math.random() * 0.6), t + dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500 + Math.random() * 400;
    bp.Q.value = 7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(bp).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  get tock(): boolean {
    return this.tickPhase++ % 2 === 1;
  }
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

const SYNTHS: Record<AmbientEvent, (p: AmbiencePlayer, t: number, out: AudioNode) => void> = {
  dust: (p, t, out) => p.tone(rnd(3000, 6000), t, rnd(0.4, 0.9), 0.012, out),
  creak: (p, t, out) => p.creak(t, out, rnd(60, 110), rnd(0.4, 0.9), 0.05),
  rope: (p, t, out) => {
    p.creak(t, out, rnd(120, 160), 0.6, 0.03);
    p.burst(t, 0.6, 'bandpass', 900, 0.02, out, 2, 1500);
  },
  gull: (p, t, out) => {
    for (let i = 0; i < 2; i++) p.tone(1500, t + i * 0.28, 0.22, 0.012, out, 'triangle', 1150);
  },
  ratchet: (p, t, out) => {
    for (let i = 0; i < 9; i++) p.burst(t + i * (0.09 - i * 0.004), 0.012, 'bandpass', 2600, 0.05, out, 4);
  },
  spinner: (p, t, out) => {
    p.tone(330, t, 2.2, 0.018, out, 'triangle', 220);
    p.tone(661, t, 1.8, 0.006, out, 'sine', 440);
  },
  tinybell: (p, t, out) => {
    p.tone(2640, t, 0.6, 0.015, out);
    p.tone(3960, t + 0.07, 0.5, 0.01, out);
  },
  tick: (p, t, out) => p.tone(p.tock ? 1500 : 1900, t, 0.03, 0.02, out, 'square'),
  page: (p, t, out) => p.burst(t, 0.3, 'bandpass', 1200, 0.025, out, 0.8, 3200),
  scratch: (p, t, out) => {
    for (let i = 0; i < 5; i++) p.burst(t + i * rnd(0.06, 0.1), rnd(0.04, 0.08), 'bandpass', rnd(3000, 4500), 0.012, out, 3);
  },
  gear: (p, t, out) => {
    for (let i = 0; i < 4; i++) p.tone(rnd(2200, 2800), t + i * 0.085, 0.03, 0.018, out, 'square');
  },
  spring: (p, t, out) => {
    p.tone(260, t, 0.7, 0.02, out, 'sine', 180);
    p.tone(520, t, 0.4, 0.008, out, 'sine', 300);
  },
  tap: (p, t, out) => {
    for (let i = 0; i < 2; i++) {
      p.tone(170, t + i * 0.32, 0.12, 0.03, out, 'triangle');
      p.burst(t + i * 0.32, 0.04, 'lowpass', 1200, 0.02, out);
    }
  },
  bird: (p, t, out) => {
    const n = 2 + Math.floor(Math.random() * 3);
    const f = rnd(2600, 3600);
    for (let i = 0; i < n; i++) p.tone(f, t + i * 0.13, 0.09, 0.014, out, 'sine', f * rnd(1.15, 1.35));
  },
};
