/** Réveil des couleurs (règles de production 3D, « Réveil des couleurs »). Sans Three.js. */

export const AWAKENING = {
  /** Durée de la vague de couleur partie d'un secret (s). */
  secretDuration: 2,
  /** Durée du réveil général quand la région est complète (s). */
  regionDuration: 3,
} as const;

/** Une vague de couleur qui part d'un point. */
interface Wave {
  origin: { x: number; z: number };
  /** Cran atteint quand la vague est passée, de 0 à 1. */
  from: number;
  to: number;
  start: number;
}

/**
 * Niveau de réveil d'un recoin, de 0 (palette endormie) à 1 (palette chaude).
 * Chaque secret ajoute un cran (1/n), qui s'étend depuis le secret jusqu'au bord du recoin en 2 s.
 */
export class NookAwakening {
  private waves: Wave[] = [];
  private level = 0;

  /**
   * @param secretsInNook nombre de secrets du recoin (5, ou 3 au Plancher)
   * @param radius rayon du recoin (m) : la vague le parcourt en AWAKENING.secretDuration
   */
  constructor(
    private readonly secretsInNook: number,
    private readonly radius: number,
  ) {}

  /** Niveau final, une fois toutes les vagues passées. */
  get target(): number {
    return this.level;
  }

  /** Un secret du recoin vient d'être trouvé, à `origin`, au temps `now` (s). */
  secretFound(origin: { x: number; z: number }, now: number): void {
    const from = this.level;
    this.level = Math.min(1, this.level + 1 / this.secretsInNook);
    this.waves.push({ origin, from, to: this.level, start: now });
  }

  /** Restaure un état sauvegardé, sans animation. */
  setFound(count: number): void {
    this.level = Math.min(1, count / this.secretsInNook);
    this.waves = [];
  }

  /** Niveau de réveil d'un point du recoin au temps `now`. */
  levelAt(p: { x: number; z: number }, now: number): number {
    let value = this.waves.length ? this.waves[0]!.from : this.level;
    for (const w of this.waves) {
      const front = ((now - w.start) / AWAKENING.secretDuration) * this.radius;
      const d = Math.hypot(p.x - w.origin.x, p.z - w.origin.z);
      // Bord adouci de 1 m pour que la couleur coule au lieu de sauter.
      const k = Math.min(1, Math.max(0, (front - d) / 1 + 0.5));
      value = w.from + (w.to - w.from) * k;
      if (k < 1) break;
    }
    return value;
  }

  /** Oublie les vagues terminées. */
  prune(now: number): void {
    const done = (w: Wave): boolean => now - w.start > AWAKENING.secretDuration * 2;
    while (this.waves.length && done(this.waves[0]!)) this.waves.shift();
  }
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
