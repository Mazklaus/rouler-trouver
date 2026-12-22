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
  /** Profondeur intérieure (z). Le couvercle s'ouvre côté +Z (sud, entrée depuis le Plancher). */
  depth: number;
  /** Hauteur des parois. */
  height: number;
}

export const TRUNK_DEFAULT: TrunkSize = { width: 20, depth: 48, height: 4 };

/** Sol en doublure de tissu : toile à matelas crème rayée de miel (le bleu est réservé à la mer), dessus à y = 0. */
export function createLiningFloor(width = TRUNK_DEFAULT.width, depth = TRUNK_DEFAULT.depth): THREE.Group {
  const g = new THREE.Group();
  g.name = 'malle-doublure';
  g.add(at(block(width, 0.3, depth, 'cream', { r: 0.05 }), 0, -0.32, 0));
  const stripe = 1.6;
  const n = Math.floor(width / (stripe * 2));
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + stripe * (2 * i + 1.5);
    g.add(at(block(stripe * 0.35, 0.04, depth - 0.2, 'honey', { r: 0.02 }), x, -0.03, 0));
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
 * Enveloppe complète de la Malle : doublure, parois, couvercle ouvert au sud (+Z, côté entrée).
 * Origine au centre de l'intérieur, sol à y = 0 (plan du Level Designer : centre en x 0, z -14).
 * La paroi sud est basse et ouverte au milieu (4 m) pour l'entrée et la caméra.
 */
export function createTrunkInterior(size: TrunkSize = TRUNK_DEFAULT): THREE.Group {
  const { width, depth, height } = size;
  const g = new THREE.Group();
  g.name = 'malle-interieur';
  g.add(createLiningFloor(width, depth));
  const north = createWall(width, height);
  north.position.z = -depth / 2 - 0.2;
  const west = createWall(depth, height);
  west.rotation.y = Math.PI / 2;
  west.position.x = -width / 2 - 0.2;
  const east = createWall(depth, height);
  east.rotation.y = Math.PI / 2;
  east.position.x = width / 2 + 0.2;
  // Paroi sud basse, en deux morceaux de part et d'autre de l'entrée.
  const gap = 4;
  const side = (width - gap) / 2;
  const southW = createWall(side, 1.2);
  southW.position.set(-gap / 2 - side / 2, 0, depth / 2 + 0.2);
  const southE = createWall(side, 1.2);
  southE.position.set(gap / 2 + side / 2, 0, depth / 2 + 0.2);
  // Couvercle ouvert vers le sud, couché en arrière (étiquettes vers le ciel et la caméra).
  const lid = createLid(width + 0.8, Math.min(depth, 14));
  lid.position.set(0, 0.3, depth / 2 + 0.5);
  lid.rotation.x = Math.PI - 0.25;
  lid.rotation.y = Math.PI;
  g.add(north, west, east, southW, southE, lid);
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 1 : le Train                                                 */
/* ------------------------------------------------------------------ */

/** Guichet de gare 2 × 2,5 × 2 : cabine en carton, fenêtre et fente côté nord (-Z), petit toit. */
export function createTicketBooth(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'guichet';
  g.add(block(2, 2.1, 2, 'terracotta', { r: 0.12, outline: 0.04 }));
  const roof = block(2.4, 0.4, 2.4, 'fir', { r: 0.15, outline: 0.04 });
  roof.position.y = 2.1;
  g.add(roof);
  // Fenêtre (côté nord) avec sa fente.
  g.add(at(block(1.3, 0.8, 0.08, 'cream', { r: 0.04 }), 0, 1.0, -1.02));
  g.add(at(block(0.8, 0.08, 0.1, 'fir', { r: 0.03 }), 0, 0.85, -1.07));
  // Pancarte sur le toit.
  g.add(at(block(1.4, 0.5, 0.1, 'honey', { r: 0.06, outline: 0.03 }), 0, 2.5, 0));
  return g;
}

/** Quai 6 × 3 × 12 (x × y × z) : plateau de carton, bord à damier, dessus à y = 3. */
export function createPlatform(w = 6, h = 3, d = 12): THREE.Group {
  const g = new THREE.Group();
  g.name = 'quai';
  g.add(block(w, h - 0.2, d, 'terracotta', { r: 0.12, outline: 0.04 }));
  g.add(at(block(w + 0.1, 0.2, d + 0.1, 'cream', { r: 0.06, outline: 0.03 }), 0, h - 0.2, 0));
  // Bande de sécurité le long du bord ouest (côté voie).
  for (let z = -d / 2 + 0.5; z < d / 2; z += 1) {
    g.add(at(block(0.4, 0.04, 0.5, 'honey', { r: 0.02 }), -w / 2 + 0.35, h, z));
  }
  return g;
}

/** Voie ferrée : planche avec traverses et deux rails, posée à plat le long de X (le niveau l'incline). */
export function createRailTrack(length = 10, width = 2): THREE.Group {
  const g = new THREE.Group();
  g.name = 'voie';
  g.add(block(length, 0.15, width, 'honey', { r: 0.04, outline: 0.02 }));
  for (let x = -length / 2 + 0.4; x < length / 2; x += 0.8) {
    g.add(at(block(0.3, 0.1, width - 0.2, 'terracotta', { r: 0.03 }), x, 0.15, 0));
  }
  for (const z of [-width * 0.28, width * 0.28]) {
    g.add(at(block(length, 0.12, 0.12, 'fir', { r: 0.04 }), 0, 0.25, z));
  }
  return g;
}

/** Travée de viaduc : tablier 4 × 2 (le long de X) sur une pile à arche, dessus à y = height. Deux travées font le vide. */
export function createViaductSpan(length = 4, width = 2, height = 5): THREE.Group {
  const g = new THREE.Group();
  g.name = 'viaduc';
  g.add(at(block(length, 0.4, width, 'terracotta', { r: 0.08, outline: 0.04 }), 0, height - 0.4, 0));
  // Deux piliers reliés par une arche (demi-tore).
  for (const x of [-length / 2 + 0.5, length / 2 - 0.5]) {
    g.add(at(block(0.8, height - 0.4, width * 0.8, 'honey', { r: 0.1, outline: 0.03 }), x, 0, 0));
  }
  const archR = length / 2 - 0.5;
  const arch = withOutline(mesh(new THREE.TorusGeometry(archR, 0.3, 8, 20, Math.PI), decor('honey')), 0.03);
  arch.position.y = height - 0.4 - archR * 0.6;
  arch.scale.set(1, 0.6, width * 1.3);
  g.add(arch);
  return g;
}

/** Wagon 5 × 2,5 × 2,5 sur roues de bobine, 1,4 m de dégagement dessous. Long de X. */
export function createWagon(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wagon';
  const clearance = 1.4;
  const body = block(5, 1.1, 2.5, 'lake', { r: 0.2, outline: 0.04 });
  body.position.y = clearance;
  const roof = block(5.2, 0.25, 2.7, 'cream', { r: 0.12, outline: 0.03 });
  roof.position.y = clearance + 1.1;
  g.add(body, roof);
  // Fenêtres.
  for (const x of [-1.5, 0, 1.5]) {
    g.add(at(block(0.9, 0.5, 0.06, 'cream', { r: 0.05 }), x, clearance + 0.35, 1.27));
  }
  // Roues de bobine (essieux hauts pour garder le passage libre au centre).
  for (const x of [-1.8, 1.8]) {
    for (const z of [-1.1, 1.1]) {
      const w = withOutline(mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 16), decor('honey')), 0.03);
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.7, z);
      const hub = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.36, 10), decor('terracotta'));
      hub.rotation.x = Math.PI / 2;
      hub.position.set(x, 0.7, z);
      g.add(w, hub);
    }
  }
  return g;
}

