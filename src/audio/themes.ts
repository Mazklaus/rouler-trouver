/**
 * Thèmes musicaux et ambiances par zone : des données seules, sans Web Audio (testées avec Vitest).
 * Toutes les zones restent en fa : la signature de découverte (fa-la-do-fa) sonne juste partout,
 * et chaque région change de caractère par le tempo, la mesure, les accords et les instruments.
 */
import { PLANCHER_CHORDS } from '../game/sound';

/** Timbres disponibles pour les couches mélodiques (synthèse dans MusicPlayer). */
export type Instrument =
  | 'kalimba'
  | 'musicbox'
  | 'marimba'
  | 'guitar'
  | 'accordion'
  | 'toypiano'
  | 'glockenspiel'
  | 'pizzicato'
  | 'celesta'
  | 'woodblock'
  | 'clockwork';

export type PadTimbre = 'felt' | 'accordion' | 'strings' | 'organ' | 'air';

export interface MusicTheme {
  name: string;
  bpm: number;
  /** Croches par mesure : 8 = 4/4, 6 = 6/8 (balancé). */
  stepsPerBar: number;
  /** Accords en demi-tons depuis fa, une mesure chacun. */
  chords: number[][];
  pad: PadTimbre;
  /** Couche 2 : arpège clairsemé. */
  arp: Instrument;
  arpSteps: number[];
  /** Couche 3 : basse. */
  bass: Instrument;
  bassSteps: number[];
  /** Couche 4 : mélodie. */
  lead: Instrument;
  /** Mélodie écrite (demi-tons depuis fa5, null = silence), une valeur par croche, en boucle. Sinon improvisée. */
  melody?: (number | null)[];
  /** Gamme de la mélodie improvisée (demi-tons depuis fa5). */
  scale: number[];
  /** Probabilité de sauter une note (silence). */
  rest: number;
  /** Retard des croches paires (0 = droit, 0.33 = swing ternaire). */
  swing: number;
}

const PENTA = [0, 2, 4, 7, 9, 12];

export const THEMES = {
  /** Plancher : le grenier qui dort, piano feutré et kalimba. */
  plancher: {
    name: 'Plancher',
    bpm: 72,
    stepsPerBar: 8,
    chords: PLANCHER_CHORDS,
    pad: 'felt',
    arp: 'kalimba',
    arpSteps: [0, 3, 5, 6],
    bass: 'marimba',
    bassSteps: [0, 4],
    lead: 'musicbox',
    scale: PENTA,
    rest: 0.3,
    swing: 0,
  },
  /** Malle de voyage : valse lente en 6/8, accordéon et guitare, une touche lydienne (sol majeur) qui sent le large. */
  malle: {
    name: 'Malle',
    bpm: 66,
    stepsPerBar: 6,
    chords: [
      [0, 4, 7], // fa
      [2, 7, 11], // sol (lydien)
      [-3, 0, 4], // ré mineur
      [-7, -3, 0], // si bémol
      [0, 4, 7],
      [2, 7, 11],
      [-5, -1, 2], // do
      [-5, -1, 2],
    ],
    pad: 'accordion',
    arp: 'guitar',
    arpSteps: [0, 2, 3, 4],
    bass: 'pizzicato',
    bassSteps: [0, 3],
    lead: 'musicbox',
    scale: [0, 2, 4, 6, 7, 9, 12], // fa lydien (si bécarre)
    rest: 0.35,
    swing: 0,
  },
  /** Boîte à jouets : sautillant et malicieux, piano-jouet et glockenspiel, léger swing. */
  jouets: {
    name: 'Jouets',
    bpm: 92,
    stepsPerBar: 8,
    chords: [
      [0, 4, 7], // fa
      [-7, -3, 0], // si bémol
      [0, 4, 7],
      [-5, -1, 2, 5], // do7
      [-3, 0, 4], // ré mineur
      [-7, -3, 0],
      [-5, -1, 2, 5],
      [0, 4, 7],
    ],
    pad: 'felt',
    arp: 'toypiano',
    arpSteps: [0, 2, 3, 4, 6],
    bass: 'woodblock',
    bassSteps: [0, 2, 4, 6],
    lead: 'glockenspiel',
    scale: [0, 2, 4, 5, 7, 9, 12],
    rest: 0.25,
    swing: 0.3,
  },
  /** Bureau-tiroirs : l'école, studieux et curieux, pizzicati et célesta sur une horloge qui bat. */
  bureau: {
    name: 'Bureau',
    bpm: 80,
    stepsPerBar: 8,
    chords: [
      [-3, 0, 4], // ré mineur
      [-7, -2, 2], // sol mineur (en dessous)
      [-5, -1, 2], // do
      [0, 4, 7], // fa
      [-7, -3, 0], // si bémol
      [-8, -5, -1, 2], // mi demi-diminué
      [-3, 1, 4], // la majeur (dominante de ré)
      [-3, 0, 4],
    ],
    pad: 'strings',
    arp: 'pizzicato',
    arpSteps: [0, 2, 4, 6],
    bass: 'clockwork',
    bassSteps: [0, 2, 4, 6],
    lead: 'celesta',
    scale: [-3, 0, 2, 4, 5, 7, 9],
    rest: 0.35,
    swing: 0,
  },
  /** Établi : les inventions, un petit mécanisme qui tourne (ostinato de marimba, engrenages). */
  etabli: {
    name: 'Établi',
    bpm: 84,
    stepsPerBar: 8,
    chords: [
      [0, 5, 7], // fa sus4
      [0, 4, 7], // fa
      [-3, 0, 4], // la mineur / ré mineur
      [-4, 0, 3], // la mineur
      [-7, -3, 0, 4], // si bémol maj7
      [-7, -3, 0, 4],
      [-5, 0, 2], // do sus4
      [-5, -1, 2], // do
    ],
    pad: 'organ',
    arp: 'marimba',
    arpSteps: [0, 1, 2, 3, 4, 5, 6, 7],
    bass: 'clockwork',
    bassSteps: [0, 3, 6],
    lead: 'kalimba',
    scale: PENTA,
    rest: 0.2,
    swing: 0,
  },
  /** Trappe : l'air du dehors passe par l'entrebâillement, presque rien, très ouvert. */
  trappe: {
    name: 'Trappe',
    bpm: 58,
    stepsPerBar: 8,
    chords: [
      [0, 7, 12], // fa (quinte à vide)
      [-7, 0, 5], // si bémol / fa
      [0, 5, 7], // fa sus4
      [-5, 0, 7], // do / fa
    ],
    pad: 'air',
    arp: 'glockenspiel',
    arpSteps: [0, 5],
    bass: 'marimba',
    bassSteps: [0],
    lead: 'musicbox',
    scale: PENTA,
    rest: 0.5,
    swing: 0,
  },
  /**
   * Fin douce : berceuse en boîte à musique, la signature fa-la-do-fa devenue mélodie.
   * Toutes les couches jouent, et la mélodie est écrite.
   */
  fin: {
    name: 'Fin',
    bpm: 60,
    stepsPerBar: 6,
    chords: [
      [0, 4, 7],
      [-7, -3, 0],
      [-3, 0, 4],
      [-5, -1, 2],
      [0, 4, 7],
      [-7, -3, 0],
      [-5, -1, 2, 5],
      [0, 4, 7],
    ],
    pad: 'felt',
    arp: 'kalimba',
    arpSteps: [0, 2, 4],
    bass: 'marimba',
    bassSteps: [0],
    lead: 'musicbox',
    // fa la do | fa - - | ré do la | sol - - | la do fa | ré - do | sol la si♭ | la - - …
    melody: [
      0, 4, 7, 12, null, null,
      9, 7, 4, 2, null, null,
      4, 7, 12, 9, null, 7,
      2, 4, 5, 4, null, null,
      0, 4, 7, 12, null, 14,
      12, 9, 7, 5, null, null,
      4, 2, -1, 2, null, null,
      0, null, null, null, null, null,
    ],
    scale: PENTA,
    rest: 0,
    swing: 0,
  },
} satisfies Record<string, MusicTheme>;

