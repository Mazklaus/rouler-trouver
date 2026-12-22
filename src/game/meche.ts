/** Monsieur Mèche : lampe de poche fixe à l'entrée d'un recoin (règles de production 3D, partie 2). Sans Three.js. */

export const MECHE = {
  /** En dessous de cette distance de Bouli (m), il se réveille. */
  wakeRadius: 4,
  /** Durée d'un balayage complet du faisceau (s). */
  sweepPeriod: 8,
  /** Toutes les blinkPeriod secondes : deux clignements turquoise et un déclic. */
  blinkPeriod: 8,
  /** Durée d'un clignement et de la pause qui suit (s). */
  blinkOn: 0.18,
  blinkOff: 0.18,
} as const;

/** Endormi (loin), clignote (proche, il reste un secret dans son recoin), content (recoin complet). */
export type MecheMood = 'asleep' | 'blinking' | 'content';

/** Humeur de Monsieur Mèche selon la distance de Bouli et ce qui reste à trouver dans SON recoin. */
export function mecheMood(distance: number, remainingInNook: number): MecheMood {
  if (remainingInNook <= 0) return 'content';
  if (distance > MECHE.wakeRadius) return 'asleep';
  return 'blinking';
}

/**
 * Angle du faisceau autour de la verticale (radians) au temps `t` depuis le réveil.
 * Il balaie le recoin d'un mouvement régulier et ne s'arrête jamais sur un point précis.
 */
export function beamAngle(t: number, sweepHalfAngle: number): number {
  return Math.sin((t / MECHE.sweepPeriod) * Math.PI * 2) * sweepHalfAngle;
}

/** Le faisceau est-il turquoise à l'instant `t` (depuis le début du cycle de clignement) ? */
export function blinkLit(t: number): boolean {
  const phase = ((t % MECHE.blinkPeriod) + MECHE.blinkPeriod) % MECHE.blinkPeriod;
  const step = MECHE.blinkOn + MECHE.blinkOff;
  return phase < 2 * step && phase % step < MECHE.blinkOn;
}

/** Vrai si un déclic doit sonner entre `prev` et `t` (une fois par cycle, après les deux clignements). */
export function blinkClick(prev: number, t: number): boolean {
  const at = 2 * (MECHE.blinkOn + MECHE.blinkOff);
  const cycle = (x: number): number => Math.floor((x - at) / MECHE.blinkPeriod);
  return t > prev && cycle(t) > cycle(prev);
}
