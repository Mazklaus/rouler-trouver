/**
 * Région « Bureau-tiroirs » (l'école, secrets de déclencheur). Liste d'objets du Level Designer.
 * Bureau d'écolier en bois, fournitures en carton, papier et feutre. Le sol reste calme :
 * papier crème quadrillé de fines lignes terre cuite.
 * Conventions : origine au centre, bas à y = 0, aucun collider.
 * Les objets qui s'ouvrent existent en deux versions, fermée (clé simple) et ouverte (clé « -ouvert(e) »).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, toon, withOutline } from './materials';
import { COCOA, type PaletteKey } from './palette';

function block(w: number, h: number, d: number, key: PaletteKey, opts: { r?: number; outline?: number } = {}): THREE.Mesh {
  const r = Math.max(0.005, Math.min(opts.r ?? 0.08, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const geo = new RoundedBoxGeometry(w, h, d, 2, r);
  geo.translate(0, h / 2, 0);
  const m = mesh(geo, decor(key));
  return opts.outline ? withOutline(m, opts.outline) : m;
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

function cyl(r: number, h: number, key: PaletteKey, outline = 0.03, seg = 18): THREE.Mesh {
  const m = mesh(new THREE.CylinderGeometry(r, r, h, seg), decor(key));
  m.geometry.translate(0, h / 2, 0);
  return outline ? withOutline(m, outline) : m;
}

function group(name: string): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  return g;
}

/** Trait fin posé à plat (lignes de cahier, graduations), sans ombre. */
function line(len: number, w: number, key: PaletteKey | 'cocoa'): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), key === 'cocoa' ? toon(COCOA) : decor(key));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Pivot : un groupe placé en (x, y, z) qui tourne autour de ce point. */
function hinge(x: number, y: number, z: number, ...children: THREE.Object3D[]): THREE.Group {
  const h = new THREE.Group();
  h.position.set(x, y, z);
  if (children.length) h.add(...children);
  return h;
}

/* ------------------------------------------------------------------ */
/* Enveloppe                                                           */
/* ------------------------------------------------------------------ */

/**
 * Bureau d'écolier 32 × 44, parois en bois de 5 m, entrée de 4 m au sud (+Z).
 * Le sol à y = 0 est le fond des tiroirs (papier quadrillé). Le plateau est fait des blocs du niveau.
 */
export function createDeskInterior(width = 32, depth = 44, height = 5): THREE.Group {
  const g = group('bureau-interieur');
  g.add(at(block(width, 0.3, depth, 'cream', { r: 0.05 }), 0, -0.3, 0));
  // Quadrillage de cahier : une ligne miel tous les 4 m, très fine (sol calme).
  for (let z = -depth / 2 + 4; z < depth / 2; z += 4) g.add(at(line(width, 0.06, 'honey'), 0, 0.01, z));
  for (let x = -width / 2 + 4; x < width / 2; x += 4) {
    const l = at(line(depth, 0.06, 'honey'), x, 0.01, 0);
    l.rotation.z = Math.PI / 2;
    g.add(l);
  }
  // Marge du cahier, à gauche.
  const margin = at(line(depth, 0.12, 'terracotta'), -width / 2 + 3, 0.012, 0);
  margin.rotation.z = Math.PI / 2;
  g.add(margin);
  const t = 0.4;
  const wall = (len: number, h: number) => {
    const w = group('paroi');
    w.add(block(len, h, t, 'honey', { r: 0.08, outline: 0.04 }));
    // Veines de planches horizontales.
    for (let y = 1.2; y < h - 0.4; y += 1.2) {
      const v = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.4, 0.05), decor('terracotta'));
      v.position.set(0, y, t / 2 + 0.01);
      w.add(v);
    }
    w.add(at(block(len + 0.1, 0.3, t + 0.15, 'terracotta', { r: 0.1, outline: 0.03 }), 0, h - 0.15, 0)); // chant arrondi
    return w;
  };
  const north = wall(width, height);
  north.position.z = -depth / 2 - t / 2;
  const west = wall(depth, height);
  west.rotation.y = Math.PI / 2;
  west.position.x = -width / 2 - t / 2;
  const east = wall(depth, height);
  east.rotation.y = -Math.PI / 2;
  east.position.x = width / 2 + t / 2;
  const gap = 4;
  const side = (width - gap) / 2;
  const sw = wall(side, 1.4);
  sw.position.set(-gap / 2 - side / 2, 0, depth / 2 + t / 2);
  sw.rotation.y = Math.PI;
  const se = wall(side, 1.4);
  se.position.set(gap / 2 + side / 2, 0, depth / 2 + t / 2);
  se.rotation.y = Math.PI;
  g.add(north, west, east, sw, se);
  // Rainure à crayons gravée en haut de la paroi nord, côté intérieur.
  g.add(at(block(width * 0.6, 0.35, 0.6, 'terracotta', { r: 0.15 }), 0, height - 0.6, -depth / 2 + 0.3));
  return g;
}

