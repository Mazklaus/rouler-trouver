/**
 * Habillage automatique des blocs de collision selon leur matière, tant qu'un bloc n'a pas de `model`.
 * Le gabarit (taille, position, rotation) ne change pas : seul l'aspect change.
 * Réglage de la direction artistique.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BlockKind, Surface } from '../game/zone';
import { createDrum } from './jouets';
import { decor, mesh, toon, withOutline } from './materials';
import { COCOA, type PaletteKey } from './palette';

export const SURFACE_PALETTE: Record<Surface, PaletteKey> = {
  wood: 'honey',
  felt: 'moss',
  cardboard: 'terracotta',
  paper: 'cream',
  wool: 'terracotta',
  fabric: 'honey',
  wicker: 'honey',
  clay: 'terracotta',
  metal: 'fir',
};

export const KIND_PALETTE: Partial<Record<BlockKind, PaletteKey>> = {
  bounce: 'terracotta',
};

interface Size {
  x: number;
  y: number;
  z: number;
}

/** Pavé arrondi centré à l'origine (comme une BoxGeometry). */
function rounded(sx: number, sy: number, sz: number, key: PaletteKey, radius: number, outline = 0.02): THREE.Mesh {
  const r = Math.max(0.005, Math.min(radius, sx / 2 - 0.001, sy / 2 - 0.001, sz / 2 - 0.001));
  return withOutline(mesh(new RoundedBoxGeometry(sx, sy, sz, 2, r), decor(key)), outline);
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

/** Livres empilés (papier) : couvertures de couleurs alternées, tranche de pages crème côté +X et -X. */
function bookStack(s: Size): THREE.Group {
  const g = new THREE.Group();
  const keys: PaletteKey[] = ['terracotta', 'lake', 'fir', 'honey', 'moss'];
  const n = Math.max(1, Math.round(s.y / 0.45));
  const h = s.y / n;
  for (let i = 0; i < n; i++) {
    const y = -s.y / 2 + h * (i + 0.5);
    const inset = ((i * 13) % 5) * 0.03;
    const cover = rounded(s.x - inset, h - 0.02, s.z - inset, keys[(i * 3) % keys.length], 0.04, 0.015);
    cover.position.y = y;
    g.add(cover);
    if (s.x > 0.6 && h > 0.15) {
      for (const side of [-1, 1]) {
        const pages = rounded(0.05, h * 0.62, Math.max(0.1, s.z - inset - 0.2), 'cream', 0.015, 0);
        pages.position.set(side * ((s.x - inset) / 2 + 0.005), y, 0);
        g.add(pages);
      }
    }
  }
  return g;
}

/**
 * Planches de bois : pavé miel, joints fins et clairs (crème) sur le dessus dans le sens de la longueur.
 * Sol calme (retour du GD) : une grande surface a des lattes larges de 2 m, une petite planche de 0,6 m.
 */
function planks(s: Size): THREE.Group {
  const g = new THREE.Group();
  g.add(rounded(s.x, s.y, s.z, 'honey', 0.06));
  const alongX = s.x >= s.z;
  const across = alongX ? s.z : s.x;
  const plank = across > 4 ? 2 : 0.6;
  const n = Math.max(1, Math.round(across / plank));
  const groove = decor('cream');
  for (let i = 1; i < n; i++) {
    const off = -across / 2 + (i * across) / n;
    const line = new THREE.Mesh(new THREE.BoxGeometry(alongX ? s.x - 0.1 : 0.03, 0.01, alongX ? 0.03 : s.z - 0.1), groove);
    line.position.set(alongX ? 0 : off, s.y / 2 + 0.002, alongX ? off : 0);
    g.add(line);
  }
  return g;
}

/** Carton : pavé terre cuite, bande d'adhésif crème sur le dessus. */
function cardboard(s: Size): THREE.Group {
  const g = new THREE.Group();
  g.add(rounded(s.x, s.y, s.z, 'terracotta', 0.05));
  const alongX = s.x >= s.z;
  if (Math.min(s.x, s.z) > 0.8) {
    g.add(at(rounded(alongX ? s.x + 0.02 : 0.35, 0.02, alongX ? 0.35 : s.z + 0.02, 'cream', 0.01, 0), 0, s.y / 2, 0));
  }
  return g;
}

/** Tissu (sable, coussins) : pavé très arrondi, couture piquée autour du dessus. */
function fabric(s: Size, key: PaletteKey): THREE.Group {
  const g = new THREE.Group();
  g.add(rounded(s.x, s.y, s.z, key, Math.min(0.35, Math.min(s.x, s.y, s.z) * 0.3)));
  if (s.x > 1 && s.z > 1) {
    const stitch = toon(COCOA);
    for (const [len, alongX, off] of [
      [s.x - 0.5, true, s.z / 2 - 0.25],
      [s.x - 0.5, true, -s.z / 2 + 0.25],
      [s.z - 0.5, false, s.x / 2 - 0.25],
      [s.z - 0.5, false, -s.x / 2 + 0.25],
    ] as Array<[number, boolean, number]>) {
      for (let t = -len / 2; t < len / 2; t += 0.4) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.2 : 0.03, 0.01, alongX ? 0.03 : 0.2), stitch);
        d.position.set(alongX ? t + 0.1 : off, s.y / 2 + 0.003, alongX ? off : t + 0.1);
        g.add(d);
      }
    }
  }
  return g;
}

