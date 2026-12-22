/**
 * Moteur audio de Rouler-Trouver : tout est synthétisé en Web Audio, aucun fichier son.
 * Pas de droits à gérer, rien à télécharger, et chaque son réagit au jeu en continu.
 *
 * Usage côté scène (une seule instance) :
 *   const audio = new AudioEngine(); audio.attachUnlock(window);
 *   chaque image : audio.setRoll(vitesse, auSol, matière); audio.setListener(pos, yaw); audio.update(dt);
 *   zone : audio.setZone(thème, trouvés, total), audio.setHints(secrets), audio.setSleepers(lampes + meubles)
 *   événements : audio.land(v), audio.bounce(), audio.jump(), audio.discover(id), audio.wake(id), audio.setLampBlink(id, true), audio.ui('open')…
 */
import {
  activeLayers,
  layersFromWake,
  discoveryMotif,
  hintInterval,
  hintLevel,
  landingGain,
  MATERIALS,
  midiToHz,
  musicDuck,
  rollParams,
  type SurfaceMaterial,
  type Vec3Like,
} from '../game/sound';
import { ENDING } from '../game/ending';
import { MECHE } from '../game/meche';
import { envelope } from './synth';
import { AmbiencePlayer } from './Ambience';
import { MusicPlayer, PLANCHER_THEME, type MusicTheme } from './MusicPlayer';
import { ambienceFor, THEMES, type Ambience, type AmbientEvent } from './themes';

/** Un dormeur du grenier : une lampe Monsieur Mèche ou un meuble endormi. Il ronfle, spatialisé. */
export interface Sleeper {
  id: string;
  position: Vec3Like;
  kind: 'lamp' | 'furniture';
}
export type UiSound = 'tick' | 'open' | 'close' | 'pop';

/** Au-delà de cette distance (m), un dormeur ne s'entend plus du tout. */
const SLEEPER_RANGE = 16;

interface SleeperVoice extends Sleeper {
  blinking: boolean;
  panner: PannerNode | null;
  timer: number;
  phase: number;
}

interface HintVoice {
  position: Vec3Like;
  panner: PannerNode;
  timer: number;
  level: number;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private duck!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noise!: AudioBuffer;

  // Roulé
  private rollFilter!: BiquadFilterNode;
  private rollBody!: BiquadFilterNode;
  private rollAmp!: GainNode;
  private rollLfo!: OscillatorNode;
  private rollLfoDepth!: GainNode;
  private rollGain!: GainNode;
  private material: SurfaceMaterial | null = null;
  private crackleRate = 0;
  private crackleTimer = 0;

  // Indices de secrets
  private readonly hints = new Map<string, HintVoice>();
  private listener: Vec3Like = { x: 0, y: 0, z: 0 };

  // Dormeurs (Monsieur Mèche, meubles endormis)
  private readonly sleepers = new Map<string, SleeperVoice>();

  private music: MusicPlayer | null = null;
  private pendingTheme: MusicTheme = PLANCHER_THEME;
  private ambience: AmbiencePlayer | null = null;
  private pendingAmbience: Ambience = ambienceFor('plancher');
  private wakeLayers: number | null = null;
  private found = 0;
  private total = 6;
  private volumes = { master: 0.8, music: 0.6, sfx: 0.9 };

  /** Démarre l'audio au premier clic ou à la première touche (règle des navigateurs). */
  attachUnlock(target: EventTarget = window): void {
    const go = (): void => {
      this.unlock();
      target.removeEventListener('pointerdown', go);
      target.removeEventListener('keydown', go);
    };
    target.addEventListener('pointerdown', go);
    target.addEventListener('keydown', go);
  }

  get started(): boolean {
    return this.ctx !== null;
  }

  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.noise = makeNoise(ctx, 2);

    this.master = gain(ctx, this.volumes.master);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    this.sfx = gain(ctx, this.volumes.sfx);
    this.sfx.connect(this.master);
    this.duck = gain(ctx, 1);
    this.musicBus = gain(ctx, this.volumes.music);
    this.duck.connect(this.musicBus).connect(this.master);

