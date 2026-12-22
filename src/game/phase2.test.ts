import { describe, expect, it } from 'vitest';
import { mixColor, NookAwakening, regionWake } from './awakening';
import { beamAngle, blinkClick, blinkLit, MECHE, mecheMood } from './meche';
import { activates, SwitchBoard, type SwitchDef } from './switches';

describe('Monsieur Mèche', () => {
  it('dort loin de Bouli, clignote près de lui tant qu’il reste un secret, est content ensuite', () => {
    expect(mecheMood(6, 2)).toBe('asleep');
    expect(mecheMood(3, 2)).toBe('blinking');
    expect(mecheMood(3, 0)).toBe('content');
    expect(mecheMood(10, 0)).toBe('content');
  });
  it('clignote deux fois par cycle de 8 s', () => {
    let flashes = 0;
    let prev = false;
    for (let t = 0; t < MECHE.blinkPeriod; t += 0.01) {
      const lit = blinkLit(t);
      if (lit && !prev) flashes++;
      prev = lit;
    }
    expect(flashes).toBe(2);
  });
  it('fait un seul déclic par cycle', () => {
    let clicks = 0;
    for (let t = 0; t < MECHE.blinkPeriod * 3; t += 0.05) if (blinkClick(t, t + 0.05)) clicks++;
    expect(clicks).toBe(3);
  });
  it('balaie sans s’arrêter : un tour complet en 8 s', () => {
    expect(beamAngle(0, 1)).toBeCloseTo(0);
    expect(beamAngle(2, 1)).toBeCloseTo(1);
    expect(beamAngle(8, 1)).toBeCloseTo(0);
  });
});

describe('Réveil des couleurs', () => {
  it('chaque secret ajoute un cran, qui part du secret et couvre le recoin en 2 s', () => {
    const a = new NookAwakening(5, 6);
    a.secretFound({ x: 0, z: 0 }, 0);
    expect(a.target).toBeCloseTo(0.2);
    expect(a.levelAt({ x: 0, z: 0 }, 0.3)).toBeCloseTo(0.2);
    expect(a.levelAt({ x: 6, z: 0 }, 0.3)).toBeCloseTo(0);
    expect(a.levelAt({ x: 6, z: 0 }, 2.5)).toBeCloseTo(0.2);
  });
  it('un recoin du Plancher (3 secrets) est pleinement réveillé au 3e', () => {
    const a = new NookAwakening(3, 6);
    a.setFound(3);
    expect(a.levelAt({ x: 1, z: 1 }, 0)).toBe(1);
  });
  it('réveil général de la région en 3 s', () => {
    expect(regionWake(0)).toBe(0);
    expect(regionWake(1.5)).toBeCloseTo(0.5);
    expect(regionWake(3)).toBe(1);
  });
  it('mélange la palette endormie vers la chaude', () => {
    expect(mixColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(mixColor(0xa7ae98, 0x8fbf6a, 1)).toBe(0x8fbf6a);
  });
});

describe('Déclencheurs', () => {
  const defs: SwitchDef[] = [
    { id: 'plaque', kind: 'plate', position: { x: 0, y: 0, z: 0 } },
    { id: 'bouton', kind: 'button', position: { x: 0, y: 0, z: 0 } },
    { id: 'levier', kind: 'lever', position: { x: 0, y: 0, z: 0 }, pushDir: { x: 1, z: 0 } },
  ];
  const still = { x: 0, y: 0, z: 0 };

  it('plaque : rouler dessus ; bouton : le toucher, même à l’arrêt', () => {
    expect(activates(defs[0]!, { onTop: true, touching: true, velocity: still })).toBe(true);
    expect(activates(defs[0]!, { onTop: false, touching: true, velocity: still })).toBe(false);
    expect(activates(defs[1]!, { onTop: false, touching: true, velocity: still })).toBe(true);
  });
  it('levier : il faut le pousser dans le bon sens à 2 m/s au moins', () => {
    const lever = defs[2]!;
    expect(activates(lever, { onTop: false, touching: true, velocity: { x: 1.5, y: 0, z: 0 } })).toBe(false);
    expect(activates(lever, { onTop: false, touching: true, velocity: { x: -3, y: 0, z: 0 } })).toBe(false);
    expect(activates(lever, { onTop: false, touching: true, velocity: { x: 2.5, y: 0, z: 0 } })).toBe(true);
  });
  it('effet permanent ; deux déclencheurs dans n’importe quel ordre', () => {
    const b = new SwitchBoard(defs);
    expect(b.contact('bouton', { onTop: false, touching: true, velocity: still })).toBe(true);
    expect(b.contact('bouton', { onTop: false, touching: true, velocity: still })).toBe(false);
    expect(b.allOn(['bouton', 'plaque'])).toBe(false);
    b.contact('plaque', { onTop: true, touching: true, velocity: still });
    expect(b.allOn(['plaque', 'bouton'])).toBe(true);
    const saved = new SwitchBoard(defs);
    saved.restore(b.activeIds);
    expect(saved.isOn('plaque')).toBe(true);
  });
});
