/**
 * Registre des zones du jeu, dans l'ordre de progression.
 * Ajouter une zone : créer son JSON (voir docs/format-niveau.md) puis l'ajouter à FILES.
 */
import { parseZone, type Zone } from '../game/zone';
import bureau from './bureau.json';
import etabli from './etabli.json';
import jouets from './jouets.json';
import malle from './malle.json';
import plancher from './plancher.json';
import trappe from './trappe.json';

const FILES: Record<string, unknown> = { plancher, malle, jouets, bureau, etabli, trappe };

/** Toutes les zones, validées au chargement (une erreur de format bloque le build par les tests). */
export const ZONES: readonly Zone[] = Object.entries(FILES).map(([file, raw]) => parseZone(raw, `src/zones/${file}.json`));

/** Nombre de secrets qui déclenche la fin douce (structure validée : 45). */
export const ENDING_AT = 45;
