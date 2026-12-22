/**
 * Couleur par défaut des blocs selon leur matière, tant qu'un bloc n'a pas de `model`.
 * Réglage de la direction artistique.
 */
import type { BlockKind, Surface } from '../game/zone';
import type { PaletteKey } from './palette';

export const SURFACE_PALETTE: Record<Surface, PaletteKey> = {
  wood: 'honey',
  felt: 'moss',
  cardboard: 'terracotta',
  paper: 'cream',
  wool: 'terracotta',
  fabric: 'lake',
  wicker: 'honey',
  clay: 'terracotta',
  metal: 'fir',
};

export const KIND_PALETTE: Partial<Record<BlockKind, PaletteKey>> = {
  bounce: 'terracotta',
};