/** Filet à bagages 3 × 1 : plateau en filet de ficelle sur deux potences. Bas à y = 0 (le niveau le pose à 4,5 m). */
export function createLuggageRack(w = 3, d = 1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'filet';
  g.add(block(w, 0.12, d, 'honey', { r: 0.04, outline: 0.02 }));
  for (let x = -w / 2 + 0.25; x < w / 2; x += 0.25) {
    g.add(at(block(0.04, 0.04, d - 0.05, 'cream', { r: 0.01 }), x, 0.12, 0));
  }
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) {
    g.add(at(block(0.12, 0.6, 0.12, 'fir', { r: 0.04 }), x, -0.6, -d / 2 + 0.06));
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 2 : la Mer                                                   */
/* ------------------------------------------------------------------ */

/** Dune de sable en tissu : profil arrondi le long de X (longueur), largeur en Z, crête à `height`. */
export function createDune(length = 8, height = 3.5, width = 6): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-length / 2, 0);
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = -length / 2 + t * length;
    shape.lineTo(x, height * Math.pow(Math.sin(Math.PI * t), 1.4));
  }
  shape.lineTo(length / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 2 });
  geo.translate(0, 0, -width / 2);
  geo.computeVertexNormals();
  const m = mesh(geo, decor('honey'));
  m.name = 'dune';
  return m;
}