/**
 * Aspect d'un bloc sans modèle, centré à l'origine comme son gabarit.
 * Les blocs très fins (murets, bords) restent de simples pavés arrondis.
 */
export function createSurfaceBlock(surface: Surface, kind: BlockKind, size: Size): THREE.Object3D {
  const key = KIND_PALETTE[kind] ?? SURFACE_PALETTE[surface];
  const thin = Math.min(size.x, size.y, size.z) < 0.35;
  let o: THREE.Object3D;
  if (kind === 'bounce') {
    // Tout bloc de rebond se dessine en tambour : le rebond se reconnaît au premier coup d'œil.
    const d = Math.min(size.x, size.z);
    const drum = createDrum(d, size.y);
    drum.position.y = -size.y / 2;
    drum.scale.set(size.x / d, 1, size.z / d);
    o = new THREE.Group();
    o.add(drum);
  } else if (thin) o = rounded(size.x, size.y, size.z, key, 0.05);
  else if (surface === 'paper') o = bookStack(size);
  else if (surface === 'wood') o = planks(size);
  else if (surface === 'cardboard') o = cardboard(size);
  else if (surface === 'fabric' || surface === 'felt' || surface === 'wool') o = fabric(size, key);
  else o = rounded(size.x, size.y, size.z, key, 0.08);
  o.name = `bloc:${surface}`;
  return o;
}

/**
 * Cachette sans modèle : un colis en carton ficelé, à la taille de la boîte du décor, centré à l'origine.
 * (Remplace les anciennes caisses vertes.)
 */
export function createParcel(size: Size): THREE.Group {
  const g = new THREE.Group();
  g.name = 'colis';
  g.add(rounded(size.x, size.y, size.z, 'terracotta', 0.08, 0.025));
  const string = decor('cream');
  const t = 0.04;
  g.add(at(mesh(new THREE.BoxGeometry(size.x + 0.02, t, t), string), 0, size.y / 2, 0));
  g.add(at(mesh(new THREE.BoxGeometry(t, t, size.z + 0.02), string), 0, size.y / 2, 0));
  g.add(at(mesh(new THREE.BoxGeometry(t, size.y + 0.02, t), string), size.x / 2, 0, 0));
  g.add(at(mesh(new THREE.BoxGeometry(t, size.y + 0.02, t), string), -size.x / 2, 0, 0));
  const knot = mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), string);
  knot.position.y = size.y / 2 + 0.08;
  g.add(knot);
  return g;
}
