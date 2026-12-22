/**
 * Contrôle des niveaux par rapport à la structure validée (Level Designer, 2026-11-20) :
 * nombre de secrets par zone et par recoin, identifiants, seuils d'ouverture atteignables.
 * Sans Three.js ni Rapier. Les contrôles physiques sont dans src/world/levelPhysics.ts.
 *
 * Une zone marquée `"draft": true` ne donne que des avertissements ; sans `draft`, ce sont des erreurs
 * qui font échouer la CI.
 */
import type { Zone } from './zone';

/** Structure validée : secrets attendus par zone, dans l'ordre de progression (66 au total). */
export const EXPECTED_SECRETS: Readonly<Record<string, number>> = {
  plancher: 6,
  malle: 15,
  jouets: 15,
  bureau: 15,
  etabli: 15,
  trappe: 0,
};

/** Une région de 15 secrets = 3 recoins de 5. */
export const NOOKS_PER_REGION = 3;
export const SECRETS_PER_NOOK = 5;

export type Severity = 'error' | 'warning';

export interface LevelIssue {
  zone: string;
  severity: Severity;
  message: string;
}

/** Ligne du bilan par zone. */
export interface ZoneSummary {
  zone: string;
  draft: boolean;
  secrets: number;
  expected: number | undefined;
}

export function summarize(zones: readonly Zone[]): ZoneSummary[] {
  return zones.map((z) => ({ zone: z.id, draft: z.draft, secrets: z.secrets.length, expected: EXPECTED_SECRETS[z.id] }));
}

export function checkLevels(zones: readonly Zone[], endingAt: number): LevelIssue[] {
  const issues: LevelIssue[] = [];
  const add = (z: Zone, message: string, always = false): void => {
    issues.push({ zone: z.id, severity: always || !z.draft ? 'error' : 'warning', message });
  };

  const ids = new Set(zones.map((z) => z.id));
  for (const id of Object.keys(EXPECTED_SECRETS)) {
    if (!ids.has(id)) issues.push({ zone: id, severity: 'error', message: `zone prévue par la structure mais absente de src/zones/index.ts` });
  }

  for (const z of zones) {
    const expected = EXPECTED_SECRETS[z.id];
    if (expected === undefined) {
      add(z, `zone hors de la structure validée (ajouter son nombre de secrets dans EXPECTED_SECRETS)`, true);
      continue;
    }
    if (z.secrets.length !== expected) add(z, `${z.secrets.length} secrets au lieu de ${expected}`);

    const pattern = new RegExp(`^${z.id}-\\d{2}$`);
    for (const s of z.secrets) {
      if (!pattern.test(s.id)) add(z, `secret « ${s.id} » : l'identifiant doit être de la forme ${z.id}-01`);
    }

    if (expected === NOOKS_PER_REGION * SECRETS_PER_NOOK) {
      const perNook = new Map<number, number>();
      for (const s of z.secrets) {
        if (s.nook === undefined) add(z, `secret « ${s.id} » sans recoin (nook)`);
        else perNook.set(s.nook, (perNook.get(s.nook) ?? 0) + 1);
      }
      if (z.nooks.length !== NOOKS_PER_REGION) add(z, `${z.nooks.length} recoins déclarés au lieu de ${NOOKS_PER_REGION}`);
      for (const n of z.nooks) {
        const count = perNook.get(n.id) ?? 0;
        if (count !== SECRETS_PER_NOOK) add(z, `recoin ${n.id} : ${count} secrets au lieu de ${SECRETS_PER_NOOK}`);
      }
    }
  }

  // Seuils d'ouverture : les secrets des zones ouvertes avant doivent suffire.
  for (const z of zones) {
    if (z.unlockAt === 0) continue;
    const before = zones.filter((o) => o.unlockAt < z.unlockAt);
    const available = before.reduce((n, o) => n + o.secrets.length, 0);
    if (available < z.unlockAt) {
      const draft = z.draft || before.some((o) => o.draft);
      issues.push({
        zone: z.id,
        severity: draft ? 'warning' : 'error',
        message: `s'ouvre à ${z.unlockAt} secrets mais les zones ouvertes avant n'en contiennent que ${available}`,
      });
    }
  }

  const total = zones.reduce((n, z) => n + z.secrets.length, 0);
  const finalZone = zones[zones.length - 1];
  if (finalZone && total < endingAt) {
    issues.push({
      zone: finalZone.id,
      severity: zones.some((z) => z.draft) ? 'warning' : 'error',
      message: `la fin douce demande ${endingAt} secrets mais le jeu n'en contient que ${total}`,
    });
  }
  return issues;
}
