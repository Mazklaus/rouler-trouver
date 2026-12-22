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
interface RawNotebook {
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
const raw = data as unknown as { regions?: Record<string, RawRegion>; secrets?: RawSecret[]; fin?: RawEnding; carnet?: RawNotebook };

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
 * Ligne du carnet sur la page de la prochaine région endormie (Game Designer, validée par le GD) :
 * « Encore N secrets, et elle se réveille. » Pour le Plancher, une fois toutes les régions éveillées,
 * elle compte les secrets qui restent avant que la trappe s'entrouvre. Null sur toute autre page.
 */
export function wakeLine(
  zones: readonly { id: string; unlockAt: number; trapdoor?: unknown }[],
  pageZone: string,
  totalFound: number,
  endingAt: number,
): string | null {
  const c = raw.carnet ?? {};
  const next = [...zones].filter((z) => z.unlockAt > totalFound).sort((a, b) => a.unlockAt - b.unlockAt)[0];
  if (next) {
    if (next.id !== pageZone) return null;
    const n = next.unlockAt - totalFound;
    const pronoun = raw.regions?.[next.id]?.pronom ?? 'elle';
    const t = n === 1 ? c.reveil_un : c.reveil_plusieurs;
    return t ? t.replace('{n}', String(n)).replace('{pronom}', pronoun) : null;
  }
  const home = zones.find((z) => z.trapdoor);
  if (!home || home.id !== pageZone || totalFound >= endingAt) return null;
  const n = endingAt - totalFound;
  const t = n === 1 ? c.trappe_un : c.trappe_plusieurs;
  return t ? t.replace('{n}', String(n)) : null;
}

export function zoneTheme(id: string): string | undefined {
  return raw.regions?.[id]?.theme;
}