/**
 * Tiroir entrouvert 10 × 12 (X × Z), bords de 3 m. Fond à y = 0, façade au sud (+Z)
 * avec bouton et porte-étiquette. Sans paroi au sud au-dessus de la façade (on y entre par une rampe).
 */
export function createDrawer(w = 10, d = 12, h = 3): THREE.Group {
  const g = group('tiroir');
  const t = 0.3;
  g.add(at(block(w, 0.15, d, 'cream', { r: 0.04 }), 0, 0, 0)); // fond tapissé de papier
  g.add(at(block(t, h, d, 'honey', { r: 0.06, outline: 0.03 }), -w / 2 + t / 2, 0, 0));
  g.add(at(block(t, h, d, 'honey', { r: 0.06, outline: 0.03 }), w / 2 - t / 2, 0, 0));
  g.add(at(block(w, h, t, 'honey', { r: 0.06, outline: 0.03 }), 0, 0, -d / 2 + t / 2));
  // Façade : plus épaisse, bois terre cuite, moins haute pour laisser voir dedans.
  g.add(at(block(w + 0.3, h * 0.6, 0.45, 'terracotta', { r: 0.12, outline: 0.04 }), 0, 0, d / 2 - 0.2));
  const knob = withOutline(mesh(new THREE.SphereGeometry(0.35, 14, 10), decor('honey')), 0.03);
  knob.position.set(0, h * 0.35, d / 2 + 0.25);
  g.add(knob);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), decor('cream'));
  label.position.set(0, h * 0.5 + 0.1, d / 2 + 0.03);
  g.add(label);
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 1 : la Trousse                                               */
/* ------------------------------------------------------------------ */

/**
 * Trousse en feutre 6 × 2 × 2, couchée sur deux gommes : 1,4 m de dégagement dessous.
 * Fermée : fermeture éclair miel. Ouverte : rabat basculé vers l'arrière, doublure crème visible.
 */
export function createPencilCase(open = false, clearance = 1.4): THREE.Group {
  const g = group(open ? 'trousse-ouverte' : 'trousse');
  const L = 6;
  const H = 2;
  for (const x of [-L / 2 + 0.8, L / 2 - 0.8]) g.add(at(createEraser(1.2, clearance, 1.8), x, 0, 0));
  const body = withOutline(mesh(new THREE.CapsuleGeometry(H / 2, L - H, 6, 16), decor('terracotta')), 0.04);
  body.rotation.z = Math.PI / 2;
  body.scale.set(1, 1, 0.95);
  body.position.y = clearance + H / 2;
  if (open) {
    // Corps creusé : bac crème, rabat ouvert à 110°.
    const tray = block(L - 0.6, 0.15, H - 0.6, 'cream', { r: 0.05 });
    tray.position.set(0, clearance + H * 0.75, 0);
    const half = withOutline(mesh(new THREE.CapsuleGeometry(H / 2, L - H, 6, 16), decor('terracotta')), 0.04);
    half.rotation.z = Math.PI / 2;
    half.scale.set(0.75, 1, 0.95);
    half.position.y = clearance + H * 0.38;
    g.add(half, tray);
    const flap = block(L - 0.2, 0.18, H * 0.9, 'terracotta', { r: 0.09, outline: 0.03 });
    flap.position.z = -H * 0.45;
    const lining = block(L - 0.6, 0.02, H * 0.75, 'cream', { r: 0.01 });
    lining.position.set(0, 0.19, -H * 0.45);
    const h = hinge(0, clearance + H * 0.78, -H * 0.42, flap, lining);
    h.rotation.x = -1.9;
    g.add(h);
    // Crayons rangés dans le bac.
    for (let i = 0; i < 3; i++) g.add(at(createPencil(3.6, 0.2, (['moss', 'honey', 'fir'] as PaletteKey[])[i]), 0, clearance + H * 0.78, -0.35 + i * 0.35));
  } else {
    g.add(body);
    // Fermeture éclair : bande miel et tirette.
    const zip = block(L - 0.4, 0.1, 0.3, 'honey', { r: 0.04 });
    zip.position.set(0, clearance + H - 0.02, 0);
    g.add(zip);
    const pull = withOutline(mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 12), decor('honey')), 0.02);
    pull.position.set(L / 2 - 0.6, clearance + H + 0.1, 0.35);
    g.add(pull);
  }
  return g;
}

