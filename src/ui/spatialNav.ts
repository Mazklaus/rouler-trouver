/** Navigation au stick, aux flèches ou au pavé directionnel : choisit l'élément voisin dans une direction. Sans DOM. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Dir = 'up' | 'down' | 'left' | 'right';

/**
 * Indice du meilleur candidat dans la direction `dir` depuis `from`, ou -1.
 * On garde ceux dont le centre est du bon côté, et on pénalise l'écart sur l'axe perpendiculaire.
 */
export function pickNeighbor(from: Box, candidates: readonly Box[], dir: Dir): number {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  let best = -1;
  let bestScore = Infinity;
  candidates.forEach((c, i) => {
    const dx = c.x + c.w / 2 - cx;
    const dy = c.y + c.h / 2 - cy;
    const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const cross = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (main <= 1) return;
    const score = main + cross * 2;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
