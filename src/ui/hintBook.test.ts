import { describe, expect, it } from 'vitest';
import { HintBook } from './hintBook';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const H = ['vague', 'moins vague', 'précis'];

describe('HintBook', () => {
  it('dévoile les indices un par un, jusqu’à 3', () => {
    const b = new HintBook();
    expect(b.visible('a', H)).toEqual([]);
    b.reveal('a', H);
    expect(b.visible('a', H)).toEqual(['vague']);
    b.reveal('a', H);
    b.reveal('a', H);
    expect(b.canReveal('a', H)).toBe(false);
    expect(b.reveal('a', H)).toBe(3);
    expect(b.visible('a', H)).toEqual(H);
  });
  it('ne dépasse pas les indices écrits', () => {
    const b = new HintBook();
    expect(b.canReveal('a', [])).toBe(false);
    b.reveal('a', ['seul']);
    expect(b.canReveal('a', ['seul'])).toBe(false);
  });
  it('retient le niveau par secret entre deux parties, et l’oublie à la nouvelle partie', () => {
    const s = store();
    new HintBook(s).reveal('a', H);
    const b = new HintBook(s);
    expect(b.level('a')).toBe(1);
    expect(b.level('b')).toBe(0);
    b.reset();
    expect(new HintBook(s).level('a')).toBe(0);
  });
  it('ignore une sauvegarde illisible', () => {
    const s = store();
    s.setItem('rouler-trouver.hints', '{oups');
    expect(new HintBook(s).level('a')).toBe(0);
  });
});