/** Gomme géante bicolore (crème et terre cuite), à plat. Coin mâchouillé arrondi. */
export function createEraser(w = 2, h = 0.8, d = 1.2): THREE.Group {
  const g = group('gomme');
  const r = Math.min(0.2, h / 3);
  g.add(at(block(w, h, d * 0.55, 'cream', { r, outline: 0.03 }), 0, 0, d * 0.225));
  g.add(at(block(w, h, d * 0.45, 'terracotta', { r, outline: 0.03 }), 0, 0, -d * 0.275));
  return g;
}

/**
 * Crayon de couleur couché le long de X : corps hexagonal, pointe en bois crème, mine colorée.
 * `upright` : debout, pointe en haut.
 */
export function createPencil(length = 5, radius = 0.3, key: PaletteKey = 'honey', upright = false): THREE.Group {
  const g = group('crayon');
  const inner = new THREE.Group();
  const body = withOutline(mesh(new THREE.CylinderGeometry(radius, radius, length * 0.8, 6), decor(key)), 0.02);
  body.position.y = length * 0.4;
  const wood = mesh(new THREE.ConeGeometry(radius, length * 0.15, 6), decor('cream'));
  wood.position.y = length * 0.8 + length * 0.075;
  const lead = mesh(new THREE.ConeGeometry(radius * 0.35, length * 0.06, 6), decor(key));
  lead.position.y = length * 0.95 + length * 0.02;
  inner.add(body, wood, lead);
  if (upright) {
    g.add(inner);
  } else {
    inner.rotation.z = -Math.PI / 2;
    inner.position.set(-length / 2, radius * 0.87, 0);
    g.add(inner);
  }
  return g;
}

/** Cahier géant ouvert à plat 8 × 6, pages crème lignées, couverture mousse. */
export function createOpenNotebook(w = 8, d = 6): THREE.Group {
  const g = group('cahier');
  g.add(block(w + 0.3, 0.15, d + 0.3, 'moss', { r: 0.05, outline: 0.03 }));
  for (const s of [-1, 1]) {
    const page = block(w / 2 - 0.15, 0.25, d, 'cream', { r: 0.06 });
    page.position.set((s * w) / 4, 0.12, 0);
    page.rotation.z = -s * 0.03;
    g.add(page);
    for (let z = -d / 2 + 0.8; z < d / 2 - 0.4; z += 0.6) g.add(at(line(w / 2 - 0.8, 0.04, 'terracotta'), (s * w) / 4, 0.4, z));
  }
  // Spirale au milieu.
  for (let z = -d / 2 + 0.5; z < d / 2; z += 0.6) {
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 10), decor('honey'));
    ring.position.set(0, 0.4, z);
    g.add(ring);
  }
  return g;
}

/** Cartable cabossé 4 × 3,5 × 2 posé debout, rabat miel, deux boucles, légère gîte. */
export function createSatchel(): THREE.Group {
  const g = group('cartable');
  const inner = new THREE.Group();
  inner.add(block(4, 3.2, 2, 'terracotta', { r: 0.4, outline: 0.04 }));
  const flap = block(4.1, 2, 0.3, 'honey', { r: 0.25, outline: 0.03 });
  flap.position.set(0, 1.4, 1.0);
  inner.add(flap);
  for (const x of [-1, 1]) {
    const buckle = block(0.5, 0.5, 0.15, 'cream', { r: 0.08, outline: 0.02 });
    buckle.position.set(x, 1.35, 1.2);
    inner.add(buckle);
  }
  const handle = withOutline(mesh(new THREE.TorusGeometry(0.6, 0.12, 6, 14, Math.PI), decor('honey')), 0.02);
  handle.position.y = 3.2;
  inner.add(handle);
  inner.rotation.z = 0.06; // cabossé : il penche un peu
  g.add(inner);
  return g;
}

