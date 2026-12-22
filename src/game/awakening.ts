/** Réveil des couleurs (règles de production 3D, « Réveil des couleurs »). Sans Three.js. */

export const AWAKENING = {
  /** Durée de la vague de couleur partie d'un secret (s). */
  secretDuration: 2,
  /** Durée du réveil général quand la région est complète (s). */
  regionDuration: 3,
} as const;

/**
 * Niveau de réveil affiché d'un recoin, de 0 (palette endormie) à 1 (palette chaude).
 * Chaque secret ajoute un cran (1/n) ; la couleur y monte en douceur en AWAKENING.secretDuration.
 */
export class NookAwakening {
  private from = 0;
  private to = 0;
  private start = -Infinity;

  /** @param secretsInNook nombre de secrets du recoin (5, ou 3 au Plancher) */
  constructor(private readonly secretsInNook: number) {}

  /** Niveau final, une fois la transition terminée. */
  get target(): number {
    return this.to;
  }

  /** Fixe le niveau sans animation (entrée dans la zone, sauvegarde). */
  setFound(count: number): void {
    this.from = this.to = this.levelFor(count);
    this.start = -Infinity;
  }

  /** Un secret du recoin vient d'être trouvé : `count` secrets trouvés au temps `now` (s). */
  found(count: number, now: number): void {
    this.from = this.value(now);
    this.to = this.levelFor(count);
    this.start = now;
  }

  value(now: number): number {
    const x = Math.min(1, Math.max(0, (now - this.start) / AWAKENING.secretDuration));
    return this.from + (this.to - this.from) * x * x * (3 - 2 * x);
  }

  private levelFor(count: number): number {
    return this.secretsInNook > 0 ? Math.min(1, count / this.secretsInNook) : 1;
  }
}

/**
 * Recoin auquel appartient un objet de rayon `boundRadius` centré en `center` :
 * le plus proche qui le contient en entier. Un objet trop grand ou hors de tout recoin
 * (sol, murs, liaisons) renvoie null : il ne se réveille qu'avec la région complète.
 */
export function nookOf(center: { x: number; z: number }, boundRadius: number, nooks: readonly { id: number; center: { x: number; z: number }; radius: number }[]): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const n of nooks) {
    const d = Math.hypot(center.x - n.center.x, center.z - n.center.z);
    if (d + boundRadius <= n.radius && d < bestD) {
      bestD = d;
      best = n.id;
    }
  }
  return best;
}

/** Réveil général d'une région complète (sol, murs, liaisons entre recoins), de 0 à 1. */
export function regionWake(elapsedSinceComplete: number): number {
  const x = Math.min(1, Math.max(0, elapsedSinceComplete / AWAKENING.regionDuration));
  return x * x * (3 - 2 * x);
}

/** Mélange linéaire de deux couleurs RGB 0xRRGGBB. */
export function mixColor(sleep: number, warm: number, t: number): number {
  const ch = (c: number, s: number): number => (c >> s) & 0xff;
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(ch(sleep, s) + (ch(warm, s) - ch(sleep, s)) * t) << s;
  return out;
}
