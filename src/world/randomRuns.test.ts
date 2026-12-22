import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseZone } from '../game/zone';
import { exposureIssues, measureExposure, rng } from './randomRuns';

beforeAll(async () => {
  await RAPIER.init();
});

/** Petit plateau : un secret posé à côté de l'arrivée, un autre hors d'atteinte sur une colonne. */
const zone = (draft: boolean) =>
  parseZone({
    format: 1,
    id: 'essai',
    name: 'essai',
    draft,
    spawns: { default: [0, 0.5, 0] },
    blocks: [
      { shape: 'flat', x: [-4, 4], z: [-4, 4], top: 0 },
      { shape: 'box', center: [3, 3, 3], size: [1, 6, 1] },
    ],
    secrets: [
      { id: 'essai-01', type: 'hidden', position: [0.6, 0.6, 0] },
      { id: 'essai-02', type: 'hidden', position: [3, 6.6, 3] },
    ],
    decors: [],
    props: [],
    portals: [],
    switches: [],
  });

describe('parcours aléatoires', () => {
  it('rng est déterministe', () => {
    const a = rng(7), b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('mesure déterministe ; secret au départ toujours trouvé, secret perché jamais', () => {
    const opts = { runsPerSpawn: 4, seconds: 3, seed: 3 };
    const first = measureExposure(zone(false), opts);
    expect(measureExposure(zone(false), opts)).toEqual(first);
    expect(first.map((e) => [e.id, e.rate])).toEqual([['essai-01', 1], ['essai-02', 0]]);
  });

  it('au-dessus de 15 % : erreur, ou avertissement si la zone est provisoire', () => {
    // essai-01 : 8 % en moyenne mais 40 % depuis une arrivée → bloquant. essai-02 : 12 % au pire → proche du seuil.
    const exp = [
      { id: 'essai-01', rate: 0.08, worstSpawn: 'nord', worstRate: 0.4, bySpawn: { default: 0, nord: 0.4 } },
      { id: 'essai-02', rate: 0.06, worstSpawn: 'default', worstRate: 0.12, bySpawn: { default: 0.12, nord: 0 } },
    ];
    expect(exposureIssues(zone(false), exp).map((i) => i.severity)).toEqual(['error', 'warning']);
    expect(exposureIssues(zone(true), exp).map((i) => i.severity)).toEqual(['warning', 'warning']);
    expect(exposureIssues(zone(false), exp)[1]!.message).toContain('proche du seuil');
  });
});