/** Pot à crayons Ø 3 × 5 : boîte de conserve habillée de papier, couvercle en carton plat (on s'y pose). */
export function createPencilPot(diameter = 3, height = 5): THREE.Group {
  const g = group('pot-crayons');
  const r = diameter / 2;
  g.add(cyl(r, height, 'fir', 0.04, 24));
  // Bande de papier crème et frise miel.
  const band = mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, height * 0.4, 24, 1, true), decor('cream'));
  band.position.y = height * 0.5;
  g.add(band);
  const rim = withOutline(mesh(new THREE.TorusGeometry(r, 0.1, 6, 28), decor('honey')), 0.02);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height;
  g.add(rim);
  g.add(at(cyl(r - 0.05, 0.12, 'honey', 0.02, 24), 0, height - 0.05, 0));
  // Trois crayons appuyés dehors, côté est : ne gênent pas le dessus.
  const keys: PaletteKey[] = ['terracotta', 'moss', 'honey'];
  for (let i = 0; i < 3; i++) {
    const p = createPencil(height * 0.9, 0.25, keys[i], true);
    p.position.set(r + 0.35, 0, -0.6 + i * 0.6);
    p.rotation.z = -0.18;
    g.add(p);
  }
  return g;
}

/**
 * Règle en bois 8 × 1,2, épaisseur 0,25, graduée, à plat le long de X (version pont).
 * `upright` : dressée à la verticale, base à y = 0, avant que le bouton ne l'abaisse.
 */
export function createRuler(length = 8, width = 1.2, upright = false): THREE.Group {
  const g = group(upright ? 'regle-debout' : 'regle');
  const r = new THREE.Group();
  r.add(block(length, 0.25, width, 'honey', { r: 0.05, outline: 0.03 }));
  for (let i = 0; i <= length * 2; i++) {
    const x = -length / 2 + 0.2 + i * ((length - 0.4) / (length * 2));
    const tick = line(0.04, i % 2 ? 0.25 : 0.45, 'cocoa');
    tick.position.set(x, 0.26, -width / 2 + (i % 2 ? 0.17 : 0.27));
    r.add(tick);
  }
  if (upright) {
    r.rotation.z = Math.PI / 2;
    r.position.set(0.125, length / 2, 0);
  }
  g.add(r);
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 2 : le Tiroir du carnet                                      */
/* ------------------------------------------------------------------ */

/** Boîte de bons points 3 × 1,5 × 2, carton miel ; ouverte : couvercle relevé, cartes crème à fleur. */
export function createRewardBox(open = false): THREE.Group {
  const g = group(open ? 'boite-bons-points-ouverte' : 'boite-bons-points');
  g.add(block(3, 1.3, 2, 'honey', { r: 0.1, outline: 0.03 }));
  const lid = block(3.15, 0.25, 2.15, 'terracotta', { r: 0.08, outline: 0.03 });
  lid.position.z = open ? -2.15 / 2 : 0;
  const flower = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const p = mesh(new THREE.CircleGeometry(0.18, 10), decor('cream'));
    p.position.set(Math.cos((i / 5) * Math.PI * 2) * 0.22, 0, Math.sin((i / 5) * Math.PI * 2) * 0.22);
    p.rotation.x = -Math.PI / 2;
    flower.add(p);
  }
  flower.position.set(0, 0.26, open ? -2.15 / 2 : 0);
  if (open) {
    const h = hinge(0, 1.3, -1, lid, flower);
    h.rotation.x = -1.8;
    g.add(h);
    for (let i = 0; i < 4; i++) {
      const card = block(0.9, 1.2, 0.06, 'cream', { r: 0.02, outline: 0.01 });
      card.position.set(-1 + i * 0.65, 0.6, -0.2 + (i % 2) * 0.25);
      card.rotation.set(-0.25, 0, (i - 1.5) * 0.1);
      g.add(card);
    }
  } else {
    const h = hinge(0, 1.3, 0, lid, flower);
    g.add(h);
  }
  return g;
}