export type ThemeKey = keyof typeof THEMES;

export function themeFor(musicKey: string): MusicTheme {
  return (THEMES as Record<string, MusicTheme>)[musicKey] ?? THEMES.plancher;
}

/* ---------- Ambiances ---------- */

/** Petits évènements d'ambiance, synthétisés par Ambience.ts. */
export type AmbientEvent =
  | 'dust' // grain de poussière qui tinte dans la lumière
  | 'creak' // poutre ou cuir qui grince
  | 'rope' // cordage qui se tend
  | 'gull' // mouette lointaine (souvenir de voyage)
  | 'ratchet' // ressort de jouet qu'on remonte
  | 'spinner' // toupie qui ronronne
  | 'tinybell' // grelot
  | 'tick' // horloge
  | 'page' // page qui se soulève
  | 'scratch' // crayon qui gratte
  | 'gear' // engrenage
  | 'spring' // ressort
  | 'tap' // petit marteau au loin
  | 'bird'; // oiseau du dehors

export interface Ambience {
  /** Souffle de fond : fréquence du filtre (Hz), gain, période de la houle (s). */
  bed: { cutoff: number; gain: number; swell: number };
  /** Évènements et leur fréquence moyenne (par minute). */
  events: Partial<Record<AmbientEvent, number>>;
}

export const AMBIENCES: Record<string, Ambience> = {
  plancher: { bed: { cutoff: 380, gain: 0.035, swell: 11 }, events: { dust: 5, creak: 1.5 } },
  malle: { bed: { cutoff: 520, gain: 0.06, swell: 7 }, events: { creak: 3, rope: 2, gull: 1.2 } },
  jouets: { bed: { cutoff: 420, gain: 0.03, swell: 10 }, events: { ratchet: 1.5, spinner: 1, tinybell: 3 } },
  bureau: { bed: { cutoff: 360, gain: 0.03, swell: 12 }, events: { tick: 60, page: 1.5, scratch: 2 } },
  etabli: { bed: { cutoff: 340, gain: 0.035, swell: 9 }, events: { gear: 4, spring: 1.5, tap: 2 } },
  trappe: { bed: { cutoff: 900, gain: 0.05, swell: 6 }, events: { bird: 5, dust: 3 } },
};

export function ambienceFor(zoneId: string): Ambience {
  return AMBIENCES[zoneId] ?? AMBIENCES.plancher!;
}
