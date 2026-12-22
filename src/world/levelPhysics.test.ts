import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseZone } from '../game/zone';
import { checkZonePhysics } from './levelPhysics';

beforeAll(async () => {
  await RAPIER.init();
});

const base = {
  format: 1,
  id: 'essai',
  name: 'essai',
  blocks: [
    { shape: 'flat', x: [-5, 5], z: [-5, 5], top: 0 },
    { shape: 'box', center: [3, 1, 0], size: [2, 2, 2] },
  ],
  decors: [],
  props: [],
  portals: [{ to: 'ailleurs', center: [-4, 1, 0], size: [1, 2, 1] }],
  switches: [],
};

const messages = (raw: object): string[] => checkZonePhysics(parseZone({ ...base, ...raw })).map((i) => i.message);

describe('checkZonePhysics', () => {
  it('une zone correcte ne donne rien', () => {
    expect(messages({ spawns: { default: [0, 0.5, 0] }, secrets: [{ id: 'essai-01', type: 'hidden', position: [1, 0.6, 1] }] })).toEqual([]);
  });

  it('point d’arrivée dans le vide ou dans un portail', () => {
    const m = messages({ spawns: { default: [0, 0.5, 0], vide: [20, 0.5, 0], portail: [-4, 0.5, 0] }, secrets: [] });
    expect(m).toContain("point d'arrivée « vide » : Bouli tombe dans le vide");
    expect(m).toContain("point d'arrivée « portail » dans une boîte de portail");
  });

  it('secret enfoui dans un bloc', () => {
    const m = messages({ spawns: { default: [0, 0.5, 0] }, secrets: [{ id: 'essai-01', type: 'hidden', position: [3, 1, 0] }] });
    expect(m).toEqual(['secret « essai-01 » enfoui dans un bloc']);
  });

  it('secret au-dessus du vide : avertissement seulement', () => {
    const issues = checkZonePhysics(parseZone({ ...base, spawns: { default: [0, 0.5, 0] }, secrets: [{ id: 'essai-01', type: 'bounce', position: [20, 3, 0] }] }));
    expect(issues.map((i) => i.severity)).toEqual(['warning']);
  });

  it('zone provisoire : avertissements au lieu d’erreurs', () => {
    const issues = checkZonePhysics(parseZone({ ...base, draft: true, spawns: { default: [20, 0.5, 0] }, secrets: [] }));
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.severity === 'warning')).toBe(true);
  });
});
