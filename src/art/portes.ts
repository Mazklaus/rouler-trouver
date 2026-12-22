/**
 * Porte de retour vers le Plancher, la même dans chaque région : une arche de planches
 * avec, au-dessus, un petit panneau en lattes de parquet (le Plancher) et une flèche.
 * Origine au centre du passage, bas à y = 0, passage vers ±Z. Aucun collider.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, toon, withOutline } from './materials';
import { COCOA, type PaletteKey } from './palette';

function block(w: number, h: number, d: number, key: PaletteKey, outline = 0.03): THREE.Mesh {
  const r = Math.min(0.08, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const geo = new RoundedBoxGeometry(w, h, d, 2, r);
  geo.translate(0, h / 2, 0);
  const m = mesh(geo, decor(key));
  return outline ? withOutline(m, outline) : m;
}

export function createReturnDoor(width = 2.4, height = 3): THREE.Group {
  const g = new THREE.Group();
  g.name = 'porte-retour';
  for (const x of [-width / 2 - 0.2, width / 2 + 0.2]) {
    const post = block(0.4, height, 0.5, 'honey');
    post.position.x = x;
    g.add(post);
  }
  const lintel = block(width + 1.0, 0.4, 0.6, 'terracotta');
  lintel.position.y = height;
  g.add(lintel);
  // Panneau : trois lattes crème et miel, comme le sol du Plancher.
  const sign = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const lath = block(1.4, 0.22, 0.08, i % 2 ? 'honey' : 'cream', 0.015);
    lath.position.y = i * 0.25;
    sign.add(lath);
  }
  sign.position.set(0, height + 0.5, 0.05);
  g.add(sign);
  const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 3), toon(COCOA));
  arrow.rotation.z = -Math.PI / 2;
  arrow.position.set(0, height + 0.85, 0.12);
  g.add(arrow);
  return g;
}

export const DOOR_MODELS: Record<string, () => THREE.Object3D> = {
  'porte-retour': () => createReturnDoor(),
};
