/**
 * Palette de la direction artistique (planche validée par le Game Director).
 * Chaque couleur de décor a une version « éveillée » (chaude) et « endormie » (désaturée) :
 * une région se recolore de l'une à l'autre au fil des secrets trouvés.
 * Le rose Héros et le turquoise Indice ne changent jamais.
 */
import { Color } from 'three';

export const AWAKE = {
  cream: 0xfff4e2, // ciel, fonds
  honey: 0xf6c177, // lumière, sable, bois clair
  terracotta: 0xe9875b, // toits, terre, carton
  moss: 0x8fbf6a, // feutre vert, herbe
  fir: 0x4e8a6b, // arbres, ombres vertes
  lake: 0x7fb8d6, // eau, papier calque
} as const;

export const ASLEEP: Record<PaletteKey, number> = {
  cream: 0xe8e1d6,
  honey: 0xc9b9a0,
  terracotta: 0xb59a8c,
  moss: 0xa7ae98,
  fir: 0x7f8e86,
  lake: 0xa3b2b9,
};

export type PaletteKey = keyof typeof AWAKE;

/** Contours, texte, ombres (jamais de noir). */
export const COCOA = 0x3b2a24;
/** Réservé à Bouli. */
export const HERO = 0xff5c8a;
/** Teintes de laine de Bouli (variantes du rose héros, toujours saturées). */
export const HERO_SHADE = 0xe24a78;
export const HERO_LIGHT = 0xff8fae;
/** Réservé aux signes de secrets. Toujours doublé d'une forme ou d'une animation. */
export const HINT = 0x36e0c8;

/** Couleurs réservées : aucun décor ne doit les utiliser (vérifié par les tests). */
export const RESERVED = [HERO, HERO_SHADE, HERO_LIGHT, HINT] as const;

const tmpA = new Color();
const tmpB = new Color();

/** Couleur d'une teinte de décor pour un niveau de réveil de 0 (endormi) à 1 (éveillé). */
export function wakeColor(key: PaletteKey, wake: number, out = new Color()): Color {
  const t = Math.min(1, Math.max(0, wake));
  tmpA.setHex(ASLEEP[key]);
  tmpB.setHex(AWAKE[key]);
  return out.copy(tmpA).lerp(tmpB, t);
}
