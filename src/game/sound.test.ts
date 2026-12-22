import { describe, expect, it } from 'vitest';
import {
  activeLayers,
  discoveryMotif,
  furnitureId,
  hintInterval,
  hintLevel,
  hintTargets,
  lampId,
  landingGain,
  layersFromWake,
  MATERIALS,
  midiToHz,
  musicDuck,
  rollParams,
  ROLL_MAX_SPEED,
  sleepersFor,
  type ProgressView,
} from './sound';
import { parseZone, SURFACES } from './zone';

describe('roulé', () => {
  it('est muet à l’arrêt et en l’air', () => {
    expect(rollParams(0, true, 'wood').gain).toBe(0);
    expect(rollParams(5, false, 'wood').gain).toBe(0);
  });

  it('monte avec la vitesse puis plafonne', () => {
    const slow = rollParams(1, true, 'felt');
    const fast = rollParams(ROLL_MAX_SPEED, true, 'felt');
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(fast.cutoff).toBeGreaterThan(slow.cutoff);
    expect(rollParams(ROLL_MAX_SPEED * 3, true, 'felt').gain).toBeCloseTo(fast.gain);
  });

  it('a une texture différente selon le sol', () => {
    expect(rollParams(4, true, 'paper').cutoff).toBeGreaterThan(rollParams(4, true, 'wool').cutoff);
    expect(rollParams(4, true, 'paper').crackleRate).toBeGreaterThan(0);
    expect(rollParams(4, true, 'wool').crackleRate).toBe(0);
  });

  it('reste doux sur toutes les matières', () => {
    for (const m of Object.values(MATERIALS)) expect(m.gain).toBeLessThanOrEqual(0.6);
  });
});

describe('atterrissage', () => {
  it('ignore les petits contacts', () => expect(landingGain(1)).toBe(0));
  it('sature doucement', () => expect(landingGain(50)).toBeLessThanOrEqual(0.6));
});

describe('indice de secret', () => {
  it('ne s’entend pas de loin et s’intensifie en approchant', () => {
    expect(hintLevel(20)).toBe(0);
    expect(hintLevel(5)).toBeGreaterThan(hintLevel(7));
    expect(hintLevel(0.5)).toBe(1);
  });
  it('tinte plus souvent de près', () => expect(hintInterval(1)).toBeLessThan(hintInterval(0)));
  it('fait baisser la musique près d’un secret', () => {
    expect(musicDuck(0)).toBe(1);
    expect(musicDuck(1)).toBeLessThan(0.5);
  });
});

describe('musique', () => {
  it('la signature de découverte monte, en 4 notes', () => {
    const m = discoveryMotif();
    expect(m).toHaveLength(4);
    for (let i = 1; i < m.length; i++) expect(m[i]!.midi).toBeGreaterThan(m[i - 1]!.midi);
    expect(discoveryMotif(1)).toHaveLength(5);
  });
  it('la4 vaut 440 Hz', () => expect(midiToHz(69)).toBe(440));
  it('ajoute une couche à mesure que la zone se réveille', () => {
    expect(activeLayers(0, 6)).toBe(1);
    expect(activeLayers(2, 6)).toBe(2);
    expect(activeLayers(6, 6)).toBe(4);
    expect(activeLayers(15, 15)).toBe(4);
  });
});

describe('branchement sur les zones', () => {
  const zone = parseZone({
    format: 1,
    id: 'test',
    name: 'Test',
    spawns: { default: [0, 0.5, 0] },
    blocks: [{ shape: 'flat', x: [-5, 5], z: [-5, 5], top: 0 }],
    secrets: [
      { id: 'a', type: 'hidden', position: [1, 0.5, 0], nook: 1 },
      { id: 'b', type: 'trigger', position: [2, 0.5, 0], nook: 1, requires: 'plaque' },
      { id: 'c', type: 'hidden', position: [3, 0.5, 0], nook: 2 },
    ],
    meches: [
      { nook: 1, position: [0, 0, 1] },
      { nook: 2, position: [0, 0, 2] },
    ],
    switches: [{ id: 'plaque', kind: 'plate', position: [-2, 0, 0] }],
    portals: [{ to: 'malle', spawn: 'default', center: [4, 0.5, 0], size: [1, 1, 1] }],
  });
  const progress = (found: string[], switches: string[] = [], unlocked: string[] = []): ProgressView => ({
    totalFound: found.length,
    isFound: (id) => found.includes(id),
    isSwitchOn: (id) => switches.includes(id),
    isUnlocked: (id) => unlocked.includes(id),
  });

  it('ne fait tinter que les secrets apparus et pas encore trouvés', () => {
    expect(hintTargets(zone, progress([])).map((h) => h.id)).toEqual(['a', 'c']);
    expect(hintTargets(zone, progress(['a'], ['plaque'])).map((h) => h.id)).toEqual(['b', 'c']);
  });

  it('fait ronfler les lampes des recoins incomplets et les meubles endormis', () => {
    expect(sleepersFor(zone, progress([])).map((s) => s.id)).toEqual([lampId(1), lampId(2), furnitureId('malle')]);
    expect(sleepersFor(zone, progress(['c'], [], ['malle'])).map((s) => s.id)).toEqual([lampId(1)]);
  });

  it('ajoute une couche à mesure que la zone se réveille', () => {
    expect(layersFromWake(0)).toBe(1);
    expect(layersFromWake(1 / 3)).toBe(2);
    expect(layersFromWake(1)).toBe(4);
  });

  it('a une voix pour chaque matière du jeu', () => {
    for (const s of SURFACES) expect(MATERIALS[s]).toBeDefined();
  });
});