/** Ponton 10 × 3 sur pilotis, dessus à 1,6 m (1,4 m de dégagement), planches le long de X. */
export function createPier(length = 10, width = 3, clearance = 1.4): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ponton';
  const n = Math.round(length / 0.8);
  for (let i = 0; i < n; i++) {
    g.add(at(block(0.72, 0.2, width, i % 2 ? 'honey' : 'cream', { r: 0.04, outline: 0.02 }), -length / 2 + 0.4 + i * 0.8, clearance, 0));
  }
  for (let x = -length / 2 + 0.5; x < length / 2; x += 2.5) {
    for (const z of [-width / 2 + 0.25, width / 2 - 0.25]) {
      const pile = withOutline(mesh(new THREE.CylinderGeometry(0.18, 0.2, clearance, 8), decor('terracotta')), 0.02);
      pile.position.set(x, clearance / 2, z);
      g.add(pile);
    }
  }
  return g;
}

/** Rocher en papier froissé, Ø 3 × 1 de haut, dessus plat. */
export function createRock(diameter = 3, height = 1): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(diameter / 2 - 0.2, diameter / 2, height, 9, 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + 0.08 * Math.sin(i * 2.7);
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  geo.translate(0, height / 2, 0);
  const m = withOutline(mesh(geo, decor('cream')), 0.03);
  m.name = 'rocher';
  return m;
}

/** Mer en papier calque : nappe ondulée 20 × 6 (x × z), posée sur le sol (vagues entre 0,1 et 0,4 m), avec des lignes d'écume. */
export function createSea(w = 20, d = 6): THREE.Group {
  const g = new THREE.Group();
  g.name = 'mer';
  const geo = new THREE.PlaneGeometry(w, d, 40, 12);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, 0.12 * Math.sin(x * 1.3) + 0.08 * Math.sin(z * 2.1 + x * 0.4) + 0.22);
  }
  geo.computeVertexNormals();
  const water = mesh(geo, decor('lake'));
  water.castShadow = false;
  g.add(water);
  for (let i = 0; i < 4; i++) {
    const foam = block(w * (0.3 + 0.1 * (i % 3)), 0.03, 0.12, 'cream', { r: 0.02 });
    foam.position.set(((i * 7) % 9) - 4, 0.36, -d / 2 + 1 + i * 1.3);
    g.add(foam);
  }
  return g;
}

/** Château de sable 4 × 3 × 4 : quatre tours et des murs, cour ouverte au nord (-Z). */
export function createSandCastle(w = 4, h = 3, d = 4): THREE.Group {
  const g = new THREE.Group();
  g.name = 'chateau';
  const t = 0.5;
  g.add(at(block(w, h * 0.55, t, 'honey', { r: 0.1, outline: 0.03 }), 0, 0, d / 2 - t / 2)); // mur sud
  g.add(at(block(t, h * 0.55, d, 'honey', { r: 0.1, outline: 0.03 }), -w / 2 + t / 2, 0, 0));
  g.add(at(block(t, h * 0.55, d, 'honey', { r: 0.1, outline: 0.03 }), w / 2 - t / 2, 0, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tower = withOutline(mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 12), decor('honey')), 0.03);
    tower.position.set((x * w) / 2, h / 2, (z * d) / 2);
    const cap = withOutline(mesh(new THREE.ConeGeometry(0.6, 0.7, 12), decor('terracotta')), 0.03);
    cap.position.set((x * w) / 2, h + 0.35, (z * d) / 2);
    g.add(tower, cap);
  }
  return g;
}

