/** Prochain réveil annoncé dans le carnet : quelle région, et combien de secrets il manque. Sans DOM. */
import type { Zone } from '../game/zone';

export interface ProgressLike {
  readonly totalFound: number;
  isUnlocked(zoneId: string): boolean;
}

/**
 * La prochaine région à se réveiller (dans l'ordre de progression) et les secrets qui manquent.
 * Une fois toutes les régions réveillées, c'est la trappe (fin douce à `endingAt`). Null quand tout est ouvert.
 */
export function nextWake(zones: readonly Zone[], progress: ProgressLike, endingAt: number): { zoneId: string; missing: number } | null {
  for (const z of zones) {
    if (z.secrets.length === 0 || progress.isUnlocked(z.id)) continue;
    return { zoneId: z.id, missing: Math.max(1, z.unlockAt - progress.totalFound) };
  }
  if (progress.totalFound < endingAt) return { zoneId: 'trappe', missing: endingAt - progress.totalFound };
  return null;
}
