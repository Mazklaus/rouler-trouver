import { describe, expect, it } from 'vitest';
import { parseZone, type Zone } from '../game/zone';
import { nextWake } from './nextWake';

const zone = (id: string, unlockAt: number, secrets: number): Zone =>
  parseZone({
    format: 1,
    id,
    name: id,
    unlockAt,
    spawns: { default: [0, 0, 0] },
    secrets: Array.from({ length: secrets }, (_, i) => ({ id: `${id}-${i + 1}`, type: 'hidden', position: [i, 0, 0] })),
  });
const ZONES = [zone('hub', 0, 6), zone('a', 3, 5), zone('b', 8, 5), zone('trappe', 0, 0)];
const at = (found: number) => ({ totalFound: found, isUnlocked: (id: string) => found >= ZONES.find((z) => z.id === id)!.unlockAt });

describe('nextWake', () => {
  it('donne la première région endormie et les secrets qui manquent', () => {
    expect(nextWake(ZONES, at(0), 12)).toEqual({ zoneId: 'a', missing: 3 });
    expect(nextWake(ZONES, at(2), 12)).toEqual({ zoneId: 'a', missing: 1 });
    expect(nextWake(ZONES, at(3), 12)).toEqual({ zoneId: 'b', missing: 5 });
  });
  it('puis la trappe, et plus rien après la fin douce', () => {
    expect(nextWake(ZONES, at(8), 12)).toEqual({ zoneId: 'trappe', missing: 4 });
    expect(nextWake(ZONES, at(12), 12)).toBeNull();
  });
});
