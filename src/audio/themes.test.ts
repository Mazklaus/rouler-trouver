import { describe, expect, it } from 'vitest';
import { ZONES } from '../zones';
import { AMBIENCES, ambienceFor, THEMES, themeFor, type MusicTheme } from './themes';

describe('thèmes musicaux', () => {
  it('chaque zone du jeu a son thème et son ambiance', () => {
    for (const z of ZONES) {
      if (z.id !== 'plancher') expect(themeFor(z.music), z.id).not.toBe(THEMES.plancher);
      expect(AMBIENCES[z.id], z.id).toBeDefined();
    }
  });

  it('retombe sur le Plancher pour une clé inconnue', () => {
    expect(themeFor('inconnue')).toBe(THEMES.plancher);
    expect(ambienceFor('inconnue')).toBe(AMBIENCES.plancher);
  });

  it('a des données cohérentes', () => {
    for (const [key, th] of Object.entries(THEMES) as [string, MusicTheme][]) {
      expect(th.chords.length, key).toBeGreaterThan(0);
      expect([6, 8], key).toContain(th.stepsPerBar);
      for (const s of [...th.arpSteps, ...th.bassSteps]) expect(s, key).toBeLessThan(th.stepsPerBar);
      expect(th.swing, key).toBeLessThan(0.5);
      if (th.melody) expect(th.melody.length % th.stepsPerBar, key).toBe(0);
    }
  });

  it('reste calme : tempo lent à modéré', () => {
    for (const th of Object.values(THEMES)) expect(th.bpm).toBeLessThanOrEqual(96);
  });

  it('la berceuse de la fin commence par la signature fa-la-do-fa', () => {
    expect(THEMES.fin.melody!.slice(0, 4)).toEqual([0, 4, 7, 12]);
  });
});
