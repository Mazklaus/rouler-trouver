import { describe, expect, it } from 'vitest';
import { applyLook, DEFAULT_SETTINGS, panWeight, loadSettings, ORBIT_LIMITS, saveSettings, sensitivityFactor, type KeyValueStore } from './cameraSettings';

const orbit = { yaw: 0, pitch: 0.8, distance: 16 };

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('applyLook', () => {
  it('tourne selon la sensibilité', () => {
    const slow = applyLook(orbit, { x: 0.1, y: 0 }, 0, { ...DEFAULT_SETTINGS, sensitivity: 1 });
    const fast = applyLook(orbit, { x: 0.1, y: 0 }, 0, { ...DEFAULT_SETTINGS, sensitivity: 5 });
    expect(Math.abs(fast.yaw)).toBeGreaterThan(Math.abs(slow.yaw));
  });
  it('inverse les axes à la demande', () => {
    const normal = applyLook(orbit, { x: 0.1, y: 0.1 }, 0, DEFAULT_SETTINGS);
    const inv = applyLook(orbit, { x: 0.1, y: 0.1 }, 0, { ...DEFAULT_SETTINGS, invertX: true, invertY: true });
    expect(Math.sign(inv.yaw)).toBe(-Math.sign(normal.yaw));
    expect(Math.sign(inv.pitch - orbit.pitch)).toBe(-Math.sign(normal.pitch - orbit.pitch));
  });
  it('borne le tangage et le zoom', () => {
    const o = applyLook(orbit, { x: 0, y: 99 }, 99, DEFAULT_SETTINGS);
    expect(o.pitch).toBe(ORBIT_LIMITS.maxPitch);
    expect(o.distance).toBe(ORBIT_LIMITS.maxDistance);
  });
  it('cran 3 = sensibilité neutre', () => {
    expect(sensitivityFactor(3)).toBe(1);
  });
});

describe('réglages enregistrés', () => {
  it('survivent à un rechargement', () => {
    const store = memoryStore();
    saveSettings(store, { invertX: true, invertY: false, sensitivity: 5 });
    expect(loadSettings(store)).toEqual({ invertX: true, invertY: false, sensitivity: 5 });
  });
  it('retombent sur les valeurs par défaut si le stockage est vide, illisible ou bloqué', () => {
    expect(loadSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    const bad = memoryStore();
    bad.data.set('rouler-trouver.camera', '{oups');
    expect(loadSettings(bad)).toEqual(DEFAULT_SETTINGS);
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('bloqué');
      },
      setItem: () => {
        throw new Error('bloqué');
      },
    };
    expect(loadSettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(blocked, DEFAULT_SETTINGS)).not.toThrow();
  });
});

describe('panWeight', () => {
  it('va vers l’effet, le montre, puis revient', () => {
    expect(panWeight(0, 1.5)).toBe(0);
    expect(panWeight(0.25, 1.5)).toBeGreaterThan(0);
    expect(panWeight(0.75, 1.5)).toBe(1);
    expect(panWeight(1.4, 1.5)).toBeLessThan(0.5);
    expect(panWeight(1.5, 1.5)).toBe(0);
  });
});