/**
 * Carnet 5 × 7 dont la couverture est soulevée côté sud : 1,4 m de jour sous son bord libre.
 * Toujours ouvert (cachette « sous la couverture »).
 */
export function createLiftedNotebook(w = 5, d = 7, clearance = 1.4): THREE.Group {
  const g = group('carnet');
  g.add(block(w, 0.5, d, 'cream', { r: 0.08, outline: 0.03 })); // bloc de pages
  g.add(at(block(w + 0.2, 0.12, d + 0.2, 'fir', { r: 0.05, outline: 0.03 }), 0, -0.02, 0));
  const cover = block(w + 0.2, 0.12, d + 0.2, 'fir', { r: 0.05, outline: 0.03 });
  cover.position.z = (d + 0.2) / 2;
  const elastic = block(0.18, 0.14, d + 0.2, 'terracotta', { r: 0.05 });
  elastic.position.set(w / 2 - 0.5, 0.02, (d + 0.2) / 2);
  const h = hinge(0, 0.6, -d / 2 - 0.1, cover, elastic);
  h.rotation.x = -Math.asin(Math.min(0.95, (clearance + 0.3) / (d + 0.2)));
  g.add(h);
  return g;
}

/**
 * Page géante 6 × 5 tenue par une reliure le long de X à z = 0.
 * Fermée (`page-debout`) : dressée, elle barre le passage. Ouverte (`page-tournee`) : couchée vers +Z.
 */
export function createGiantPage(turned = false, w = 6, h = 5): THREE.Group {
  const g = group(turned ? 'page-tournee' : 'page-debout');
  const page = block(w, 0.12, h, 'cream', { r: 0.04, outline: 0.03 });
  page.position.z = h / 2;
  const lines = new THREE.Group();
  for (let z = 0.8; z < h - 0.4; z += 0.6) lines.add(at(line(w - 1, 0.05, 'terracotta'), 0.2, 0.13, z));
  const margin = at(line(h - 0.4, 0.08, 'terracotta'), -w / 2 + 0.8, 0.135, h / 2);
  margin.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  lines.add(margin);
  const curl = withOutline(mesh(new THREE.CylinderGeometry(0.2, 0.2, w, 10, 1, false, 0, Math.PI), decor('cream')), 0.02);
  curl.rotation.z = Math.PI / 2;
  curl.position.set(0, 0.2, h);
  const hg = hinge(0, 0.2, 0, page, lines, curl);
  hg.rotation.x = turned ? 0 : -Math.PI / 2 + 0.08;
  g.add(hg);
  // Reliure : spirale miel.
  for (let x = -w / 2 + 0.4; x < w / 2; x += 0.7) {
    const ring = withOutline(mesh(new THREE.TorusGeometry(0.25, 0.06, 6, 10), decor('honey')), 0.015);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x, 0.25, 0);
    g.add(ring);
  }
  return g;
}

