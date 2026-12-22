/**
 * Contrôle des niveaux dans la CI : structure validée (6/15/15/15/15/0 secrets, 3 recoins de 5),
 * identifiants, seuils d'ouverture, et contrôles physiques (points d'arrivée, secrets touchables).
 * Zone `"draft": true` : avertissements seulement. Zone finale : erreurs, la CI échoue.
 * Lancer seul : npm run check:levels
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkLevels, summarize, type LevelIssue } from '../game/levelCheck';
import { checkZonePhysics } from '../world/levelPhysics';
import { ENDING_AT, ZONES } from '.';

const onGitHub = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GITHUB_ACTIONS === 'true';

/** Affiche les problèmes ; sur GitHub Actions, en annotations sur le fichier de la zone. */
function report(issues: LevelIssue[]): void {
  for (const i of issues) {
    const line = `${i.zone} : ${i.message}`;
    if (onGitHub) console.log(`::${i.severity} file=src/zones/${i.zone}.json,title=Niveaux::${line}`);
    else (i.severity === 'error' ? console.error : console.warn)(`[niveaux] ${i.severity === 'error' ? 'ERREUR' : 'avertissement'} ${line}`);
  }
}

beforeAll(async () => {
  await RAPIER.init();
});

describe('contrôle des niveaux', () => {
  it('bilan des secrets par zone', () => {
    const rows = summarize(ZONES).map((r) => `${r.zone.padEnd(10)} ${String(r.secrets).padStart(2)} / ${r.expected ?? '?'}${r.draft ? '  (provisoire)' : ''}`);
    const total = ZONES.reduce((n, z) => n + z.secrets.length, 0);
    console.log(['[niveaux] secrets par zone', ...rows, `total      ${total} / 66`].join('\n'));
  });

  it('structure validée : comptes, recoins, identifiants, seuils', () => {
    const issues = checkLevels(ZONES, ENDING_AT);
    report(issues);
    expect(issues.filter((i) => i.severity === 'error').map((i) => `${i.zone} : ${i.message}`)).toEqual([]);
  });

  for (const zone of ZONES) {
    it(`physique : ${zone.id}`, () => {
      const issues = checkZonePhysics(zone);
      report(issues);
      expect(issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
    });
  }
});
