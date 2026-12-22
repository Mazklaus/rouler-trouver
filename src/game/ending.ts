/**
 * Fin douce (décision du Game Director, 2026-12-22) : elle se joue sur place dans le Plancher.
 * Déroulé du Narrative Designer (textes-fr.json, fin.sequence), sans texte :
 * Monsieur Mèche éclaire la trappe, la trappe s'entrouvre et laisse passer la lumière,
 * Bouli roule jusqu'au bord de la lumière et tourne sur lui-même, puis le joueur reprend la main.
 * Ce module ne fait que la chronologie ; GameScene la joue.
 */
import type { Vec3 } from './zone';

/** Durées des étapes (s). */
export const ENDING = {
  /** Mèche s'allume sur la trappe, la caméra s'y tourne. */
  light: 0.8,
  /** La trappe s'entrouvre (k de 0 à 1). */
  open: 1.6,
  /** Bouli roule au bord de la lumière (au plus). */
  roll: 3.2,
  /** Bouli tourne sur lui-même. */
  spin: 1.2,
  /** Distance au bord à laquelle Bouli s'arrête (m). */
  arrive: 0.35,
  /** Fondu de la pleine lumière vers la lueur douce, une fois la main rendue (s). */
  glowFade: 2.5,
  /** Au-delà de cette distance au bord (m), la séquence commence par poser Bouli au point d'arrivée de la trappe. */
  reach: 3.5,
  /** Force de l'entrée de déplacement simulée (0 à 1) : un roulé doux. */
  push: 0.55,
  /** Vitesse de rotation sur lui-même (rad/s). */
  spinRate: 9,
} as const;

export type EndingPhase = 'light' | 'open' | 'roll' | 'spin' | 'done';

export interface EndingFrame {
  phase: EndingPhase;
  /** Ouverture de la trappe, de 0 à 1 (userData.setOpen du modèle trappe-fin). */
  open: number;
}

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export const ENDING_TOTAL = ENDING.light + ENDING.open + ENDING.roll + ENDING.spin;

/** État de la séquence à l'instant t (s depuis son début). */
export function endingFrame(t: number): EndingFrame {
  const open = smooth((t - ENDING.light) / ENDING.open);
  let at = ENDING.light;
  if (t < at) return { phase: 'light', open };
  if (t < (at += ENDING.open)) return { phase: 'open', open };
  if (t < (at += ENDING.roll)) return { phase: 'roll', open };
  if (t < (at += ENDING.spin)) return { phase: 'spin', open };
  return { phase: 'done', open };
}

/**
 * Entrée de déplacement qui mène Bouli vers le bord de la lumière, pour une caméra de yaw 0
 * (même convention que Controls : x pousse vers +X, y vers -Z). Nulle une fois arrivé.
 */
export function steerToward(from: Vec3, to: Vec3): { x: number; y: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  if (d < ENDING.arrive) return { x: 0, y: 0 };
  // On ralentit en approchant pour ne pas dépasser le bord.
  const k = (ENDING.push * Math.min(1, d / 1.5)) / d;
  return { x: dx * k, y: -dz * k };
}