/** Phare en rouleau de carton Ø 2 × 5, galerie à 4 m, lanterne ouverte (pour le secret). */
export function createLighthouse(diameter = 2, height = 5, gallery = 4): THREE.Group {
  const g = new THREE.Group();
  g.name = 'phare';
  const bands = 5;
  const bandH = gallery / bands;
  for (let i = 0; i < bands; i++) {
    const c = withOutline(mesh(new THREE.CylinderGeometry(diameter / 2 - 0.02 * i, diameter / 2 - 0.02 * (i - 1), bandH, 18), decor(i % 2 ? 'cream' : 'terracotta')), 0.03);
    c.position.y = bandH * (i + 0.5);
    g.add(c);
  }
  const deck = withOutline(mesh(new THREE.CylinderGeometry(diameter / 2 + 0.5, diameter / 2 + 0.5, 0.2, 20), decor('fir')), 0.03);
  deck.position.y = gallery + 0.1;
  const rail = mesh(new THREE.TorusGeometry(diameter / 2 + 0.45, 0.05, 6, 24), decor('fir'));
  rail.rotation.x = Math.PI / 2;
  rail.position.y = gallery + 0.6;
  g.add(deck, rail);
  // Lanterne : quatre montants et un toit, ouverte entre les montants.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(at(block(0.12, height - gallery, 0.12, 'fir', { r: 0.04 }), Math.cos(a) * 0.7, gallery + 0.2, Math.sin(a) * 0.7));
  }
  const roof = withOutline(mesh(new THREE.ConeGeometry(1.0, 0.8, 14), decor('terracotta')), 0.03);
  roof.position.y = height + 0.6;
  g.add(roof);
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 3 : la Montagne                                              */
/* ------------------------------------------------------------------ */

/**
 * Pile de livres paramétrable (plateau de la montagne) : w × h × d (3 m de haut par défaut ; on les empile
 * jusqu'au sommet, qui dépasse les parois de 4 m), livres de couleurs alternées
 * et pages crème sur la tranche. Le Level Designer assemble la montagne avec ces piles.
 */
export function createBookPile(w = 4, h = 3, d = 4): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pile-livres';
  const keys: PaletteKey[] = ['terracotta', 'lake', 'fir', 'honey', 'moss'];
  const n = Math.max(1, Math.round(h / 0.5));
  const bh = h / n;
  for (let i = 0; i < n; i++) {
    const inset = ((i * 13) % 5) * 0.04;
    const book = block(w - inset, bh - 0.02, d - inset, keys[i % keys.length], { r: 0.05, outline: 0.03 });
    book.position.y = i * bh;
    book.rotation.y = (((i * 7) % 5) - 2) * 0.01;
    g.add(book);
    g.add(at(block(0.06, bh * 0.7, d - inset - 0.3, 'cream', { r: 0.02 }), w / 2 - inset / 2 + 0.01, i * bh + bh * 0.15, 0));
  }
  return g;
}

/** Livre incliné servant de rampe : à plat le long de X (le niveau l'incline). */
export function createBookRamp(length = 6, width = 2.5): THREE.Group {
  const g = new THREE.Group();
  g.name = 'rampe-livre';
  g.add(block(length, 0.3, width, 'lake', { r: 0.06, outline: 0.03 }));
  g.add(at(block(length - 0.2, 0.2, 0.08, 'cream', { r: 0.02 }), 0, 0.05, width / 2));
  g.add(at(block(0.3, 0.32, width + 0.04, 'fir', { r: 0.06 }), -length / 2 + 0.6, 0, 0)); // tranchefile
  return g;
}

/** Rocher en surplomb 4 × 2 : dalle de papier froissé portée par un bloc à l'ouest, 1,4 m de dégagement. */
export function createOverhang(length = 4, depth = 2, clearance = 1.4): THREE.Group {
  const g = new THREE.Group();
  g.name = 'surplomb';
  g.add(at(block(1.2, clearance, depth, 'cream', { r: 0.2, outline: 0.03 }), -length / 2 + 0.6, 0, 0));
  g.add(at(block(length, 0.8, depth + 0.3, 'cream', { r: 0.3, outline: 0.04 }), 0, clearance, 0));
  return g;
}

