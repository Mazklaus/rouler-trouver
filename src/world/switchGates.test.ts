/** requires / hiddenWhen sur les blocs : la collision suit l'interrupteur. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseZone } from '../game/zone';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

beforeAll(async () => {
  await RAPIER.init();
});

// Un sol bas à y = 0, et une dalle à y = 2 qui n'existe que selon l'interrupteur.
const zone = (gate: Record<string, string>) =>
  parseZone({
    format: 1,
    id: 'test',
    name: 'Test',
    unlockAt: 0,
    spawns: { default: [0, 3, 0] },
    switches: [{ id: 'levier', kind: 'lever', position: [9, 0, 9], pushDir: { x: 1, z: 0 } }],
    blocks: [
      { shape: 'flat', x: [-5, 5], z: [-5, 5], top: 0 },
      { shape: 'flat', x: [-2, 2], z: [-2, 2], top: 2, ...gate },
    ],
  });

/** Hauteur de la boule après 2 s de chute depuis y = 3. */
function restY(world: ZoneWorld): number {
  for (let t = 0; t < 2; t += FIXED_DT) world.step({ move: { x: 0, y: 0 }, jump: false, cameraYaw: 0 });
  return world.position.y;
}

describe('blocs liés à un interrupteur', () => {
  it('hiddenWhen : la dalle porte Bouli tant que le levier est au repos', () => {
    expect(restY(new ZoneWorld(zone({ hiddenWhen: 'levier' }), { x: 0, y: 3, z: 0 }))).toBeGreaterThan(2);
  });

  it('hiddenWhen : la dalle disparaît une fois le levier activé (en jeu ou au chargement)', () => {
    const w = new ZoneWorld(zone({ hiddenWhen: 'levier' }), { x: 0, y: 3, z: 0 });
    w.enableSwitch('levier');
    expect(restY(w)).toBeLessThan(1);
    const loaded = new ZoneWorld(zone({ hiddenWhen: 'levier' }), { x: 0, y: 3, z: 0 }, () => true);
    expect(restY(loaded)).toBeLessThan(1);
  });

  it('requires : la dalle apparaît une fois le levier activé', () => {
    const w = new ZoneWorld(zone({ requires: 'levier' }), { x: 0, y: 3, z: 0 });
    expect(restY(new ZoneWorld(zone({ requires: 'levier' }), { x: 0, y: 3, z: 0 }))).toBeLessThan(1);
    w.enableSwitch('levier');
    expect(restY(w)).toBeGreaterThan(2);
  });
});
