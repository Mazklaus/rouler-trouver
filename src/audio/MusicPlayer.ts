/**
 * Musique générative par couches, jouée en Web Audio avec un ordonnanceur à anticipation.
 * Chaque zone a un thème (src/audio/themes.ts) : tempo, mesure, accords, instruments.
 * Les couches s'ajoutent quand la zone se réveille. Beaucoup de silences.
 */
import { KEY_ROOT, LAYER_ORDER, midiToHz, type MusicLayer } from '../game/sound';
import { envelope } from './synth';
import { THEMES, type Instrument, type MusicTheme, type PadTimbre } from './themes';

export type { MusicTheme } from './themes';
export const PLANCHER_THEME: MusicTheme = THEMES.plancher;

const LOOKAHEAD = 0.25;
const TICK_MS = 60;

export class MusicPlayer {
  private theme: MusicTheme | null = null;
  private readonly layerGains: Record<MusicLayer, GainNode>;
  private layers = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private step = 0; // croche dans la mesure
  private melodyStep = 0;
  private bar = 0;
  private resolving = false;
  private holdBars = 0;
  private readonly out: GainNode;

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    reverb: AudioNode,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
    const make = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.out);
      g.connect(reverb);
      return g;
    };
    this.layerGains = { pad: make(), kalimba: make(), bass: make(), musicbox: make() };
  }

  play(theme: MusicTheme): void {
    if (this.theme?.name === theme.name && this.timer) return;
    this.theme = theme;
    this.bar = 0;
    this.step = 0;
    this.melodyStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.1;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(1, t + 3);
    if (!this.timer) this.timer = setInterval(() => this.schedule(), TICK_MS);
    this.applyLayers();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
  }

  setLayers(n: number): void {
    this.layers = Math.max(1, Math.min(n, LAYER_ORDER.length));
    this.applyLayers();
  }

  /** Après une découverte : la mesure suivante se pose sur la tonique, tenue, puis la musique repart. */
  resolve(): void {
    this.resolving = true;
  }

  private applyLayers(): void {
    const t = this.ctx.currentTime;
    LAYER_ORDER.forEach((name, i) => {
      // Fondu lent : une couche qui s'éveille, jamais un changement brusque.
      this.layerGains[name].gain.setTargetAtTime(i < this.layers ? 1 : 0, t, 1.5);
    });
  }

  private schedule(): void {
    const theme = this.theme;
    if (!theme) return;
    const eighth = 60 / theme.bpm / 2;
    while (this.nextStepTime < this.ctx.currentTime + LOOKAHEAD) {
      const swingDelay = this.step % 2 === 1 ? theme.swing * eighth : 0;
      this.playStep(theme, this.nextStepTime + swingDelay, eighth);
      this.nextStepTime += eighth;
      this.melodyStep++;
      this.step = (this.step + 1) % theme.stepsPerBar;
      if (this.step === 0) {
        if (this.holdBars > 0) this.holdBars--;
        else this.bar++;
      }
    }
  }

  private playStep(theme: MusicTheme, t: number, eighth: number): void {
    if (this.step === 0 && this.resolving) {
      this.resolving = false;
      this.holdBars = 1;
      this.bar = 0;
    }
    const holding = this.holdBars > 0;
    const chord = theme.chords[this.bar % theme.chords.length]!;
    const barLen = eighth * theme.stepsPerBar;
    const on = (l: MusicLayer): boolean => LAYER_ORDER.indexOf(l) < this.layers;

    // Pad : tenu, un accord par mesure (toujours présent, même zone endormie).
    if (this.step === 0) {
      for (const iv of chord) this.padNote(theme.pad, midiToHz(KEY_ROOT - 12 + iv), t, barLen * 1.05, holding ? 0.09 : 0.07);
    }
    if (holding) {
      // Mesure de résolution : seule une note tenue de boîte à musique répond à la signature.
      if (this.step === 0 && on('musicbox')) this.play1('musicbox', midiToHz(KEY_ROOT + 24), t + eighth * 2, 0.05, this.layerGains.musicbox, 2.5);
      return;
    }

    // Basse.
    if (on('bass') && theme.bassSteps.includes(this.step)) {
      const root = chord[0]! < -4 ? chord[0]! + 12 : chord[0]!;
      const fifth = this.step !== 0 && theme.bass !== 'woodblock' && theme.bass !== 'clockwork' ? 7 : 0;
      this.play1(theme.bass, midiToHz(KEY_ROOT - 24 + root + fifth), t, 0.09, this.layerGains.bass);
    }

    // Arpège clairsemé sur les notes de l'accord.
    if (on('kalimba') && theme.arpSteps.includes(this.step) && Math.random() > theme.rest) {
      const iv = chord[Math.floor(Math.random() * chord.length)]! + (Math.random() < 0.3 ? 12 : 0);
      this.play1(theme.arp, midiToHz(KEY_ROOT + iv), t, 0.06, this.layerGains.kalimba);
    }

    // Mélodie : écrite si le thème en a une, sinon petites phrases improvisées une mesure sur deux.
    if (!on('musicbox')) return;
    if (theme.melody) {
      const iv = theme.melody[this.melodyStep % theme.melody.length];
      if (iv !== null && iv !== undefined) this.play1(theme.lead, midiToHz(KEY_ROOT + 12 + iv), t, 0.05, this.layerGains.musicbox, 1.4);
    } else if (this.bar % 2 === 1 && this.step % 2 === 0 && Math.random() > theme.rest + 0.15) {
      const iv = theme.scale[Math.floor(Math.random() * theme.scale.length)]!;
      this.play1(theme.lead, midiToHz(KEY_ROOT + 12 + iv), t, 0.035, this.layerGains.musicbox, 1.2);
    }
  }

  // ---------- Timbres ----------

  private padNote(timbre: PadTimbre, freq: number, t: number, dur: number, amp: number): void {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const pads: Record<PadTimbre, { type: OscillatorType; cutoff: number; attack: number; detune: number; gain: number }> = {
      felt: { type: 'triangle', cutoff: 900, attack: 0.6, detune: 4, gain: 1 },
      accordion: { type: 'sawtooth', cutoff: 1300, attack: 0.25, detune: 9, gain: 0.45 },
      strings: { type: 'sawtooth', cutoff: 1100, attack: 0.9, detune: 6, gain: 0.4 },
      organ: { type: 'square', cutoff: 800, attack: 0.15, detune: 2, gain: 0.35 },
      air: { type: 'sine', cutoff: 2000, attack: 1.8, detune: 3, gain: 0.7 },
    };
    const cfg = pads[timbre];
    lp.frequency.value = cfg.cutoff;
    const g = ctx.createGain();
    const peak = amp * cfg.gain;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + cfg.attack);
    g.gain.setTargetAtTime(0, t + Math.max(dur - 0.6, cfg.attack), 0.4);
    lp.connect(g).connect(this.layerGains.pad);
    // Accordéon : léger trémolo du soufflet.
    if (timbre === 'accordion') {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      const depth = ctx.createGain();
      depth.gain.value = peak * 0.25;
      lfo.connect(depth).connect(g.gain);
      lfo.start(t);
      lfo.stop(t + dur + 2);
    }
    for (const det of [-cfg.detune, cfg.detune]) {
      const o = ctx.createOscillator();
      o.type = cfg.type;
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 2);
    }
  }

  /** Une note d'un instrument pincé ou frappé. */
  private play1(inst: Instrument, f: number, t: number, amp: number, out: AudioNode, len = 1): void {
    switch (inst) {
      case 'kalimba':
        this.tone(f, t, 0.9 * len, amp, 'sine', out);
        this.tone(f * 4.1, t, 0.08, amp * 0.3, 'sine', out);
        break;
      case 'musicbox':
        this.tone(f, t, 1.2 * len, amp, 'sine', out);
        this.tone(f * 3, t, 0.36 * len, amp * 0.2, 'sine', out);
        break;
      case 'marimba':
        this.tone(f, t, 0.6, amp, 'sine', out);
        this.tone(f * 4, t, 0.05, amp * 0.4, 'sine', out);
        break;
      case 'guitar':
        // Corde nylon : dent de scie filtrée qui s'assombrit vite.
        this.filtered(f, t, 1.1, amp * 0.8, 'sawtooth', out, 2400, 500);
        break;
      case 'pizzicato':
        this.filtered(f, t, 0.35, amp * 0.9, 'sawtooth', out, 1500, 300);
        break;
      case 'toypiano':
        this.tone(f, t, 0.5, amp, 'triangle', out);
        this.tone(f * 2.76, t, 0.12, amp * 0.35, 'sine', out);
        this.tone(f * 5.4, t, 0.05, amp * 0.2, 'sine', out);
        break;
      case 'glockenspiel':
        this.tone(f * 2, t, 0.9 * len, amp * 0.8, 'sine', out);
        this.tone(f * 5.4, t, 0.15, amp * 0.25, 'sine', out);
        break;
      case 'celesta':
        this.tone(f, t, 0.8 * len, amp, 'sine', out);
        this.tone(f * 2, t, 0.3, amp * 0.4, 'sine', out);
        this.tone(f * 4, t, 0.08, amp * 0.15, 'sine', out);
        break;
      case 'woodblock':
        // Petit bloc de bois accordé.
        this.tone(f * 4, t, 0.06, amp * 1.2, 'triangle', out);
        this.tone(f * 6.3, t, 0.03, amp * 0.5, 'sine', out);
        break;
      case 'clockwork':
        // Tic d'horloge ou d'engrenage : très court, boisé, sans vraie hauteur.
        this.tone(f * 8, t, 0.025, amp * 0.9, 'square', out);
        this.tone(f * 2, t, 0.05, amp * 0.6, 'triangle', out);
        break;
      case 'accordion':
        this.filtered(f, t, 0.6, amp * 0.6, 'sawtooth', out, 1600, 1200);
        break;
    }
  }

  private tone(freq: number, t: number, decay: number, amp: number, type: OscillatorType, out: AudioNode): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(envelope(this.ctx, t, 0.004, decay, amp)).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** Note filtrée dont le filtre se referme (corde pincée). */
  private filtered(freq: number, t: number, decay: number, amp: number, type: OscillatorType, out: AudioNode, from: number, to: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(from, t);
    lp.frequency.exponentialRampToValueAtTime(to, t + decay * 0.6);
    o.connect(lp).connect(envelope(ctx, t, 0.003, decay, amp)).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}