/** Chalet en allumettes 3 × 3 × 3 : murs en rondins, toit à deux pans (faîte le long de X), cheminée. */
export function createMatchChalet(size = 3): THREE.Group {
  const g = new THREE.Group();
  g.name = 'chalet';
  const wallH = size * 0.55;
  const logs = 5;
  for (let i = 0; i < logs; i++) {
    const y = (i + 0.5) * (wallH / logs);
    for (const z of [-size / 2, size / 2]) {
      const log = mesh(new THREE.CylinderGeometry(wallH / logs / 2, wallH / logs / 2, size + 0.3, 8), decor('honey'));
      log.rotation.z = Math.PI / 2;
      log.position.set(0, y, z);
      g.add(log);
    }
    for (const x of [-size / 2, size / 2]) {
      const log = mesh(new THREE.CylinderGeometry(wallH / logs / 2, wallH / logs / 2, size + 0.3, 8), decor('honey'));
      log.rotation.x = Math.PI / 2;
      log.position.set(x, y, 0);
      g.add(log);
    }
  }
  // Têtes d'allumettes aux coins.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const head = mesh(new THREE.SphereGeometry(0.2, 10, 8), decor('terracotta'));
    head.position.set((x * (size + 0.3)) / 2, wallH, (z * size) / 2);
    g.add(head);
  }
  g.add(at(block(size - 0.2, wallH - 0.1, size - 0.2, 'honey', { r: 0.05 }), 0, 0, 0));
  // Toit à deux pans.
  const roofH = size - wallH;
  for (const s of [-1, 1]) {
    const pane = block(size + 0.6, 0.18, Math.hypot(size / 2 + 0.3, roofH), 'terracotta', { r: 0.06, outline: 0.03 });
    pane.geometry.translate(0, 0, (s * Math.hypot(size / 2 + 0.3, roofH)) / 2);
    pane.position.y = size;
    pane.rotation.x = s * (Math.PI / 2 - Math.atan2(roofH, size / 2 + 0.3));
    g.add(pane);
  }
  g.add(at(block(0.5, 1, 0.5, 'fir', { r: 0.08, outline: 0.03 }), size * 0.25, size - 0.3, -size * 0.2));
  // Porte au sud.
  g.add(at(block(0.8, 1.2, 0.08, 'terracotta', { r: 0.06 }), 0, 0, size / 2 + 0.15));
  return g;
}

/** Tremplin 2 × 2 : coin de bois incliné vers +X avec une lèvre relevée. */
export function createJump(w = 2, d = 2): THREE.Group {
  const g = new THREE.Group();
  g.name = 'tremplin';
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2, 0.7);
  shape.quadraticCurveTo(w * 0.1, 0.25, -w / 2, 0.05);
  shape.lineTo(-w / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  geo.translate(0, 0, -d / 2);
  g.add(withOutline(mesh(geo, decor('terracotta')), 0.03));
  g.add(at(block(0.12, 0.05, d * 0.8, 'cream', { r: 0.02 }), w / 2 - 0.15, 0.7, 0));
  return g;
}

/* ------------------------------------------------------------------ */
/* Souvenirs-cachettes (environ 1,2 m, bas à y = 0)                    */
/* ------------------------------------------------------------------ */

/** Valise de voyage à poignée et coins renforcés. */
export function createSuitcase(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'valise';
  g.add(block(1.2, 0.9, 0.5, 'lake', { r: 0.12, outline: 0.03 }));
  for (const x of [-0.45, 0.45]) g.add(at(block(0.12, 0.92, 0.54, 'terracotta', { r: 0.04 }), x, -0.01, 0));
  const handle = mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12, Math.PI), decor('fir'));
  handle.position.y = 0.92;
  g.add(handle);
  g.add(at(block(0.4, 0.25, 0.04, 'cream', { r: 0.03 }), 0.2, 0.45, 0.26)); // étiquette
  return g;
}

/** Seau de plage avec sa pelle. */
export function createBucket(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'seau';
  const pail = withOutline(mesh(new THREE.CylinderGeometry(0.55, 0.42, 1.0, 16, 1, true), decor('terracotta')), 0.03);
  pail.position.y = 0.5;
  (pail.material as THREE.Material).side = THREE.DoubleSide;
  const bottom = mesh(new THREE.CircleGeometry(0.42, 16), decor('terracotta'));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.02;
  const sand = mesh(new THREE.CircleGeometry(0.5, 16), decor('honey'));
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = 0.85;
  const handle = mesh(new THREE.TorusGeometry(0.55, 0.025, 5, 20, Math.PI), decor('fir'));
  handle.position.y = 1.0;
  handle.rotation.y = 0.4;
  const shovel = block(0.1, 1.2, 0.1, 'lake', { r: 0.04 });
  shovel.position.set(0.25, 0.3, 0.1);
  shovel.rotation.z = -0.3;
  g.add(pail, bottom, sand, handle, shovel);
  return g;
}

