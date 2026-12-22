import { describe, expect, it } from 'vitest';
import { clampUnit, deadzone, Edges, keyboardFrame, mergeFrames, PAD, padButtonsDown, padFrame, PAD_TUNING, type PadState } from './input';

const set = (...k: string[]): Set<string> => new Set(k);

function pad(axes: number[] = [0, 0, 0, 0], pressedIdx: number[] = []): PadState {
  const buttons = Array.from({ length: 17 }, (_, i) => pressedIdx.includes(i));
  return { axes, buttons };
}

describe('deadzone', () => {
  it('ignore les petits mouvements du stick', () => {
    expect(deadzone({ x: 0.1, y: 0.1 }, 0.18)).toEqual({ x: 0, y: 0 });
  });
  it('reste progressive et atteint 1 à fond', () => {
    const mid = deadzone({ x: 0.5, y: 0 }, 0.2);
    expect(mid.x).toBeGreaterThan(0.3);
    expect(mid.x).toBeLessThan(0.5);
    expect(deadzone({ x: 1, y: 0 }, 0.2).x).toBeCloseTo(1);
  });
});

describe('clavier', () => {
  it('lit les positions physiques (ZQSD en AZERTY = WASD) et les flèches', () => {
    expect(keyboardFrame(set('KeyW'), set()).move).toEqual({ x: 0, y: 1 });
    expect(keyboardFrame(set('KeyA'), set()).move).toEqual({ x: -1, y: 0 });
    expect(keyboardFrame(set('ArrowRight'), set()).move).toEqual({ x: 1, y: 0 });
  });
  it('normalise les diagonales', () => {
    const m = keyboardFrame(set('KeyW', 'KeyD'), set()).move;
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(1);
  });
  it('ouvre le carnet avec Tab ou Échap, saute avec Espace', () => {
    expect(keyboardFrame(set(), set('Tab')).notebook).toBe(true);
    expect(keyboardFrame(set(), set('Escape')).notebook).toBe(true);
    expect(keyboardFrame(set(), set('Space')).jump).toBe(true);
  });
});

describe('manette', () => {
  const dt = 1 / 60;
  it('stick gauche : avant = haut du stick', () => {
    const f = padFrame(pad([0, -1, 0, 0]), new Set(), dt);
    expect(f.move.y).toBeCloseTo(1);
    expect(f.move.x).toBeCloseTo(0);
  });
  it('la croix déplace aussi', () => {
    expect(padFrame(pad(undefined, [PAD.left]), new Set(), dt).move).toEqual({ x: -1, y: 0 });
  });
  it('stick droit : rotation proportionnelle au temps', () => {
    const f = padFrame(pad([0, 0, 1, 0]), new Set(), 0.5);
    expect(f.look.x).toBeCloseTo(PAD_TUNING.lookSpeed * 0.5);
  });
  it('A saute, Menu ou B ouvre/ferme le carnet', () => {
    expect(padFrame(pad(), new Set(['a']), dt).jump).toBe(true);
    expect(padFrame(pad(), new Set(['start']), dt).notebook).toBe(true);
    expect(padFrame(pad(), new Set(['b']), dt).notebook).toBe(true);
  });
  it('gâchettes hautes : zoom', () => {
    expect(padFrame(pad(undefined, [PAD.rb]), new Set(), 1).zoom).toBeLessThan(0);
    expect(padFrame(pad(undefined, [PAD.lb]), new Set(), 1).zoom).toBeGreaterThan(0);
  });
  it('le stick gauche sert de flèches dans le carnet', () => {
    expect(padButtonsDown(pad([0, 0.9, 0, 0]))).toContain('stickDown');
    expect(padButtonsDown(pad([0, 0.3, 0, 0]))).not.toContain('stickDown');
  });
});

describe('Edges', () => {
  it('ne signale un bouton qu’au moment où il est enfoncé', () => {
    const e = new Edges<string>();
    expect([...e.update(['a'])]).toEqual(['a']);
    expect([...e.update(['a'])]).toEqual([]);
    expect([...e.update([])]).toEqual([]);
    expect([...e.update(['a'])]).toEqual(['a']);
  });
});

describe('mergeFrames', () => {
  it('additionne clavier et manette sans dépasser 1', () => {
    const k = keyboardFrame(set('KeyD'), set());
    const p = padFrame(pad([1, 0, 0, 0]), new Set(), 1 / 60);
    expect(mergeFrames([k, p]).move.x).toBeCloseTo(1);
    expect(clampUnit({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
  });
});
