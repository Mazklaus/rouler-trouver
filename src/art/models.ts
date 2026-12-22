/**
 * Registre des modèles 3D. Les niveaux JSON déclarent des props par leur clé
 * (`{ "model": "bobine", ... }`) ; le jeu demande le rendu ici. Aucun modèle n'a de physique :
 * les colliders restent dans le niveau.
 */
import type * as THREE from 'three';
import { BUREAU_MODELS } from './bureau';
import { ETABLI_MODELS } from './etabli';
import { FIN_MODELS } from './fin';
import { createBouli, createMeche } from './characters';
import { createHint } from './hint';
import { JOUETS_MODELS } from './jouets';
import { MALLE_MODELS } from './malle';
import { PLANCHER_MODELS } from './plancher';
import { DOOR_MODELS } from './portes';
import { SWITCH_MODELS } from './switches';

export const MODELS: Record<string, () => THREE.Object3D> = {
  bouli: createBouli,
  meche: createMeche,
  indice: createHint,
  ...PLANCHER_MODELS,
  ...SWITCH_MODELS,
  ...MALLE_MODELS,
  ...JOUETS_MODELS,
  ...BUREAU_MODELS,
  ...ETABLI_MODELS,
  ...FIN_MODELS,
  ...DOOR_MODELS,
};
