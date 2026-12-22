/**
 * Contrôle des niveaux dans la CI : structure validée (6/15/15/15/15/0 secrets, 3 recoins de 5),
 * identifiants, seuils d'ouverture, et contrôles physiques (points d'arrivée, secrets touchables).
 * Zone `"draft": true` : avertissements seulement. Zone finale : erreurs, la CI échoue.
 * Lancer seul : npm run check:levels
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkLevels, summarize } from '../game/levelCheck';
import { checkZonePhysics } from '../world/levelPhysics';
import { ENDING_AT, ZONES } from '.';
import { report } from './report';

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

  it('chaque zone a sa mesure du hasard (src/zones/hasard/<zone>.test.ts ou <zone>-1…N.test.ts)', () => {
    const files = Object.keys(import.meta.glob('./hasard/*.test.ts'));
    const missing = ZONES.filter((z) => !files.some((f) => new RegExp(`^\\./hasard/${z.id}(-\\d+)?\\.test\\.ts$`).test(f))).map((z) => z.id);
    expect(missing).toEqual([]);
  });

  for (const zone of ZONES) {
    it(`physique : ${zone.id}`, () => {
      const issues = checkZonePhysics(zone);
      report(issues);
      expect(issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
    });
  }
});
