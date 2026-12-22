/**
 * Musique générative par couches, jouée en Web Audio avec un ordonnanceur à anticipation.
 * Chaque zone a un thème (tempo, grille d'accords). Les couches s'ajoutent quand la zone se réveille.
 * Beaucoup de silences : les couches mélodiques sautent volontiers des notes.
 */
import { KEY_ROOT, LAYER_ORDER, midiToHz, PLANCHER_CHORDS, type MusicLayer } from '../game/sound';
import { envelope } from './synth';

export interface MusicTheme {
  name: string;
  bpm: number;
  /** Accords en demi-tons depuis la tonique, une mesure chacun. */
  chords: number[][];
  /** Motif de kalimba : pas de croche (0-7) joués dans la mesure. */
  kalimbaSteps: number[];
  /** Probabilité de sauter une note mélodique (silence). */
  rest: number;
}

export const PLANCHER_THEME: MusicTheme = {
  name: 'Plancher',
  bpm: 72,
  chords: PLANCHER_CHORDS,
  kalimbaSteps: [0, 3, 5, 6],
  rest: 0.3,
};

const LOOKAHEAD = 0.25;
const TICK_MS = 60;

export class MusicPlayer {
  private theme: MusicTheme | null = null;
  private readonly layerGains: Record<MusicLayer, GainNode>;
  private layers = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private step = 0; // croche dans la mesure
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
      this.playStep(theme, this.nextStepTime, eighth);
      this.nextStepTime += eighth;
      this.step = (this.step + 1) % 8;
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
    const barLen = eighth * 8;
    const on = (l: MusicLayer): boolean => LAYER_ORDER.indexOf(l) < this.layers;

    // Pad : piano feutré tenu, un accord par mesure (toujours présent, même zone endormie).
    if (this.step === 0) {
      for (const iv of chord) this.padNote(midiToHz(KEY_ROOT - 12 + iv), t, barLen * 1.05, holding ? 0.09 : 0.07);
    }
    if (holding) {
      // Mesure de résolution : seule une note tenue de boîte à musique répond à la signature.
      if (this.step === 0 && on('musicbox')) this.bell(midiToHz(KEY_ROOT + 24), t + eighth * 2, 2.5, 0.05);
      return;
    }

    // Basse marimba : temps 1 et 3.
    if (on('bass') && (this.step === 0 || this.step === 4)) {
      const root = chord[0]! < -4 ? chord[0]! + 12 : chord[0]!;
      this.marimba(midiToHz(KEY_ROOT - 24 + root + (this.step === 4 ? 7 : 0)), t, 0.09);
    }

    // Kalimba : arpège clairsemé sur les notes de l'accord.
    if (on('kalimba') && theme.kalimbaSteps.includes(this.step) && Math.random() > theme.rest) {
      const iv = chord[Math.floor(Math.random() * chord.length)]! + (Math.random() < 0.3 ? 12 : 0);
      this.kalimba(midiToHz(KEY_ROOT + iv), t, 0.06);
    }

    // Boîte à musique : petite phrase pentatonique une mesure sur deux, avec des trous.
    if (on('musicbox') && this.bar % 2 === 1 && this.step % 2 === 0 && Math.random() > theme.rest + 0.15) {
      const penta = [0, 2, 4, 7, 9, 12];
      const iv = penta[Math.floor(Math.random() * penta.length)]!;
      this.bell(midiToHz(KEY_ROOT + 12 + iv), t, 1.2, 0.035);
    }
  }

  // ---------- Timbres ----------

  private padNote(freq: number, t: number, dur: number, amp: number): void {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.6);
    g.gain.setTargetAtTime(0, t + dur - 0.6, 0.4);
    lp.connect(g).connect(this.layerGains.pad);
    for (const det of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 2);
    }
  }

  private kalimba(freq: number, t: number, amp: number): void {
    this.tone(freq, t, 0.9, amp, 'sine', this.layerGains.kalimba);
    this.tone(freq * 4.1, t, 0.08, amp * 0.3, 'sine', this.layerGains.kalimba);
  }

  private marimba(freq: number, t: number, amp: number): void {
    this.tone(freq, t, 0.6, amp, 'sine', this.layerGains.bass);
    this.tone(freq * 4, t, 0.05, amp * 0.4, 'sine', this.layerGains.bass);
  }

  private bell(freq: number, t: number, dur: number, amp: number): void {
    this.tone(freq, t, dur, amp, 'sine', this.layerGains.musicbox);
    this.tone(freq * 3, t, dur * 0.3, amp * 0.2, 'sine', this.layerGains.musicbox);
  }

  private tone(freq: number, t: number, decay: number, amp: number, type: OscillatorType, out: AudioNode): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(envelope(this.ctx, t, 0.004, decay, amp)).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}
