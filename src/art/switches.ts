/**
 * Interrupteurs (secrets de type « déclencheur ») : plaque, bouton, levier.
 * Origine au centre de la zone de contact, comme `position` dans le niveau.
 * Chaque modèle expose `userData.setOn(on)` : l'état activé est montré par le mouvement
 * (enfoncé, basculé), jamais par la couleur seule. Pas de turquoise : l'indice reste à part.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, toon, withOutline } from './materials';
import { COCOA } from './palette';

export type SetOn = (on: boolean) => void;

function setOnOf(o: THREE.Object3D, fn: SetOn): void {
  o.userData.setOn = fn;
}

/** Plaque à poser : un dé à coudre retourné dans un socle de feutre, 1 × 0,3 × 1. S'enfonce une fois activée. */
export function createPlate(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'plate';
  const rim = withOutline(mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.16, 24), decor('terracotta')), 0.025);
  rim.position.y = -0.07;
  const top = withOutline(mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.16, 24), decor('honey')), 0.02);
  const dots = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.035, 6), toon(COCOA));
    d.rotation.x = -Math.PI / 2;
    d.position.set(Math.cos(a) * 0.26, 0.081, Math.sin(a) * 0.26);
    dots.add(d);
  }
  const press = new THREE.Group();
  press.add(top, dots);
  press.position.y = 0.07;
  g.add(rim, press);
  setOnOf(g, (on) => {
    press.position.y = on ? -0.01 : 0.07;
  });
  return g;
}

/** Bouton à toucher : gros bouton de couture à 4 trous sur un petit pied, Ø 0,8. Rentre dans son pied une fois activé. */
export function createButton(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'button';
  const foot = withOutline(mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.3, 18), decor('fir')), 0.025);
  foot.position.y = -0.25;
  const cap = withOutline(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 24), decor('terracotta')), 0.025);
  const head = new THREE.Group();
  head.add(cap);
  const ring = mesh(new THREE.TorusGeometry(0.31, 0.03, 6, 24), decor('honey'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.07;
  head.add(ring);
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 8), toon(COCOA));
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(x, 0.071, z);
    head.add(hole);
  }
  head.position.y = 0.0;
  g.add(foot, head);
  setOnOf(g, (on) => {
    head.position.y = on ? -0.1 : 0;
  });
  return g;
}

/**
 * Levier à pousser : une allumette géante plantée dans une bobine, poussée le long de +X.
 * Le niveau oriente le modèle selon `pushDir`. Basculé vers +X une fois activé.
 */
export function createLever(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lever';
  const base = withOutline(mesh(new RoundedBoxGeometry(0.9, 0.3, 0.7, 2, 0.08), decor('honey')), 0.025);
  base.position.y = -0.35;
  const pivot = new THREE.Group();
  pivot.position.y = -0.2;
  const stick = withOutline(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8), decor('honey')), 0.02);
  stick.position.y = 0.55;
  const tip = withOutline(mesh(new THREE.SphereGeometry(0.14, 12, 8), decor('terracotta')), 0.02);
  tip.scale.set(1, 1.3, 1);
  tip.position.y = 1.15;
  pivot.add(stick, tip);
  g.add(base, pivot);
  const tilt = 0.55;
  pivot.rotation.z = tilt; // penché vers -X au repos
  setOnOf(g, (on) => {
    pivot.rotation.z = on ? -tilt : tilt;
  });
  return g;
}

/** Applique l'état d'un interrupteur à son modèle (sans effet si le modèle n'en gère pas). */
export function setSwitchOn(o: THREE.Object3D, on: boolean): boolean {
  const fn = o.userData.setOn as SetOn | undefined;
  if (!fn) return false;
  fn(on);
  return true;
}

export const SWITCH_MODELS: Record<string, () => THREE.Object3D> = {
  plate: createPlate,
  button: createButton,
  lever: createLever,
};
