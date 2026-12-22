import { describe, expect, it } from 'vitest';
import { wakeLine } from './texts';

const zones = [
  { id: 'plancher', unlockAt: 0, trapdoor: {} },
  { id: 'malle', unlockAt: 3 },
  { id: 'jouets', unlockAt: 12 },
  { id: 'bureau', unlockAt: 22 },
  { id: 'etabli', unlockAt: 32 },
];

describe('ligne « Encore N secrets » du carnet', () => {
  it('seulement sur la page de la prochaine région endormie', () => {
    expect(wakeLine(zones, 'malle', 1, 45)).toBe('Encore 2 secrets, et elle se réveille.');
    expect(wakeLine(zones, 'jouets', 1, 45)).toBeNull();
    expect(wakeLine(zones, 'plancher', 1, 45)).toBeNull();
  });

  it('singulier et pronom de la région', () => {
    expect(wakeLine(zones, 'bureau', 21, 45)).toBe("Plus qu'un secret, et il se réveille !");
  });

  it('toutes les régions éveillées : la trappe, sur la page du Plancher', () => {
    expect(wakeLine(zones, 'plancher', 40, 45)).toBe("Encore 5 secrets, et la trappe s'entrouvre.");
    expect(wakeLine(zones, 'plancher', 44, 45)).toBe("Plus qu'un secret, et la trappe s'entrouvre !");
    expect(wakeLine(zones, 'etabli', 40, 45)).toBeNull();
    expect(wakeLine(zones, 'plancher', 45, 45)).toBeNull();
  });
});
