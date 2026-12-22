import { describe, expect, it } from 'vitest';
import { EventBus } from './events';
import { Progress } from './progress';
import { nearestSecret, touchedSecrets } from './secrets';
import { parseZone } from './zone';

const zone = parseZone({
  format: 1,
  id: 'z',
  name: 'Z',
  spawns: { default: [0, 0, 0] },
  switches: [{ id: 'plaque', position: [10, 0, 0] }],
  secrets: [
    { id: 'a', type: 'hidden', position: [1, 0, 0] },
    { id: 'b', type: 'trigger', position: [0, 0, 1], requires: 'plaque' },
  ],
});

describe('secrets', () => {
  it('détecte le contact en 3D', () => {
    const p = new Progress([zone]);
    expect(touchedSecrets(zone, p, { x: 0, y: 0, z: -2 }, 0.5)).toEqual([]);
    expect(touchedSecrets(zone, p, { x: 0.3, y: 0, z: 0.2 }, 0.5).map((s) => s.id)).toEqual(['a']);
    p.markFound('a');
    expect(touchedSecrets(zone, p, { x: 0.3, y: 0, z: 0.2 }, 0.5)).toEqual([]);
  });

  it('un secret « déclencheur » n’existe qu’après son interrupteur', () => {
    const p = new Progress([zone]);
    p.markFound('a');
    expect(touchedSecrets(zone, p, { x: 0, y: 0, z: 1 }, 0.5)).toEqual([]);
    expect(nearestSecret(zone, p, { x: 0, y: 0, z: 0 }).secret).toBeNull();
    p.pressSwitch('plaque');
    expect(touchedSecrets(zone, p, { x: 0, y: 0, z: 1 }, 0.5).map((s) => s.id)).toEqual(['b']);
    expect(nearestSecret(zone, p, { x: 0, y: 0, z: 0 })).toMatchObject({ secret: { id: 'b' }, distance: 1 });
  });
});

describe('EventBus', () => {
  it('diffuse, se désabonne et isole un écouteur qui plante', () => {
    const bus = new EventBus<{ ping: number }>();
    const got: number[] = [];
    bus.on('ping', () => {
      throw new Error('écouteur fautif');
    });
    const off = bus.on('ping', (n) => got.push(n));
    const err = console.error;
    console.error = () => {};
    bus.emit('ping', 1);
    off();
    bus.emit('ping', 2);
    console.error = err;
    expect(got).toEqual([1]);
  });
});
