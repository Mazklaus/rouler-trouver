import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOULI_RADIUS, updateMeche } from './characters';
import { BALL } from '../game/control';
import { applyWake, decor } from './materials';
import { MODELS } from './models';
import { hintScaleForDistance } from './hint';
import { setSwitchOn } from './switches';
import { ASLEEP, AWAKE, HERO, HINT, RESERVED, wakeColor } from './palette';

/** Couleurs de toutes les matières d'un objet. */
function colorsOf(root: THREE.Object3D): number[] {
  const out: number[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if ('color' in m && m.color instanceof THREE.Color) out.push(m.color.getHex());
  });
  return out;
}

describe('registre des modèles', () => {
  for (const [key, make] of Object.entries(MODELS)) {
    it(`${key} se construit sans géométrie invalide`, () => {
      const obj = make();
      const box = new THREE.Box3().setFromObject(obj);
      expect(box.isEmpty()).toBe(false);
      for (const v of [box.min, box.max]) expect(Number.isFinite(v.x + v.y + v.z)).toBe(true);
    });
  }

  it('les couleurs réservées restent réservées', () => {
    for (const [key, make] of Object.entries(MODELS)) {
      const colors = colorsOf(make());
      if (key !== 'bouli') expect(colors.filter((c) => c === HERO)).toEqual([]);
      if (key !== 'indice' && key !== 'meche') expect(colors).not.toContain(HINT);
      if (key !== 'bouli' && key !== 'indice' && key !== 'meche') {
        for (const c of RESERVED) expect(colors).not.toContain(c);
      }
    }
  });

  it('Bouli a le rayon physique de la boule', () => {
    expect(BOULI_RADIUS).toBe(BALL.radius);
    expect(colorsOf(MODELS.bouli())).toContain(HERO);
  });

  it('Monsieur Mèche est miel au repos et turquoise quand il clignote près d’un secret', () => {
    const m = MODELS.meche();
    updateMeche(m, 0, false);
    expect((m.userData.lens as THREE.MeshBasicMaterial).color.getHex()).toBe(AWAKE.honey);
    updateMeche(m, Math.PI / 18, true); // sin(9t) = 1 : allumé
    expect((m.userData.lens as THREE.MeshBasicMaterial).color.getHex()).toBe(HINT);
  });
});

describe('réveil de la palette', () => {
  it('passe de la couleur endormie à la couleur éveillée', () => {
    expect(wakeColor('moss', 0).getHex()).toBe(ASLEEP.moss);
    expect(wakeColor('moss', 1).getHex()).toBe(AWAKE.moss);
    const m = decor('lake');
    applyWake(1);
    expect(m.color.getHex()).toBe(AWAKE.lake);
    applyWake(0);
    expect(m.color.getHex()).toBe(ASLEEP.lake);
  });
});

describe('indice', () => {
  it('grossit jusqu’à 1,5 fois quand la caméra est loin', () => {
    expect(hintScaleForDistance(5)).toBe(1);
    expect(hintScaleForDistance(40)).toBeCloseTo(1.5);
    expect(hintScaleForDistance(17)).toBeGreaterThan(1);
  });
});

describe('interrupteurs', () => {
  it('chaque interrupteur montre son état activé par un mouvement', () => {
    for (const key of ['plate', 'button', 'lever']) {
      const o = MODELS[key]();
      const before = new THREE.Box3().setFromObject(o);
      expect(setSwitchOn(o, true)).toBe(true);
      o.updateMatrixWorld(true);
      const after = new THREE.Box3().setFromObject(o);
      expect(after.equals(before)).toBe(false);
    }
  });
});

describe('construction propre', () => {
  it('aucun modèle ne provoque d’erreur console de Three.js', () => {
    const errors: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => errors.push(a);
    try {
      for (const make of Object.values(MODELS)) make();
    } finally {
      console.error = orig;
    }
    expect(errors).toEqual([]);
  });

  it('trappe-fin : setOpen soulève le battant et allume la lumière, sans turquoise', () => {
    const o = MODELS['trappe-fin']();
    const box0 = new THREE.Box3().setFromObject(o);
    (o.userData.setOpen as (k: number) => void)(1);
    o.updateMatrixWorld(true);
    const lid = o.children.find((c) => c instanceof THREE.Group) as THREE.Group;
    expect(lid.rotation.x).toBeLessThan(0);
    const light = o.children.find((c) => c instanceof THREE.PointLight) as THREE.PointLight;
    expect(light.intensity).toBeGreaterThan(0);
    expect(Number.isFinite(box0.max.y)).toBe(true);
    const strong = light.intensity;
    (o.userData.setGlow as (g: number) => void)(0);
    expect(light.intensity).toBeGreaterThan(0);
    expect(light.intensity).toBeLessThan(strong);
  });
});