/** Fagot de brindilles (allumettes) ficelé, couché le long de X. */
export function createBundle(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fagot';
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.12 + 0.18 * ((i % 3) / 2);
    const stick = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6), decor('honey'));
    stick.rotation.z = Math.PI / 2;
    stick.position.set(((i * 7) % 5) * 0.03, 0.35 + Math.sin(a) * r, Math.cos(a) * r);
    g.add(stick);
    const head = mesh(new THREE.SphereGeometry(0.09, 8, 6), decor('terracotta'));
    head.position.set(0.6 + ((i * 7) % 5) * 0.03, stick.position.y, stick.position.z);
    g.add(head);
  }
  for (const x of [-0.3, 0.3]) {
    const tie = mesh(new THREE.TorusGeometry(0.36, 0.04, 6, 16), decor('cream'));
    tie.rotation.y = Math.PI / 2;
    tie.position.set(x, 0.35, 0);
    g.add(tie);
  }
  return g;
}

/** Locomotive en bobine : bobine couchée, cheminée, cabine. Avance vers +X. */
export function createLocomotive(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'locomotive';
  const boiler = withOutline(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 14), decor('fir')), 0.03);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(0.1, 0.6, 0);
  for (const x of [-0.35, 0.55]) {
    const flange = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16), decor('honey'));
    flange.rotation.z = Math.PI / 2;
    flange.position.set(x, 0.6, 0);
    g.add(flange);
  }
  const cab = block(0.5, 0.9, 0.8, 'terracotta', { r: 0.08, outline: 0.03 });
  cab.position.set(-0.55, 0.2, 0);
  const chimney = withOutline(mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.4, 10), decor('fir')), 0.02);
  chimney.position.set(0.35, 1.15, 0);
  g.add(boiler, cab, chimney);
  for (const x of [-0.45, 0.35]) for (const z of [-0.42, 0.42]) {
    const w = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), decor('honey'));
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 0.2, z);
    g.add(w);
  }
  return g;
}

/** Sac à dos à pois (le secret de la Montagne en a un ; celui-ci sert de cachette). */
export function createBackpack(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sac-a-dos';
  g.add(block(0.9, 1.1, 0.6, 'terracotta', { r: 0.25, outline: 0.03 }));
  g.add(at(block(0.7, 0.4, 0.25, 'honey', { r: 0.1, outline: 0.02 }), 0, 0.2, 0.35));
  const flap = block(0.92, 0.35, 0.65, 'fir', { r: 0.15, outline: 0.02 });
  flap.position.y = 0.85;
  g.add(flap);
  for (let i = 0; i < 6; i++) {
    const dot = mesh(new THREE.CircleGeometry(0.05, 8), decor('cream'));
    dot.position.set(-0.3 + (i % 3) * 0.3, 0.45 + Math.floor(i / 3) * 0.3, 0.305);
    g.add(dot);
  }
  return g;
}

export const MALLE_MODELS: Record<string, () => THREE.Object3D> = {
  'malle-interieur': () => createTrunkInterior({ width: 32, depth: 64, height: 4 }), // recalé par le Level Designer (niveau de la Malle)
  'malle-doublure': () => createLiningFloor(32, 64),
  guichet: createTicketBooth,
  quai: () => createPlatform(4, 4.5, 4),
  voie: () => createRailTrack(),
  viaduc: () => createViaductSpan(),
  wagon: createWagon,
  filet: () => createLuggageRack(),
  dune: () => createDune(),
  ponton: () => createPier(2, 3, 1.8),
  rocher: () => createRock(),
  mer: () => createSea(),
  chateau: () => createSandCastle(),
  phare: () => createLighthouse(),
  'pile-livres': () => createBookPile(),
  'rampe-livre': () => createBookRamp(),
  surplomb: () => createOverhang(),
  chalet: () => createMatchChalet(),
  tremplin: () => createJump(),
  valise: createSuitcase,
  seau: createBucket,
  fagot: createBundle,
  locomotive: createLocomotive,
  'sac-a-dos': createBackpack,
};
