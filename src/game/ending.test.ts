import { describe, expect, it } from 'vitest';
import { ENDING, ENDING_TOTAL, endingFrame, steerToward } from './ending';

describe('séquence de fin', () => {
  it('enchaîne lumière, ouverture, roulé, tour sur soi, puis rend la main', () => {
    const phases = [0, 1, 3, 6, ENDING_TOTAL + 0.01].map((t) => endingFrame(t).phase);
    expect(phases).toEqual(['light', 'open', 'roll', 'spin', 'done']);
  });

  it('la trappe reste fermée pendant la lumière, puis s’ouvre sans revenir en arrière', () => {
    expect(endingFrame(ENDING.light / 2).open).toBe(0);
    let last = 0;
    for (let t = 0; t < ENDING_TOTAL + 1; t += 0.05) {
      const k = endingFrame(t).open;
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
    expect(endingFrame(ENDING.light + ENDING.open).open).toBe(1);
  });

  it('dure quelques secondes', () => {
    expect(ENDING_TOTAL).toBeGreaterThan(4);
    expect(ENDING_TOTAL).toBeLessThan(10);
  });

  it('guide Bouli vers le bord et s’arrête dessus', () => {
    const m = steerToward({ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: -4 });
    expect(m.x).toBeGreaterThan(0);
    expect(m.y).toBeGreaterThan(0); // -Z = vers l'avant
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(ENDING.push);
    expect(steerToward({ x: 3, y: 0, z: -3.9 }, { x: 3, y: 0, z: -4 })).toEqual({ x: 0, y: 0 });
  });
});
