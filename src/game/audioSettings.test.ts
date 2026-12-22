import { describe, expect, it } from 'vitest';
import { channelGain, DEFAULT_AUDIO, loadAudioSettings, saveAudioSettings, stepGain } from './audioSettings';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('audioSettings', () => {
  it('cran 0 = muet, cran max = plein volume, bornés', () => {
    expect(stepGain(0)).toBe(0);
    expect(stepGain(10)).toBe(1);
    expect(stepGain(42)).toBe(1);
    expect(stepGain(-3)).toBe(0);
  });
  it('le volume général multiplie chaque catégorie', () => {
    expect(channelGain({ master: 0, music: 10, effects: 10 }, 'music')).toBe(0);
    expect(channelGain({ master: 10, music: 5, effects: 10 }, 'music')).toBeCloseTo(0.5);
  });
  it('sauvegarde, relit, et ignore les valeurs invalides', () => {
    const s = store();
    saveAudioSettings(s, { master: 3, music: 0, effects: 10 });
    expect(loadAudioSettings(s)).toEqual({ master: 3, music: 0, effects: 10 });
    s.setItem('rouler-trouver.audio', '{"master":99,"music":"x"}');
    expect(loadAudioSettings(s)).toEqual(DEFAULT_AUDIO);
    s.setItem('rouler-trouver.audio', 'pas du json');
    expect(loadAudioSettings(s)).toEqual(DEFAULT_AUDIO);
    expect(loadAudioSettings(undefined)).toEqual(DEFAULT_AUDIO);
  });
});
