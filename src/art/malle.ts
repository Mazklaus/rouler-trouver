/**
 * Région « Malle de voyage » (souvenirs de voyages, secrets d'élan).
 * Matières : doublure de tissu rayé (sol), parois en lattes de bois, sangles de cuir,
 * coins en métal, couvercle ouvert au fond couvert d'étiquettes de voyage.
 * Mêmes conventions que le Plancher : origine au centre, sol (dessus) à y = 0, aucun collider.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, withOutline } from './materials';
import type { PaletteKey } from './palette';

function block(w: number, h: number, d: number, key: PaletteKey, opts: { r?: number; outline?: number } = {}): THREE.Mesh {
  const r = Math.min(opts.r ?? 0.08, w / 2, h / 2, d / 2);
  const geo = new RoundedBoxGeometry(w, h, d, 2, r);
  geo.translate(0, h / 2, 0);
  const m = mesh(geo, decor(key));
  return opts.outline ? withOutline(m, opts.outline) : m;
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

export interface TrunkSize {
  /** Largeur intérieure (x), en mètres. */
  width: number;
  /** Profondeur intérieure (z). Le couvercle s'ouvre côté -Z. */
  depth: number;
  /** Hauteur des parois. */
  height: number;
}

export const TRUNK_DEFAULT: TrunkSize = { width: 30, depth: 24, height: 6 };

/** Sol en doublure de tissu : bandes lac et crème, dessus à y = 0. */
export function createLiningFloor(width = TRUNK_DEFAULT.width, depth = TRUNK_DEFAULT.depth): THREE.Group {
  const g = new THREE.Group();
  g.name = 'malle-doublure';
  g.add(at(block(width, 0.3, depth, 'lake', { r: 0.05 }), 0, -0.32, 0));
  const stripe = 1.6;
  const n = Math.floor(width / (stripe * 2));
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + stripe * (2 * i + 1.5);
    g.add(at(block(stripe * 0.5, 0.04, depth - 0.2, 'cream', { r: 0.02 }), x, -0.03, 0));
  }
  // Coutures piquées le long des bords.
  for (const z of [-depth / 2 + 0.4, depth / 2 - 0.4]) {
    for (let x = -width / 2 + 0.6; x < width / 2 - 0.4; x += 0.7) {
      g.add(at(block(0.35, 0.03, 0.06, 'honey', { r: 0.01 }), x, -0.02, z));
    }
  }
  return g;
}

/** Une paroi : lattes de bois horizontales, sangle de cuir, coins métalliques. Longueur le long de X. */
function createWall(length: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const t = 0.4;
  const slats = Math.max(2, Math.round(height / 1.2));
  const slatH = height / slats;
  for (let i = 0; i < slats; i++) {
    g.add(at(block(length, slatH - 0.06, t, i % 2 ? 'honey' : 'terracotta', { r: 0.06, outline: 0.03 }), 0, i * slatH, 0));
  }
  // Sangles de cuir verticales (passent par-dessus le bord).
  for (const x of [-length / 3, length / 3]) {
    g.add(at(block(0.7, height + 0.3, t + 0.12, 'terracotta', { r: 0.08, outline: 0.03 }), x, 0, 0));
    g.add(at(block(0.9, 0.6, t + 0.2, 'fir', { r: 0.08, outline: 0.03 }), x, height * 0.55, 0)); // boucle
  }
  // Coins métalliques arrondis.
  for (const x of [-length / 2, length / 2]) {
    g.add(at(block(0.9, height + 0.2, t + 0.2, 'fir', { r: 0.2, outline: 0.03 }), x, 0, 0));
  }
  return g;
}

/** Couvercle ouvert, rabattu vers l'arrière, avec des étiquettes de voyage collées dessous. */
function createLid(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const panel = block(width, 0.5, depth * 0.6, 'honey', { r: 0.2, outline: 0.04 });
  panel.geometry.translate(0, 0, -depth * 0.3);
  g.add(panel);
  // Étiquettes rondes et rectangulaires, en relief, couleurs du décor seulement.
  const stickers: Array<[number, number, number, number, PaletteKey, boolean]> = [
    [-0.3, 0.25, 2.2, 1.4, 'cream', false],
    [-0.05, 0.55, 1.6, 1.6, 'terracotta', true],
    [0.2, 0.3, 2.6, 1.5, 'lake', false],
    [0.33, 0.7, 1.4, 1.4, 'moss', true],
    [-0.22, 0.75, 1.8, 1.1, 'fir', false],
  ];
  for (const [fx, fz, w, h, key, round] of stickers) {
    const geo = round ? new THREE.CylinderGeometry(w / 2, w / 2, 0.08, 18) : new RoundedBoxGeometry(w, 0.08, h, 1, 0.03);
    const s = mesh(geo, decor(key));
    s.position.set(fx * width, 0.52, -fz * depth * 0.6);
    s.rotation.y = fx * 0.6;
    g.add(s);
  }
  return g;
}

/**
 * Enveloppe complète de la Malle : doublure, 4 parois (l'avant, +Z, est basse pour la caméra),
 * couvercle ouvert au fond. Paramétrable selon le plan du Level Designer.
 */
export function createTrunkInterior(size: TrunkSize = TRUNK_DEFAULT): THREE.Group {
  const { width, depth, height } = size;
  const g = new THREE.Group();
  g.name = 'malle-interieur';
  g.add(createLiningFloor(width, depth));
  const back = createWall(width, height);
  back.position.z = -depth / 2 - 0.2;
  const front = createWall(width, Math.min(height, 1.5)); // paroi avant basse : la caméra voit l'intérieur
  front.position.z = depth / 2 + 0.2;
  const left = createWall(depth, height);
  left.rotation.y = Math.PI / 2;
  left.position.x = -width / 2 - 0.2;
  const right = createWall(depth, height);
  right.rotation.y = Math.PI / 2;
  right.position.x = width / 2 + 0.2;
  const lid = createLid(width + 0.8, depth);
  lid.position.set(0, height, -depth / 2 - 0.4);
  lid.rotation.x = 1.25; // ouvert, un peu penché vers l'arrière, étiquettes tournées vers la caméra
  g.add(back, front, left, right, lid);
  return g;
}

export const MALLE_MODELS: Record<string, () => THREE.Object3D> = {
  'malle-interieur': () => createTrunkInterior(),
  'malle-doublure': () => createLiningFloor(),
};
