import { describe, expect, it } from 'vitest';
import { memoryStorage, Progress, SAVE_KEY } from './progress';
import { parseZone, type Zone } from './zone';

const zone = (id: string, unlockAt: number, secrets: number): Zone =>
  parseZone({
    format: 1,
    id,
    name: id,
    unlockAt,
    spawns: { default: [0, 0, 0], porte: [1, 0, 0] },
    secrets: Array.from({ length: secrets }, (_, i) => ({ id: `${id}-${i + 1}`, type: 'hidden', position: [i, 0, 0] })),
  });

const ZONES = [zone('hub', 0, 3), zone('a', 2, 2), zone('b', 4, 0)];

describe('Progress', () => {
  it('réveille les zones aux seuils et renvoie celles qui viennent de s’ouvrir', () => {
    const p = new Progress(ZONES);
    expect(p.zone).toBe('hub');
    expect(p.isUnlocked('a')).toBe(false);
    expect(p.markFound('hub-1')).toEqual([]);
    expect(p.markFound('hub-2').map((z) => z.id)).toEqual(['a']);
    expect(p.markFound('hub-2')).toEqual([]); // déjà trouvé
    expect(p.markFound('inconnu')).toEqual([]);
    p.markFound('a-1');
    expect(p.markFound('a-2').map((z) => z.id)).toEqual(['b']);
    expect(p.totalFound).toBe(4);
    expect(p.totalSecrets).toBe(5);
  });

  it('calcule le réveil par zone', () => {
    const p = new Progress(ZONES);
    expect(p.wake('hub')).toBe(0);
    p.markFound('hub-1');
    expect(p.wake('hub')).toBeCloseTo(1 / 3);
    expect(p.foundIn('hub')).toBe(1);
    expect(p.wake('b')).toBe(1); // zone sans secret
  });

  it('sauvegarde et recharge secrets, interrupteurs et zone', () => {
    const storage = memoryStorage();
    const p = new Progress(ZONES, storage);
    p.markFound('hub-1');
    p.markFound('hub-2');
    p.pressSwitch('plaque');
    p.enter('a', 'porte');
    const q = Progress.load(ZONES, storage);
    expect(q.totalFound).toBe(2);
    expect(q.isSwitchOn('plaque')).toBe(true);
    expect(q.zone).toBe('a');
    expect(q.spawn).toBe('porte');
  });

  it('ignore une sauvegarde corrompue, d’une autre version ou pointant vers une zone endormie', () => {
    const storage = memoryStorage();
    storage.set(SAVE_KEY, '{pas du json');
    expect(Progress.load(ZONES, storage).totalFound).toBe(0);
    storage.set(SAVE_KEY, JSON.stringify({ version: 99, found: ['hub-1'] }));
    expect(Progress.load(ZONES, storage).totalFound).toBe(0);
    storage.set(SAVE_KEY, JSON.stringify({ version: 1, found: ['hub-1', 'disparu'], switches: [], zone: 'b', spawn: 'x' }));
    const p = Progress.load(ZONES, storage);
    expect(p.totalFound).toBe(1);
    expect(p.zone).toBe('hub');
  });

  it('reset efface tout', () => {
    const storage = memoryStorage();
    const p = new Progress(ZONES, storage);
    p.markFound('hub-1');
    p.reset();
    expect(p.totalFound).toBe(0);
    expect(storage.get(SAVE_KEY)).toBeNull();
  });
});

describe('Progress.restored (bouton « Continuer » de l’écran titre)', () => {
  it('vrai seulement quand une partie a vraiment été relue', () => {
    const s = memoryStorage();
    expect(Progress.load(ZONES, s).restored).toBe(false); // pas de sauvegarde
    const p = new Progress(ZONES, s);
    p.markFound('hub-1');
    const loaded = Progress.load(ZONES, s);
    expect(loaded.restored).toBe(true);
    loaded.reset();
    expect(loaded.restored).toBe(false);
  });
  it('faux pour une sauvegarde corrompue ou d’une autre version', () => {
    const s = memoryStorage();
    for (const raw of ['{oups', 'null', '42', JSON.stringify({ version: 999, found: ['hub-1'] })]) {
      s.set(SAVE_KEY, raw);
      expect(Progress.load(ZONES, s).restored, raw).toBe(false);
    }
  });
});
