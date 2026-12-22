/**
 * Paramètres sonores purs (sans Web Audio), pour être testés avec Vitest.
 * Le moteur `src/audio/AudioEngine.ts` les traduit en nœuds Web Audio.
 * Référence : /mnt/project-files/son/note-intentions-sonores.md (validée par le Game Director).
 */

import type { Surface, Zone } from './zone';

export type Vec3Like = { x: number; y: number; z: number };

/** Matières de sol du grenier. Chaque bloc de niveau pourra en porter une. */
export type SurfaceMaterial = Surface;

export interface MaterialVoice {
  /** Fréquence du filtre (Hz) à vitesse nulle, puis à vitesse max. */
  cutoffMin: number;
  cutoffMax: number;
  /** Type de filtre principal du bruit de roulé. */
  filter: 'lowpass' | 'bandpass';
  q: number;
  /** Gain du roulé à vitesse max (avant le gain SFX). */
  gain: number;
  /** Profondeur de la modulation « tour de boule » (0 = lisse, 1 = très marqué). */
  wobble: number;
  /** Petits craquements (papier, carton) : nombre moyen par seconde à vitesse max. */
  crackle: number;
  /** Résonance creuse (bois, carton) : fréquence d'un pic ajouté, 0 = aucun. */
  body: number;
}

/** Bouli est une boule de laine : toutes les matières restent feutrées, jamais dures. */
export const MATERIALS: Record<SurfaceMaterial, MaterialVoice> = {
  wood: { cutoffMin: 500, cutoffMax: 1800, filter: 'bandpass', q: 0.9, gain: 0.5, wobble: 0.35, crackle: 0, body: 320 },
  felt: { cutoffMin: 250, cutoffMax: 700, filter: 'lowpass', q: 0.5, gain: 0.45, wobble: 0.2, crackle: 0, body: 0 },
  cardboard: { cutoffMin: 400, cutoffMax: 1300, filter: 'bandpass', q: 1.1, gain: 0.5, wobble: 0.3, crackle: 3, body: 220 },
  paper: { cutoffMin: 1200, cutoffMax: 3800, filter: 'bandpass', q: 0.7, gain: 0.3, wobble: 0.15, crackle: 14, body: 0 },
  wool: { cutoffMin: 200, cutoffMax: 550, filter: 'lowpass', q: 0.4, gain: 0.4, wobble: 0.15, crackle: 0, body: 0 },
  fabric: { cutoffMin: 300, cutoffMax: 900, filter: 'lowpass', q: 0.6, gain: 0.45, wobble: 0.25, crackle: 0, body: 0 },
  wicker: { cutoffMin: 700, cutoffMax: 2200, filter: 'bandpass', q: 1.2, gain: 0.4, wobble: 0.45, crackle: 6, body: 420 },
  metal: { cutoffMin: 900, cutoffMax: 3000, filter: 'bandpass', q: 3, gain: 0.3, wobble: 0.3, crackle: 0, body: 760 },
  clay: { cutoffMin: 150, cutoffMax: 450, filter: 'lowpass', q: 1.4, gain: 0.5, wobble: 0.5, crackle: 0, body: 140 },
};

/** Vitesse (m/s) à partir de laquelle le roulé est à son maximum. */
export const ROLL_MAX_SPEED = 8;

export interface RollParams {
  gain: number;
  cutoff: number;
  /** Fréquence de la modulation « tour de boule » (Hz) = tours par seconde. */
  wobbleRate: number;
  crackleRate: number;
}

/** Roulé selon la vitesse et le sol. En l'air, silence. */
export function rollParams(speed: number, grounded: boolean, material: SurfaceMaterial, ballRadius = 0.5): RollParams {
  const v = MATERIALS[material];
  const t = Math.min(Math.max(speed / ROLL_MAX_SPEED, 0), 1);
  // Courbe douce : très présent dès qu'on prend de l'élan, quasi muet à l'arrêt.
  const shaped = t < 0.02 ? 0 : Math.sqrt(t);
  return {
    gain: grounded ? v.gain * shaped : 0,
    cutoff: v.cutoffMin + (v.cutoffMax - v.cutoffMin) * t,
    wobbleRate: speed / (2 * Math.PI * ballRadius),
    crackleRate: grounded ? v.crackle * t : 0,
  };
}

/** Atterrissage : le « plop » n'existe qu'au-delà d'un petit choc, et sature doucement. */
export function landingGain(impactSpeed: number): number {
  if (impactSpeed < 1.5) return 0;
  return Math.min((impactSpeed - 1.5) / 6, 1) * 0.6;
}

/** Distance (m) au-delà de laquelle l'indice d'un secret ne s'entend plus. */
export const HINT_RANGE = 9;