/** Encrier renversé 2 × 2,5 couché vers +X, et sa tache d'encre sèche (≈ 5 × 3), terre cuite mate : le vide à sauter est fait par les blocs. */
export function createInkwell(spill = 5): THREE.Group {
  const g = group('encrier');
  const bottle = new THREE.Group();
  bottle.add(withOutline(mesh(new THREE.CylinderGeometry(1, 1.1, 2, 8), decor('cream')), 0.04));
  const neck = cyl(0.45, 0.6, 'cream', 0.03, 12);
  neck.position.y = 1;
  bottle.add(neck);
  const cork = cyl(0.42, 0.35, 'terracotta', 0.03, 12);
  cork.position.set(0, 1.9, 0);
  cork.rotation.z = 0.4;
  bottle.add(cork);
  const label = mesh(new THREE.CylinderGeometry(1.02, 1.08, 0.9, 8, 1, true), decor('honey'));
  bottle.add(label);
  bottle.rotation.z = -Math.PI / 2;
  bottle.position.set(-spill / 2 - 1.6, 1.05, 0);
  g.add(bottle);
  // Tache d'encre SÈCHE (retour du GD) : terre cuite mate, bord en croûte, pas un trou noir.
  const stain = mesh(new THREE.CircleGeometry(1, 28), decor('terracotta'));
  stain.rotation.x = -Math.PI / 2;
  stain.scale.set(spill / 2, (spill * 0.6) / 2, 1);
  stain.position.y = 0.02;
  stain.castShadow = false;
  g.add(stain);
  const crust = mesh(new THREE.TorusGeometry(1, 0.05, 4, 32), toon(COCOA));
  crust.rotation.x = -Math.PI / 2;
  crust.scale.set(spill / 2, (spill * 0.6) / 2, 1);
  crust.position.y = 0.03;
  g.add(crust);
  for (const [x, z, r] of [[spill * 0.55, 0.4, 0.3], [spill * 0.6, -0.6, 0.18], [-spill * 0.1, spill * 0.36, 0.22]] as const) {
    const drop = mesh(new THREE.CircleGeometry(r, 12), decor('terracotta'));
    drop.rotation.x = -Math.PI / 2;
    drop.position.set(x, 0.02, z);
    g.add(drop);
  }
  return g;
}

/**
 * Compas. Replié (`compas`) : debout, 5 m, jambes serrées. Déplié (`compas-escalier`) :
 * couché le long de X en rampe de 1,5 m de large qui monte de 0 à 2,9 m sur 7,2 m (22°), bas en -X.
 */
export function createCompass(unfolded = false): THREE.Group {
  const g = group(unfolded ? 'compas-escalier' : 'compas');
  if (!unfolded) {
    for (const s of [-1, 1]) {
      const leg = withOutline(mesh(new THREE.CylinderGeometry(0.15, 0.08, 4.4, 8), decor('cream')), 0.02);
      leg.position.set(s * 0.25, 2.2, 0);
      leg.rotation.z = s * 0.06;
      g.add(leg);
    }
    g.add(at(cyl(0.45, 0.5, 'terracotta', 0.03, 14), 0, 4.4, 0));
    g.add(at(cyl(0.12, 0.6, 'honey', 0.02, 8), 0, 4.9, 0));
    return g;
  }
  // Rampe lisse le long de X (bas en -X, haut en +X) qui suit la collision du niveau :
  // planche à dessus incliné, petites marches peintes, jambes du compas en limons.
  const L = 7.2;
  const H = 2.9;
  const W = 1.5;
  const slope = Math.atan2(H, L);
  const len = Math.hypot(L, H);
  const deck = new THREE.Group();
  deck.add(at(block(len, 0.3, W, 'honey', { r: 0.06, outline: 0.03 }), 0, -0.3, 0));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const tread = block(0.12, 0.04, W - 0.2, i % 2 ? 'terracotta' : 'cream', { r: 0.015 });
    tread.position.set(-len / 2 + (len / n) * (i + 0.5), 0, 0);
    deck.add(tread);
  }
  deck.rotation.z = slope;
  deck.position.y = H / 2; // dessus : y = 0 en -L/2, y = H en +L/2
  g.add(deck);
  // Socle sous le haut de la rampe, pour qu'elle ne flotte pas.
  g.add(at(block(0.6, H - 0.3, W, 'terracotta', { r: 0.06, outline: 0.03 }), L / 2 - 0.3, 0, 0));
  for (const z of [-W / 2 - 0.12, W / 2 + 0.12]) {
    const leg = withOutline(mesh(new THREE.CylinderGeometry(0.1, 0.1, len + 0.4, 8), decor('cream')), 0.02);
    leg.rotation.z = Math.PI / 2 + slope;
    leg.position.set(0, H / 2 + 0.1, z);
    g.add(leg);
  }
  g.add(at(cyl(0.45, 0.5, 'terracotta', 0.03, 14), L / 2 + 0.2, H, 0));
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 3 : le Tiroir du collège                                     */
/* ------------------------------------------------------------------ */

