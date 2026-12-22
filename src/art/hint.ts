/**
 * Signes de secrets : scintillements turquoise. Toujours une forme (étoile à 4 branches)
 * et une animation, jamais la couleur seule (lisibilité pour les daltoniens).
 */
import * as THREE from 'three';
import { hintMaterial } from './materials';

/** Étoile plate à 4 branches, toujours tournée vers la caméra (sprite géométrique). */
function sparkleGeometry(size: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const inner = size * 0.28;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? size : inner;
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

/**
 * Petit groupe de 3 scintillements, à poser sur l'objet qui cache un secret.
 * Visible à travers rien (depthTest actif) mais non éclairé : lisible même à l'ombre.
 */
export function createHint(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'indice';
  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 0.26],
    [0.3, 0.18, 0.05, 0.16],
    [-0.22, 0.3, -0.04, 0.12],
  ];
  offsets.forEach(([x, y, z, size], i) => {
    const m = new THREE.Mesh(sparkleGeometry(size), hintMaterial);
    m.position.set(x, y, z);
    m.userData.phase = i * 2.1;
    g.add(m);
  });
  return g;
}

/** Distance caméra à partir de laquelle l'indice grossit, et où il atteint sa taille maximale. */
export const HINT_NEAR = 10;
export const HINT_FAR = 25;
/** Grossissement maximal à distance de jeu lointaine (demande du Game Director). */
export const HINT_FAR_SCALE = 1.5;

/** Facteur de taille selon la distance caméra : 1 de près, 1,5 au loin (transition douce). */
export function hintScaleForDistance(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - HINT_NEAR) / (HINT_FAR - HINT_NEAR)));
  return 1 + (HINT_FAR_SCALE - 1) * t * t * (3 - 2 * t);
}

const tmp = new THREE.Vector3();

/** Anime un indice : face caméra, pulsation, rotation douce, plus gros quand la caméra est loin. */
export function updateHint(hint: THREE.Object3D, time: number, camera: THREE.Camera): void {
  hint.scale.setScalar(hintScaleForDistance(camera.getWorldPosition(tmp).distanceTo(hint.getWorldPosition(new THREE.Vector3()))));
  for (const child of hint.children) {
    child.quaternion.copy(camera.quaternion);
    const phase = (child.userData.phase as number) ?? 0;
    const s = 0.6 + 0.4 * Math.max(0, Math.sin(time * 3 + phase));
    child.scale.setScalar(s);
    child.rotateZ(time * 0.8 + phase);
  }
}