/** Présence de l'indice sonore selon la distance au secret : 0 loin, 1 tout près. */
export function hintLevel(distance: number): number {
  if (distance >= HINT_RANGE) return 0;
  if (distance <= 1) return 1;
  const t = 1 - (distance - 1) / (HINT_RANGE - 1);
  return t * t;
}

/** Intervalle moyen (s) entre deux tintements d'indice : plus serré quand on s'approche. */
export function hintInterval(level: number): number {
  return 2.4 - 1.8 * Math.min(Math.max(level, 0), 1);
}

/** Atténuation de la musique près d'un secret, pour laisser entendre l'indice. */
export function musicDuck(nearestHintLevel: number): number {
  return 1 - 0.55 * Math.min(Math.max(nearestHintLevel, 0), 1);
}

/** La4 = 440 Hz. */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Tonalité du jeu : fa majeur, chaud et simple. */
export const KEY_ROOT = 65; // fa4

/**
 * Signature de découverte : arpège montant fa-la-do-fa, toujours le même (boîte à musique).
 * `rarity` > 0 ajoute une note d'ornement en haut (secrets rares, fin de recoin).
 */
export function discoveryMotif(rarity = 0): { midi: number; at: number; dur: number }[] {
  const base = [0, 4, 7, 12].map((iv, i) => ({ midi: KEY_ROOT + 12 + iv, at: i * 0.11, dur: i === 3 ? 1.4 : 0.5 }));
  if (rarity > 0) base.push({ midi: KEY_ROOT + 12 + 16, at: 0.6, dur: 1.6 });
  return base;
}

/** Couches musicales d'une zone, de la plus discrète à la plus riche. */
export type MusicLayer = 'pad' | 'kalimba' | 'bass' | 'musicbox';
export const LAYER_ORDER: MusicLayer[] = ['pad', 'kalimba', 'bass', 'musicbox'];

/**
 * Nombre de couches actives : la zone endormie n'a que le pad ;
 * chaque secret trouvé la réveille un peu (une couche de plus tous les `perLayer` secrets).
 */
export function activeLayers(found: number, total: number): number {
  if (total <= 0) return 1;
  const perLayer = Math.max(1, Math.ceil(total / (LAYER_ORDER.length - 1)));
  return Math.min(LAYER_ORDER.length, 1 + Math.floor(found / perLayer));
}

/** Grille d'accords du Plancher (degrés en demi-tons depuis fa) : I - vi - IV - V, une mesure chacun. */
export const PLANCHER_CHORDS: number[][] = [
  [0, 4, 7], // fa
  [-3, 0, 4], // ré mineur
  [-7, -3, 0], // si bémol
  [-5, -1, 2], // do
];

/** Couches actives d'après le réveil de la zone (0 à 1), comme envoyé par le jeu. */
export function layersFromWake(wake: number): number {
  const w = Math.min(Math.max(wake, 0), 1);
  return Math.min(LAYER_ORDER.length, 1 + Math.floor(w * (LAYER_ORDER.length - 1) + 1e-9));
}

/** Ce que le son doit savoir de la progression (sous-ensemble de Progress). */
export interface ProgressView {
  readonly totalFound: number;
  isFound(secretId: string): boolean;
  isUnlocked(zoneId: string): boolean;
  isSwitchOn(id: string): boolean;
}

/** Secrets qui tintent : pas encore trouvés, et déjà apparus (interrupteur pressé si besoin). */
export function hintTargets(zone: Zone, progress: ProgressView): { id: string; position: Vec3Like }[] {
  return zone.secrets
    .filter((s) => !progress.isFound(s.id) && (!s.requires || progress.isSwitchOn(s.requires)))
    .map((s) => ({ id: s.id, position: s.position }));
}

export interface SleeperDef {
  id: string;
  position: Vec3Like;
  kind: 'lamp' | 'furniture';
}

/**
 * Dormeurs de la zone : chaque Monsieur Mèche dont le recoin a encore des secrets,
 * et chaque passage vers une zone encore endormie (le meuble ronfle jusqu'à son réveil).
 */
export function sleepersFor(zone: Zone, progress: ProgressView): SleeperDef[] {
  const lamps: SleeperDef[] = zone.meches
    .filter((m) => zone.secrets.some((s) => s.nook === m.nook && !progress.isFound(s.id)))
    .map((m) => ({ id: lampId(m.nook), position: m.position, kind: 'lamp' }));
  const furniture: SleeperDef[] = zone.portals
    .filter((p) => !progress.isUnlocked(p.to))
    .map((p) => ({ id: furnitureId(p.to), position: p.center, kind: 'furniture' }));
  return [...lamps, ...furniture];
}

export const lampId = (nook: number): string => `meche-${nook}`;
export const furnitureId = (zoneId: string): string => `meuble-${zoneId}`;
