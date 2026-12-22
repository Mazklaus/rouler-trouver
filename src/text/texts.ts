/**
 * Textes du jeu (fr), fournis par le Narrative Designer : src/text/textes-fr.json.
 * Indexés par id de zone et id de secret ; les niveaux n'en contiennent aucun.
 */
import data from './textes-fr.json';

export interface SecretText {
  name: string;
  label: string;
  /** Indices progressifs du carnet, du plus vague au plus précis (vide si pas encore écrits). */
  hints: string[];
}

interface RawSecret {
  id: string;
  nom?: string | null;
  etiquette?: string | null;
  indices?: string[] | null;
}
interface RawRegion {
  nom?: string;
  theme?: string;
  pronom?: string;
}
interface RawCarnet {
  reveil_plusieurs?: string;
  reveil_un?: string;
  trappe_plusieurs?: string;
  trappe_un?: string;
}
interface RawEnding {
  etiquette_trappe?: string;
  page_fin?: string;
  apres_fin?: string;
  page_complete?: string;
}
const raw = data as unknown as { regions?: Record<string, RawRegion>; secrets?: RawSecret[]; fin?: RawEnding; carnet?: RawCarnet };

const secrets = new Map<string, SecretText>();
for (const s of raw.secrets ?? []) {
  secrets.set(s.id, { name: s.nom ?? '', label: s.etiquette ?? '', hints: (s.indices ?? []).filter((h) => typeof h === 'string') });
}

export function secretText(id: string): SecretText | undefined {
  return secrets.get(id);
}

/** Nom affiché d'une zone ; repli sur le nom du fichier de niveau. */
export function zoneName(id: string, fallback: string): string {
  return raw.regions?.[id]?.nom ?? fallback;
}

/** Textes de la fin douce (affichés : étiquette de la trappe, pages du carnet). */
export function endingTexts(): { trapdoorLabel: string; page: string; after: string; complete: string } {
  const f = raw.fin ?? {};
  return { trapdoorLabel: f.etiquette_trappe ?? '', page: f.page_fin ?? '', after: f.apres_fin ?? '', complete: f.page_complete ?? '' };
}

/**
 * Phrase du carnet sur la page de la prochaine région endormie (Narrative Designer, objet « carnet »).
 * Vide si le texte manque.
 */
export function wakeLine(zoneId: string, missing: number): string {
  const c = raw.carnet ?? {};
  const trappe = zoneId === 'trappe';
  const tpl = (trappe ? (missing > 1 ? c.trappe_plusieurs : c.trappe_un) : missing > 1 ? c.reveil_plusieurs : c.reveil_un) ?? '';
  return tpl.replace('{n}', String(missing)).replace('{pronom}', raw.regions?.[zoneId]?.pronom ?? 'elle');
}

export function zoneTheme(id: string): string | undefined {
  return raw.regions?.[id]?.theme;
}
