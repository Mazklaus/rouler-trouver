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
}
const raw = data as unknown as { regions?: Record<string, RawRegion>; secrets?: RawSecret[] };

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

export function zoneTheme(id: string): string | undefined {
  return raw.regions?.[id]?.theme;
}
