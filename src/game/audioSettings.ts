/** Réglages du son du carnet (volumes par crans), sans DOM. Le module son les lit sur le bus (`settings:audio`). */
import type { KeyValueStore } from './cameraSettings';

export interface AudioSettings {
  /** Crans de 0 (muet) à AUDIO_STEPS. */
  master: number;
  music: number;
  effects: number;
}

export const AUDIO_STEPS = 10;
/** Mêmes niveaux par défaut que le moteur son (0,8 / 0,6 / 0,9). */
export const DEFAULT_AUDIO: AudioSettings = { master: 8, music: 6, effects: 9 };
const STORAGE_KEY = 'rouler-trouver.audio';

/** Gain (0 à 1) d'un cran. */
export function stepGain(step: number): number {
  return Math.min(AUDIO_STEPS, Math.max(0, Math.round(step))) / AUDIO_STEPS;
}

/** Gain final d'une catégorie, volume général compris. */
export function channelGain(s: AudioSettings, channel: 'music' | 'effects'): number {
  return stepGain(s.master) * stepGain(s[channel]);
}

const valid = (v: unknown, fallback: number): number =>
  typeof v === 'number' && v >= 0 && v <= AUDIO_STEPS ? Math.round(v) : fallback;

export function loadAudioSettings(store: KeyValueStore | undefined): AudioSettings {
  try {
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO };
    const p = JSON.parse(raw) as Partial<AudioSettings>;
    return { master: valid(p.master, DEFAULT_AUDIO.master), music: valid(p.music, DEFAULT_AUDIO.music), effects: valid(p.effects, DEFAULT_AUDIO.effects) };
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

export function saveAudioSettings(store: KeyValueStore | undefined, s: AudioSettings): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Pas de stockage : réglages valables pour la session.
  }
}