/** Classeur debout 5 × 4 × 1,5 (long le long de X), dos vers +Z avec étiquette ; ouvert : couverture rabattue vers +Z. */
export function createBinder(open = false): THREE.Group {
  const g = group(open ? 'classeur-ouvert' : 'classeur');
  const L = 5;
  const H = 4;
  const T = 1.5;
  g.add(at(block(L, H, 0.15, 'moss', { r: 0.05, outline: 0.03 }), 0, 0, -T / 2)); // plat arrière
  g.add(at(block(L - 0.3, H - 0.3, T - 0.4, 'cream', { r: 0.05 }), 0, 0, 0)); // feuilles
  const front = block(L, H, 0.15, 'moss', { r: 0.05, outline: 0.03 });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), decor('cream'));
  label.position.set(L / 2 - 1.3, H * 0.65, 0.08);
  const h = hinge(0, 0, T / 2, front, label);
  if (open) h.rotation.x = Math.PI / 2 - 0.05;
  g.add(h);
  // Dos et trou de préhension, côté est.
  g.add(at(block(0.3, H, T + 0.15, 'fir', { r: 0.08, outline: 0.03 }), L / 2, 0, 0));
  const ring = withOutline(mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 14), decor('cream')), 0.02);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(L / 2 + 0.16, H * 0.3, 0);
  g.add(ring);
  return g;
}

/** Boîte aux lettres de la classe 2 × 3 × 2 : boîte à chaussures debout, fente, petit drapeau miel ; ouverte : porte rabattue. */
export function createClassMailbox(open = false): THREE.Group {
  const g = group(open ? 'boite-aux-lettres-ouverte' : 'boite-aux-lettres');
  g.add(at(block(2, 3, 0.2, 'terracotta', { r: 0.06, outline: 0.03 }), 0, 0, -0.9));
  g.add(at(block(0.2, 3, 2, 'terracotta', { r: 0.06, outline: 0.03 }), -0.9, 0, 0));
  g.add(at(block(0.2, 3, 2, 'terracotta', { r: 0.06, outline: 0.03 }), 0.9, 0, 0));
  g.add(at(block(2.2, 0.25, 2.2, 'honey', { r: 0.08, outline: 0.03 }), 0, 3, 0)); // toit
  g.add(at(block(2, 0.15, 2, 'cream', { r: 0.04 }), 0, 0, 0)); // fond
  const door = block(1.8, 2.8, 0.15, 'terracotta', { r: 0.05, outline: 0.03 });
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.14), toon(COCOA));
  slot.position.set(0, 2.2, 0.08);
  const h = hinge(0, 0.1, 0.92, door, slot);
  if (open) h.rotation.x = Math.PI / 2 - 0.1;
  g.add(h);
  // Drapeau sur le côté est.
  g.add(at(cyl(0.06, 1.4, 'cream', 0.015, 6), 1.05, 2, 0.4));
  const flag = block(0.08, 0.5, 0.7, 'honey', { r: 0.03, outline: 0.02 });
  flag.position.set(1.05, open ? 2.9 : 2.2, 0.7);
  g.add(flag);
  return g;
}

/** Lampe de bureau articulée, socle Ø 3, abat-jour à 7 m (son dessus plat sert de plateforme). */
export function createDeskLamp(): THREE.Group {
  const g = group('lampe-bureau');
  g.add(cyl(1.5, 0.4, 'fir', 0.04, 24));
  const armA = withOutline(mesh(new THREE.CylinderGeometry(0.15, 0.15, 4, 8), decor('honey')), 0.02);
  armA.position.set(0.6, 2.2, 0);
  armA.rotation.z = -0.3;
  g.add(armA);
  const joint = withOutline(mesh(new THREE.SphereGeometry(0.3, 12, 8), decor('terracotta')), 0.02);
  joint.position.set(1.2, 4.1, 0);
  g.add(joint);
  const armB = withOutline(mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.2, 8), decor('honey')), 0.02);
  armB.position.set(-0.1, 5.3, 0);
  armB.rotation.z = 1.0;
  g.add(armB);
  // Abat-jour : cône tronqué penché, dessus plat à 7 m.
  const shade = withOutline(mesh(new THREE.CylinderGeometry(0.9, 1.7, 1.4, 20), decor('terracotta')), 0.04);
  shade.position.set(-1.4, 6.3, 0);
  g.add(shade);
  g.add(at(cyl(0.9, 0.1, 'honey', 0.02, 20), -1.4, 7.0, 0));
  const bulb = mesh(new THREE.SphereGeometry(0.45, 12, 8), decor('cream'));
  bulb.position.set(-1.4, 5.6, 0);
  g.add(bulb);
  return g;
}