    // Petite réverbération de grenier : bois, poussière, toit en pente.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeImpulse(ctx, 1.8, 2.6);
    this.reverbSend = gain(ctx, 0.35);
    this.reverbSend.connect(this.reverb).connect(this.master);

    this.buildRoll(ctx);

    this.ambience = new AmbiencePlayer(ctx, this.sfx, this.reverbSend, this.noise);
    this.ambience.set(this.pendingAmbience);
    this.music = new MusicPlayer(ctx, this.duck, this.reverbSend);
    this.music.play(this.pendingTheme);
    this.music.setLayers(this.wakeLayers ?? activeLayers(this.found, this.total));
  }

  setVolumes(v: Partial<{ master: number; music: number; sfx: number }>): void {
    Object.assign(this.volumes, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.volumes.music, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
  }

  // ---------- Musique et progression ----------

  /** Change de zone (thème musical) et donne la progression de la zone. */
  /** Ambiance de fond de la région (souffle et petits évènements). */
  setAmbience(ambience: Ambience): void {
    this.pendingAmbience = ambience;
    this.ambience?.set(ambience);
  }

  /** Joue un évènement d'ambiance tout de suite (banc sonore). */
  ambientEvent(e: AmbientEvent): void {
    this.ambience?.trigger(e);
  }

  setZone(theme: MusicTheme, found: number, total: number): void {
    this.pendingTheme = theme;
    this.found = found;
    this.total = total;
    this.wakeLayers = null;
    if (!this.music) return;
    this.music.play(theme);
    this.music.setLayers(activeLayers(found, total));
  }

  /** Réveil de la zone (0 à 1) tel qu'envoyé par le jeu : règle directement les couches. */
  setWake(wake: number): void {
    this.wakeLayers = layersFromWake(wake);
    this.music?.setLayers(this.wakeLayers);
  }

  /** Nombre de secrets trouvés dans la zone : la musique se réveille couche par couche. */
  setProgress(found: number, total = this.total): void {
    this.found = found;
    this.total = total;
    this.music?.setLayers(activeLayers(found, total));
  }

  // ---------- Roulé et mouvements ----------

  setRoll(speed: number, grounded: boolean, material: SurfaceMaterial): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (material !== this.material) {
      const v = MATERIALS[material];
      this.material = material;
      this.rollFilter.type = v.filter;
      this.rollFilter.Q.setTargetAtTime(v.q, t, 0.05);
      this.rollBody.frequency.setTargetAtTime(v.body || 200, t, 0.05);
      this.rollBody.gain.setTargetAtTime(v.body ? 7 : 0, t, 0.05);
      this.rollAmp.gain.setTargetAtTime(1 - v.wobble / 2, t, 0.05);
      this.rollLfoDepth.gain.setTargetAtTime(v.wobble / 2, t, 0.05);
    }
    const p = rollParams(speed, grounded, material);
    this.rollGain.gain.setTargetAtTime(p.gain, t, 0.06);
    this.rollFilter.frequency.setTargetAtTime(p.cutoff, t, 0.08);
    this.rollLfo.frequency.setTargetAtTime(Math.max(p.wobbleRate, 0.1), t, 0.08);
    this.crackleRate = p.crackleRate;
  }

  /** Atterrissage après un saut ou une chute : un « plop » de laine. */
  land(impactSpeed: number): void {
    const ctx = this.ctx;
    const g = landingGain(impactSpeed);
    if (!ctx || g === 0) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    const env = envelope(ctx, t, 0.005, 0.18, g * 0.8);
    o.connect(env).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.25);
    this.noiseBurst(t, 0.09, 'lowpass', 600, g * 0.5);
  }

  /** Rebond sur un élément élastique : un « boing » rond. */
  bounce(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(330, t + 0.35);
    const vib = ctx.createOscillator();
    vib.frequency.value = 14;
    const vibDepth = gain(ctx, 18);
    vib.connect(vibDepth).connect(o.frequency);
    const env = envelope(ctx, t, 0.005, 0.4, 0.35 * Math.min(strength, 1.5));
    o.connect(env).connect(this.sfx);
    env.connect(this.reverbSend);
    o.start(t);
    vib.start(t);
    o.stop(t + 0.45);
    vib.stop(t + 0.45);
  }

  /** Petit saut : un souffle léger qui monte. */
  jump(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(1600, t + 0.15);
    const env = envelope(ctx, t, 0.02, 0.16, 0.25);
    src.connect(f).connect(env).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + 0.2);
  }

  /** Chute hors du monde : retour doux au point sûr, jamais punitif (petite gamme descendante puis montante). */
  respawn(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    [72, 69, 65, 72].forEach((m, i) => this.pluck(midiToHz(m), t + i * 0.09, 0.4, 0.08, this.sfx));
  }

  // ---------- Secrets ----------

  /** Oreille à `pos`, orientée comme la caméra (vecteur avant quelconque, seule sa partie horizontale compte). */
  setListenerForward(pos: Vec3Like, forward: Vec3Like): void {
    this.setListener(pos, Math.atan2(-forward.x, -forward.z));
  }

  /** Position de l'oreille (Bouli) et direction de la caméra (yaw en radians). */
  setListener(pos: Vec3Like, yaw: number): void {
    this.listener = { x: pos.x, y: pos.y, z: pos.z };
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    const t = ctx.currentTime;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02);
      l.positionY.setTargetAtTime(pos.y, t, 0.02);
      l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(fx, t, 0.02);
      l.forwardY.setTargetAtTime(0, t, 0.02);
      l.forwardZ.setTargetAtTime(fz, t, 0.02);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  /** Déclare les secrets encore cachés de la zone (remplace la liste précédente). */
  setHints(secrets: { id: string; position: Vec3Like }[]): void {
    for (const id of [...this.hints.keys()]) if (!secrets.some((s) => s.id === id)) this.removeHint(id);
    for (const s of secrets) {
      const h = this.hints.get(s.id);
      if (h) h.position = s.position;
      else this.hints.set(s.id, { position: s.position, panner: null as unknown as PannerNode, timer: Math.random() * 2, level: 0 });
    }
  }

  removeHint(id: string): void {
    const h = this.hints.get(id);
    if (h?.panner) h.panner.disconnect();
    this.hints.delete(id);
  }

  /** Découverte : signature en boîte à musique, et la musique se résout brièvement dessus. */
  discover(id?: string, rarity = 0): void {
    if (id) this.removeHint(id);
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    for (const n of discoveryMotif(rarity)) this.musicBoxNote(midiToHz(n.midi), t + n.at, n.dur, 0.22);
    // Pluie de petites étincelles cristallines par-dessus.
    for (let i = 0; i < 6; i++) this.pluck(midiToHz(96 + [0, 2, 4, 7, 9, 12][i]!), t + 0.35 + i * 0.05, 0.5, 0.03, this.sfx);
    this.music?.resolve();
  }

  // ---------- Dormeurs : Monsieur Mèche et meubles ----------

  /** Déclare les dormeurs de la zone (remplace la liste précédente). */
  setSleepers(list: Sleeper[]): void {
    for (const id of [...this.sleepers.keys()]) if (!list.some((s) => s.id === id)) this.dropSleeper(id);
    for (const s of list) {
      const v = this.sleepers.get(s.id);
      if (v) v.position = s.position;
      else this.sleepers.set(s.id, { ...s, blinking: false, panner: null, timer: Math.random() * 3, phase: Math.floor(Math.random() * 3) });
    }
  }

  /** Monsieur Mèche clignote (secret proche) : il cesse de ronfler et fait un déclic à chaque clignotement. */
  setLampBlink(id: string, blinking: boolean): void {
    const v = this.sleepers.get(id);
    if (!v || v.blinking === blinking) return;
    v.blinking = blinking;
    // Premier déclic après les deux clignements, comme blinkClick() côté art.
    v.timer = blinking ? 2 * (MECHE.blinkOn + MECHE.blinkOff) : 1.5;
  }

  /** Un meuble (ou une région) se réveille : bâillement grinçant puis petit accord lumineux. Il ne ronfle plus. */
  wake(id: string): void {
    const v = this.sleepers.get(id);
    const ctx = this.ctx;
    if (!v) return;
    if (ctx) {
      const out = this.sleeperOut(v);
      const t = ctx.currentTime;
      // Bâillement : une voyelle « aaah » glissante (dent de scie filtrée).
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t);
      o.frequency.linearRampToValueAtTime(175, t + 0.5);
      o.frequency.linearRampToValueAtTime(95, t + 1.4);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 5;
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(900, t + 0.5);
      f.frequency.linearRampToValueAtTime(400, t + 1.4);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.3);
      env.gain.linearRampToValueAtTime(0, t + 1.5);
      o.connect(f).connect(env).connect(out);
      o.start(t);
      o.stop(t + 1.6);
      // Grincement de bois qui s'étire.
      for (let i = 0; i < 5; i++) this.noiseBurst(t + 0.2 + i * 0.07, 0.03, 'bandpass', 700 + i * 90, 0.12, out);
      // Accord de réveil, ample et chaud.
      [53, 60, 65, 69, 72].forEach((m, i) => this.musicBoxNote(midiToHz(m + 12), t + 1.4 + i * 0.07, 2.2, 0.08));
    }
    this.dropSleeper(id);
  }

  /** Déclic de lampe de poche (interrupteur à glissière). */
  private lampClick(out: AudioNode): void {
    const t = this.ctx!.currentTime;
    this.noiseBurst(t, 0.012, 'highpass', 2500, 0.3, out);
    this.pluck(2100, t, 0.04, 0.05, out, 'square');
    this.noiseBurst(t + 0.05, 0.01, 'highpass', 3200, 0.18, out);
  }

  /** Interrupteur pressé (plaque, bouton, levier) : un « clonk » de bois, puis un petit carillon. */
  switchPress(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.pluck(180, t, 0.12, 0.3, this.sfx, 'triangle');
    this.noiseBurst(t, 0.04, 'bandpass', 900, 0.25);
    [72, 76].forEach((m, i) => this.pluck(midiToHz(m), t + 0.15 + i * 0.1, 0.6, 0.07, this.sfx));
  }

  /** Passage encore endormi : deux petits coups de bois feutrés, jamais un refus sec. */
  knock(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.16]) {
      this.pluck(150, t + dt, 0.1, 0.22, this.sfx, 'triangle');
      this.noiseBurst(t + dt, 0.03, 'lowpass', 700, 0.15);
    }
  }

  /** Fin douce : la signature en version longue, puis un accord qui s'ouvre. */
  ending(): void {
    // Le 45e secret a déjà sa signature : ici la musique se retire pour laisser place à la séquence.
    this.pendingTheme = THEMES.fin;
    this.wakeLayers = 4;
    this.music?.stop();
  }

  /**
   * Séquence de fin dans le Plancher, calée sur la chronologie de src/game/ending.ts :
   * déclic de Mèche, la trappe s'entrouvre en grinçant et l'air du dehors entre,
   * Bouli roule (son du roulé habituel) puis tourne sur lui-même, et la berceuse commence.
   */
  endingSequence(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.05;
    const openAt = t0 + ENDING.light;
    const openEnd = openAt + ENDING.open;
    const spinAt = openEnd + ENDING.roll;
    const doneAt = spinAt + ENDING.spin;

    // Monsieur Mèche s'allume sur la trappe.
    this.noiseBurst(t0, 0.012, 'highpass', 2500, 0.35);
    this.pluck(2100, t0, 0.05, 0.06, this.sfx, 'square');
    this.pluck(midiToHz(89), t0 + 0.08, 1.2, 0.05, this.reverbSend);

    // La trappe : un long grincement de charnière pendant l'ouverture, puis un petit choc de bois.
    const hinge = ctx.createOscillator();
    hinge.type = 'sawtooth';
    hinge.frequency.setValueAtTime(70, openAt);
    hinge.frequency.linearRampToValueAtTime(110, openAt + ENDING.open * 0.5);
    hinge.frequency.linearRampToValueAtTime(85, openEnd);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(600, openAt);
    bp.frequency.linearRampToValueAtTime(950, openEnd);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0, openAt);
    hg.gain.linearRampToValueAtTime(0.1, openAt + 0.3);
    hg.gain.linearRampToValueAtTime(0.06, openEnd - 0.2);
    hg.gain.linearRampToValueAtTime(0, openEnd);
    hinge.connect(bp).connect(hg).connect(this.sfx);
    hinge.start(openAt);
    hinge.stop(openEnd + 0.05);
    this.pluck(140, openEnd, 0.15, 0.2, this.sfx, 'triangle');
    this.noiseBurst(openEnd, 0.05, 'lowpass', 800, 0.15);

    // L'air du dehors entre par l'entrebâillement : un souffle clair qui monte.
    const air = this.noiseSource();
    const af = ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.Q.value = 0.7;
    af.frequency.setValueAtTime(500, openAt);
    af.frequency.exponentialRampToValueAtTime(1800, openEnd);
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0, openAt);
    ag.gain.linearRampToValueAtTime(0.12, openEnd);
    ag.gain.linearRampToValueAtTime(0.04, doneAt);
    ag.gain.linearRampToValueAtTime(0, doneAt + 2);
    air.connect(af).connect(ag).connect(this.sfx);
    air.start(openAt, Math.random());
    air.stop(doneAt + 2.1);

    // La lumière : un accord ample qui s'ouvre.
    [41, 53, 60, 65, 69, 72, 77].forEach((m, i) => this.musicBoxNote(midiToHz(m + 12), openAt + 0.4 + i * 0.12, 3.5, 0.07));

    // Bouli tourne sur lui-même : une petite gamme qui monte en tourbillon.
    for (let i = 0; i < 10; i++) this.pluck(midiToHz(77 + [0, 2, 4, 7, 9][i % 5]! + 12 * Math.floor(i / 5)), spinAt + i * (ENDING.spin / 10), 0.4, 0.06, this.sfx);

    // Fin de la séquence : la signature, puis la berceuse.
    setTimeout(() => this.discover(undefined, 1), (doneAt - ctx.currentTime) * 1000);
    setTimeout(
      () => {
        this.music?.play(THEMES.fin);
        this.music?.setLayers(4);
      },
      (doneAt + 1.8 - ctx.currentTime) * 1000,
    );
  }

  /** Bouli roule sur la trappe encore fermée : un bois creux, et un oiseau à peine audible derrière. */
  trapdoorNear(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.14]) {
      this.pluck(95, t + dt, 0.25, 0.25, this.sfx, 'triangle');
      this.noiseBurst(t + dt, 0.05, 'bandpass', 400, 0.12);
    }
    const f = 3000 + Math.random() * 500;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f, t + 0.6 + i * 0.13);
      o.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.68 + i * 0.13);
      o.connect(envelope(ctx, t + 0.6 + i * 0.13, 0.004, 0.08, 0.008)).connect(this.reverbSend);
      o.start(t + 0.6 + i * 0.13);
      o.stop(t + 0.75 + i * 0.13);
    }
  }

  // ---------- Interface ----------

  ui(kind: UiSound): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'tick') {
      // Clic de bois.
      this.pluck(820, t, 0.05, 0.12, this.sfx, 'triangle');
      this.noiseBurst(t, 0.015, 'bandpass', 1800, 0.2);
    } else if (kind === 'pop') {
      this.pluck(midiToHz(89), t, 0.3, 0.08, this.sfx);
    } else {
      // Page de carnet qu'on tourne : un froissement qui balaie.
      const src = this.noiseSource();
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.8;
      const [a, b] = kind === 'open' ? [900, 3500] : [3500, 900];
      f.frequency.setValueAtTime(a, t);
      f.frequency.exponentialRampToValueAtTime(b, t + 0.28);
      const env = envelope(ctx, t, 0.04, 0.3, 0.22);
      src.connect(f).connect(env).connect(this.sfx);
      src.start(t, Math.random());
      src.stop(t + 0.36);
    }
  }

  // ---------- Boucle ----------

  /** À appeler à chaque image : craquements, indices, ronflement. */
  update(dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.ambience?.update(dt);

    // Craquements du papier ou du carton sous la laine.
    if (this.crackleRate > 0) {
      this.crackleTimer -= dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = (-Math.log(1 - Math.random()) / this.crackleRate) || 0.1;
        const f = (this.material === 'paper' ? 2500 : 1100) * (0.8 + Math.random() * 0.5);
        this.noiseBurst(ctx.currentTime, 0.006 + Math.random() * 0.01, 'bandpass', f, 0.08 + Math.random() * 0.08);
      }
    }

    // Indices de secrets : tintements spatialisés, plus fréquents à l'approche.
    let nearest = 0;
    for (const h of this.hints.values()) {
      const d = Math.hypot(h.position.x - this.listener.x, h.position.y - this.listener.y, h.position.z - this.listener.z);
      h.level = hintLevel(d);
      nearest = Math.max(nearest, h.level);
      if (h.level <= 0) continue;
      h.timer -= dt;
      if (h.timer <= 0) {
        h.timer = hintInterval(h.level) * (0.7 + Math.random() * 0.6);
        this.hintPing(h);
      }
    }
    this.duck.gain.setTargetAtTime(musicDuck(nearest), ctx.currentTime, 0.6);

    // Dormeurs : ronflements spatialisés, ou déclics pour une lampe qui clignote.
    for (const v of this.sleepers.values()) {
      const d = Math.hypot(v.position.x - this.listener.x, v.position.y - this.listener.y, v.position.z - this.listener.z);
      v.timer -= dt;
      if (v.timer > 0 || d > SLEEPER_RANGE) continue;
      if (v.blinking) {
        this.lampClick(this.sleeperOut(v));
        v.timer = MECHE.blinkPeriod;
      } else {
        this.snoreBreath(v);
        v.timer = (v.kind === 'lamp' ? 4.2 : 5.5) + Math.random() * 0.8;
      }
    }
  }

  dispose(): void {
    this.music?.stop();
    void this.ctx?.close();
    this.ctx = null;
    this.hints.clear();
  }

  // ---------- Construction ----------

  private buildRoll(ctx: AudioContext): void {
    const src = this.noiseSource();
    src.loop = true;
    this.rollFilter = ctx.createBiquadFilter();
    this.rollBody = ctx.createBiquadFilter();
    this.rollBody.type = 'peaking';
    this.rollBody.Q.value = 4;
    this.rollAmp = gain(ctx, 1);
    this.rollLfo = ctx.createOscillator();
    this.rollLfo.type = 'sine';
    this.rollLfoDepth = gain(ctx, 0);
    this.rollLfo.connect(this.rollLfoDepth).connect(this.rollAmp.gain);
    this.rollGain = gain(ctx, 0);
    src.connect(this.rollFilter).connect(this.rollBody).connect(this.rollAmp).connect(this.rollGain).connect(this.sfx);
    src.start();
    this.rollLfo.start();
    this.material = null;
  }

  private dropSleeper(id: string): void {
    this.sleepers.get(id)?.panner?.disconnect();
    this.sleepers.delete(id);
  }

  private sleeperOut(v: SleeperVoice): PannerNode {
    if (!v.panner) {
      v.panner = new PannerNode(this.ctx!, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.2 });
      v.panner.connect(this.sfx);
    }
    v.panner.positionX.value = v.position.x;
    v.panner.positionY.value = v.position.y;
    v.panner.positionZ.value = v.position.z;
    return v.panner;
  }

  /** Une respiration de ronflement : inspiration grave et rauque, puis expiration en souffle. */
  private snoreBreath(v: SleeperVoice): void {
    const ctx = this.ctx!;
    const out = this.sleeperOut(v);
    const t = ctx.currentTime;
    const big = v.kind === 'furniture';
    v.phase++;
    const amp = big ? 0.16 : 0.1;
    // Souffle (bruit filtré) : inspiration fermée, expiration ouverte.
    const src = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(big ? 140 : 180, t);
    f.frequency.linearRampToValueAtTime(big ? 260 : 320, t + 1.4);
    f.frequency.setValueAtTime(big ? 650 : 900, t + 1.7);
    f.frequency.linearRampToValueAtTime(450, t + 3.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 1.4);
    g.gain.linearRampToValueAtTime(amp * 0.2, t + 1.7);
    g.gain.linearRampToValueAtTime(amp * 0.45, t + 2.2);
    g.gain.linearRampToValueAtTime(0, t + 3.6);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + 3.7);
    // Grondement de l'inspiration : vibration grave et lente.
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = (big ? 30 : 40) + (v.phase % 3);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = big ? 180 : 240;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(amp * 0.5, t + 1.2);
    env.gain.linearRampToValueAtTime(0, t + 1.6);
    o.connect(lp).connect(env).connect(out);
    o.start(t);
    o.stop(t + 1.7);
  }

  private hintPing(h: HintVoice): void {
    const ctx = this.ctx!;
    if (!h.panner) {
      h.panner = new PannerNode(ctx, {
        panningModel: 'HRTF',
        distanceModel: 'linear',
        refDistance: 1,
        maxDistance: 12,
        rolloffFactor: 0.2,
      });
      h.panner.connect(this.sfx);
      h.panner.connect(this.reverbSend);
    }
    h.panner.positionX.value = h.position.x;
    h.panner.positionY.value = h.position.y;
    h.panner.positionZ.value = h.position.z;
    // Pentatonique de fa, très aigu : clochettes de verre.
    const scale = [0, 2, 4, 7, 9];
    const midi = 89 + scale[Math.floor(Math.random() * scale.length)]! + (Math.random() < 0.3 ? 12 : 0);
    const t = ctx.currentTime;
    const amp = 0.05 + 0.13 * h.level;
    this.pluck(midiToHz(midi), t, 1.1, amp, h.panner);
    this.pluck(midiToHz(midi) * 2.01, t, 0.5, amp * 0.3, h.panner);
  }

  // ---------- Briques de synthèse ----------

  private noiseSource(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    return src;
  }

  private noiseBurst(t: number, dur: number, type: BiquadFilterType, freq: number, amp: number, out: AudioNode = this.sfx): void {
    const ctx = this.ctx!;
    const src = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const env = envelope(ctx, t, 0.001, dur, amp);
    src.connect(f).connect(env).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  /** Note pincée à décroissance exponentielle (clochette, kalimba, clic). */
  private pluck(freq: number, t: number, decay: number, amp: number, out: AudioNode, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const env = envelope(ctx, t, 0.002, decay, amp);
    o.connect(env).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** Lame de boîte à musique : fondamentale + partiels inharmoniques qui s'éteignent vite. */
  private musicBoxNote(freq: number, t: number, dur: number, amp: number): void {
    this.pluck(freq, t, dur, amp, this.sfx);
    this.pluck(freq * 3.0, t, dur * 0.35, amp * 0.25, this.sfx);
    this.pluck(freq * 5.4, t, dur * 0.12, amp * 0.12, this.sfx);
    this.pluck(freq, t, dur, amp * 0.5, this.reverbSend);
  }
}

// ---------- Utilitaires ----------

function gain(ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function makeNoise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Réponse impulsionnelle synthétique : bruit stéréo qui décroît, assourdi (bois et poussière). */
function makeImpulse(ctx: BaseAudioContext, seconds: number, decayPow: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4;
      d[i] = lp * Math.pow(1 - i / len, decayPow);
    }
  }
  return buf;
}