/**
 * Agenda debout 1,5 × 6 × 4 (épaisseur le long de X), couverture terre cuite, élastique, signet ;
 * bouton à poser sur le dessus. Ouvert : couverture rabattue vers +X, dernière page visible.
 */
export function createPlanner(open = false): THREE.Group {
  const g = group(open ? 'agenda-ouvert' : 'agenda');
  const T = 1.5;
  const H = 6;
  const D = 4;
  g.add(at(block(T - 0.3, H - 0.3, D - 0.2, 'cream', { r: 0.05 }), 0, 0, 0)); // pages
  g.add(at(block(0.15, H, D, 'terracotta', { r: 0.05, outline: 0.03 }), -T / 2, 0, 0));
  g.add(at(block(T, H, 0.25, 'terracotta', { r: 0.06, outline: 0.03 }), 0, 0, -D / 2)); // dos
  const cover = block(0.15, H, D, 'terracotta', { r: 0.05, outline: 0.03 });
  cover.position.z = D / 2;
  const elastic = block(0.18, H + 0.02, 0.25, 'honey', { r: 0.05 });
  elastic.position.set(0.05, 0, D - 0.6);
  const h = hinge(T / 2, 0, -D / 2, cover, elastic);
  if (open) h.rotation.y = -Math.PI / 2 - 0.1;
  g.add(h);
  // Signet qui dépasse en bas.
  g.add(at(block(0.05, 0.9, 0.3, 'moss', { r: 0.02 }), 0, 0, 0.5));
  if (open) {
    // Dernière page : lignes terre cuite sur la tranche visible.
    for (let y = 1; y < H - 0.8; y += 0.6) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(D - 1, 0.05), decor('terracotta'));
      l.rotation.y = Math.PI / 2;
      l.position.set(T / 2 - 0.14, y, 0.1);
      g.add(l);
    }
  }
  return g;
}

/** Bonnet d'âne : cône crème à bande terre cuite et pompon miel (souvenir, ~1,5 m). */
export function createDunceCap(): THREE.Group {
  const g = group('bonnet-ane');
  const cone = withOutline(mesh(new THREE.ConeGeometry(0.6, 1.5, 16), decor('cream')), 0.03);
  cone.position.y = 0.75;
  g.add(cone);
  const band = mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.3, 16, 1, true), decor('terracotta'));
  band.position.y = 0.15;
  g.add(band);
  const pom = withOutline(mesh(new THREE.SphereGeometry(0.15, 10, 8), decor('honey')), 0.02);
  pom.position.y = 1.55;
  g.add(pom);
  return g;
}

export const BUREAU_MODELS: Record<string, () => THREE.Object3D> = {
  'bureau-interieur': () => createDeskInterior(),
  tiroir: () => createDrawer(),
  trousse: () => createPencilCase(false),
  'trousse-ouverte': () => createPencilCase(true),
  gomme: () => createEraser(),
  crayon: () => createPencil(),
  cahier: () => createOpenNotebook(),
  cartable: createSatchel,
  'pot-crayons': () => createPencilPot(),
  regle: () => createRuler(),
  'regle-debout': () => createRuler(8, 1.2, true),
  'boite-bons-points': () => createRewardBox(false),
  'boite-bons-points-ouverte': () => createRewardBox(true),
  carnet: () => createLiftedNotebook(),
  'page-debout': () => createGiantPage(false),
  'page-tournee': () => createGiantPage(true),
  encrier: () => createInkwell(),
  compas: () => createCompass(false),
  'compas-escalier': () => createCompass(true),
  classeur: () => createBinder(false),
  'classeur-ouvert': () => createBinder(true),
  'boite-aux-lettres': () => createClassMailbox(false),
  'boite-aux-lettres-ouverte': () => createClassMailbox(true),
  'lampe-bureau': createDeskLamp,
  agenda: () => createPlanner(false),
  'agenda-ouvert': () => createPlanner(true),
  'bonnet-ane': createDunceCap,
};
