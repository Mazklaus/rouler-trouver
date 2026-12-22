/**
 * Région « Établi » (les inventions, secrets de combinaison). Liste d'objets du Level Designer.
 * L'établi de la Bricoleuse : gros bois, outils doux (mousse, carton, ficelle), inventions inachevées.
 * Conventions : origine au centre, bas à y = 0, aucun collider.
 * Les objets qu'un déclencheur change existent en deux versions (clé simple = avant, suffixe = après).
 * Tout rebond garde la silhouette du tambour (createDrum), même habillé (parapluie).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDrum } from './jouets';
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
 * Établi 32 × 44 : plateau en grosses planches (crème et miel), parois de 5 m dont le panneau
 * à outils au nord (silhouettes d'outils peintes), entrée de 4 m au sud (+Z). Sol à y = 0.
 */
export function createWorkbenchInterior(width = 32, depth = 44, height = 5): THREE.Group {
  const g = group('etabli-interieur');
  // Plateau : planches le long de Z, une sur cinq miel (sol calme).
  const plank = 2;
  const n = Math.round(width / plank);
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + plank * (i + 0.5);
    g.add(at(block(plank - 0.06, 0.3, depth, i % 5 === 2 ? 'honey' : 'cream', { r: 0.05 }), x, -0.3, 0));
  }
  // Quelques taches et marques de travail : cercles de pot, trait de crayon.
  for (const [x, z, r] of [[-8, -10, 1.2], [9, 6, 0.9], [-3, 14, 0.7]] as const) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r, 28), decor('terracotta'));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.01, z);
    g.add(ring);
  }
  const t = 0.5;
  const wall = (len: number, h: number, key: PaletteKey = 'honey') => {
    const w = group('paroi');
    w.add(block(len, h, t, key, { r: 0.1, outline: 0.04 }));
    w.add(at(block(len + 0.1, 0.35, t + 0.15, 'terracotta', { r: 0.12, outline: 0.03 }), 0, h - 0.17, 0));
    return w;
  };
  // Panneau à outils (nord) : fond sapin, silhouettes d'outils crème.
  const north = wall(width, height, 'fir');
  for (let i = 0; i < 6; i++) {
    const x = -width / 2 + 3 + i * ((width - 6) / 5);
    const hook = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6), decor('honey'));
    hook.rotation.x = Math.PI / 2;
    hook.position.set(x, height - 1.1, t / 2 + 0.2);
    north.add(hook);
    const shape = new THREE.Mesh(i % 2 ? new THREE.PlaneGeometry(0.5, 2.4) : new THREE.CircleGeometry(0.8, 6), decor('cream'));
    shape.position.set(x, height - 2.4, t / 2 + 0.01);
    north.add(shape);
  }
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
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 1 : l'Atelier                                                */
/* ------------------------------------------------------------------ */

/** Étau 4 × 5 × 3 : deux mâchoires en bois, vis et manivelle ; dessus plat à 5 m (on s'y pose). */
export function createVise(): THREE.Group {
  const g = group('etau');
  g.add(block(4, 0.6, 3, 'fir', { r: 0.15, outline: 0.04 })); // socle
  g.add(at(block(1.4, 4.4, 2.6, 'terracotta', { r: 0.2, outline: 0.04 }), -0.9, 0.6, 0));
  g.add(at(block(1.2, 4.4, 2.6, 'terracotta', { r: 0.2, outline: 0.04 }), 1.1, 0.6, 0));
  g.add(at(block(1.6, 0.25, 2.8, 'honey', { r: 0.08, outline: 0.02 }), -0.9, 4.75, 0)); // patins
  g.add(at(block(1.4, 0.25, 2.8, 'honey', { r: 0.08, outline: 0.02 }), 1.1, 4.75, 0));
  const screw = withOutline(mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.4, 10), decor('cream')), 0.02);
  screw.rotation.z = Math.PI / 2;
  screw.position.set(1.6, 2.8, 0);
  g.add(screw);
  const crank = withOutline(mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), decor('honey')), 0.02);
  crank.position.set(3.3, 2.8, 0);
  crank.rotation.x = 0.5;
  g.add(crank);
  for (const s of [-1, 1]) {
    const knob = withOutline(mesh(new THREE.SphereGeometry(0.25, 10, 8), decor('terracotta')), 0.02);
    knob.position.set(3.3, 2.8 + s * Math.cos(0.5) * 1.1, s * -Math.sin(0.5) * 1.1);
    g.add(knob);
  }
  return g;
}

/** Tablier trop grand suspendu à une patère : tissu mousse à poche miel, bas à 1,4 m (cachette dessous). */
export function createHangingApron(clearance = 1.4): THREE.Group {
  const g = group('tablier');
  const top = clearance + 3.6;
  g.add(at(cyl(0.12, top + 0.4, 'honey', 0.02, 8), 0, 0, -0.6)); // pied de patère
  g.add(at(cyl(0.7, 0.2, 'fir', 0.03, 16), 0, 0, -0.6));
  const peg = withOutline(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8), decor('terracotta')), 0.02);
  peg.rotation.x = Math.PI / 2;
  peg.position.set(0, top, -0.2);
  g.add(peg);
  // Tablier : panneau souple, plus large en bas, légèrement bombé.
  const shape = new THREE.Shape();
  shape.moveTo(-0.9, 0);
  shape.lineTo(0.9, 0);
  shape.lineTo(1.6, -1.6);
  shape.quadraticCurveTo(1.7, -3.3, 1.3, -3.6);
  shape.lineTo(-1.3, -3.6);
  shape.quadraticCurveTo(-1.7, -3.3, -1.6, -1.6);
  shape.closePath();
  const cloth = withOutline(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), decor('moss')), 0.03);
  cloth.position.set(0, top, 0);
  g.add(cloth);
  g.add(at(block(1.6, 1, 0.12, 'honey', { r: 0.05, outline: 0.02 }), 0, top - 2.6, 0.22)); // poche
  const strap = withOutline(mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 16, Math.PI), decor('moss')), 0.015);
  strap.position.set(0, top - 0.05, 0.05);
  g.add(strap);
  return g;
}

/** Boîte à vis 4 × 2 × 3, couvercle à charnière au nord ; ouverte : couvercle dressé, vis rangées. */
export function createScrewBox(open = false): THREE.Group {
  const g = group(open ? 'boite-vis-ouverte' : 'boite-vis');
  g.add(block(4, 1.8, 3, 'terracotta', { r: 0.12, outline: 0.03 }));
  // Petit tiroir à vis en façade.
  g.add(at(block(1.6, 0.6, 0.2, 'honey', { r: 0.06, outline: 0.02 }), 0, 0.4, 1.55));
  g.add(at(cyl(0.12, 0.2, 'cream', 0.02, 8), 0, 0.7, 1.65)).rotation.x = Math.PI / 2;
  const lid = block(4.15, 0.25, 3.15, 'honey', { r: 0.1, outline: 0.03 });
  lid.position.z = 3.15 / 2;
  const h = hinge(0, 1.8, -1.55, lid);
  if (open) {
    h.rotation.x = -1.55;
    for (let i = 0; i < 6; i++) {
      const screw = cyl(0.12, 0.6, 'cream', 0.015, 6);
      screw.position.set(-1.4 + (i % 3) * 1.4, 1.2, -0.6 + Math.floor(i / 3) * 1.1);
      g.add(screw);
      g.add(at(cyl(0.22, 0.1, 'cream', 0.015, 10), screw.position.x, 1.8, screw.position.z));
    }
  }
  g.add(h);
  return g;
}

/** Marteau en mousse : debout (manche vertical, 5 m) avant ; `marteau-pont` couché le long de X, tête au +X, couchée en travers. */
export function createFoamHammer(fallen = false): THREE.Group {
  const g = group(fallen ? 'marteau-pont' : 'marteau');
  const inner = new THREE.Group();
  inner.add(at(block(0.7, 4, 0.7, 'honey', { r: 0.3, outline: 0.03 }), 0, 0, 0)); // manche
  inner.add(at(block(0.9, 0.5, 0.9, 'fir', { r: 0.2, outline: 0.03 }), 0, 0.2, 0)); // bague
  const head = withOutline(mesh(new THREE.CapsuleGeometry(0.8, 1.8, 6, 16), decor('terracotta')), 0.04);
  head.rotation.z = Math.PI / 2;
  head.position.y = 4.6;
  inner.add(head);
  if (fallen) {
    inner.rotation.z = -Math.PI / 2;
    inner.position.set(-2.4, 0.8, 0);
    // Tête couchée à plat, en travers (le long de Z), posée au sol comme le manche : elle ne se dresse pas.
    head.rotation.set(Math.PI / 2, 0, 0);
  }
  g.add(inner);
  return g;
}

/** Pot de colle sèche Ø 1,6 × 1,8, couché (prêt à rouler) : verre crème, étiquette miel, coulure figée. */
export function createGluePot(): THREE.Group {
  const g = group('pot-colle');
  const inner = new THREE.Group();
  inner.add(cyl(0.8, 1.4, 'cream', 0.03, 18));
  inner.add(at(cyl(0.82, 0.6, 'honey', 0, 18), 0, 0.4, 0));
  inner.add(at(cyl(0.6, 0.4, 'terracotta', 0.03, 18), 0, 1.4, 0));
  const drip = withOutline(mesh(new THREE.CapsuleGeometry(0.15, 0.6, 4, 8), decor('cream')), 0.02);
  drip.position.set(0.62, 1.25, 0);
  inner.add(drip);
  inner.rotation.z = Math.PI / 2;
  inner.position.set(0.9, 0.8, 0);
  g.add(inner);
  return g;
}

/**
 * Planche basculante 6 × 2 sur un rondin, le long de X. À plat avant (`planche`),
 * inclinée vers +X après le levier (`planche-inclinee`, 15°).
 */
export function createSeesawPlank(tilted = false, length = 6): THREE.Group {
  const g = group(tilted ? 'planche-inclinee' : 'planche');
  const log = withOutline(mesh(new THREE.CylinderGeometry(0.4, 0.4, 2.2, 12), decor('terracotta')), 0.03);
  log.rotation.x = Math.PI / 2;
  log.position.y = 0.4;
  g.add(log);
  const board = new THREE.Group();
  board.add(block(length, 0.25, 2, 'honey', { r: 0.06, outline: 0.03 }));
  for (const x of [-length / 3, 0, length / 3]) {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.8), decor('terracotta'));
    v.rotation.x = -Math.PI / 2;
    v.position.set(x, 0.26, 0);
    board.add(v);
  }
  board.position.y = 0.8;
  if (tilted) board.rotation.z = -0.26;
  g.add(board);
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 2 : les Inventions                                           */
/* ------------------------------------------------------------------ */

/** Fusée en carton qui n'a jamais volé : tube crème, nez terre cuite, ailerons mousse, hublot miel. 6 m. */
export function createRocket(): THREE.Group {
  const g = group('fusee');
  for (let i = 0; i < 3; i++) {
    const fin = block(0.2, 1.8, 1.2, 'moss', { r: 0.08, outline: 0.03 });
    const a = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0);
    fin.rotation.y = -a;
    g.add(fin);
  }
  g.add(at(cyl(0.9, 4, 'cream', 0.04, 18), 0, 0.3, 0));
  const nose = withOutline(mesh(new THREE.ConeGeometry(0.9, 1.7, 18), decor('terracotta')), 0.04);
  nose.position.y = 4.3 + 0.85;
  g.add(nose);
  const port = withOutline(mesh(new THREE.CircleGeometry(0.35, 16), decor('honey')), 0.03);
  port.position.set(0, 3.2, 0.91);
  g.add(port);
  // Bandes de scotch terre cuite.
  for (const y of [1.2, 2.4]) {
    const tape = mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.2, 18, 1, true), decor('terracotta'));
    tape.position.y = y;
    g.add(tape);
  }
  return g;
}

/** Rampe à charnière 6 × 2, charnière à -X : couchée (`rampe`) puis dressée à 25° (`rampe-dressee`). */
export function createHingedRamp(raised = false, length = 6): THREE.Group {
  const g = group(raised ? 'rampe-dressee' : 'rampe');
  const board = block(length, 0.25, 2, 'honey', { r: 0.06, outline: 0.03 });
  board.position.x = length / 2;
  const h = hinge(-length / 2, 0, 0, board);
  for (let x = 0.6; x < length; x += 1) h.add(at(block(0.2, 0.12, 1.8, 'terracotta', { r: 0.04 }), x, 0.25, 0)); // tasseaux
  if (raised) {
    h.rotation.z = 0.44;
    g.add(at(block(0.4, Math.sin(0.44) * length - 0.2, 1.6, 'fir', { r: 0.08, outline: 0.03 }), length / 2 - 0.4, 0, 0)); // béquille
  }
  g.add(h);
  // Charnière : deux anneaux crème.
  for (const z of [-0.6, 0.6]) {
    const ring = withOutline(mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 10), decor('cream')), 0.015);
    ring.position.set(-length / 2, 0.15, z);
    g.add(ring);
  }
  return g;
}

/**
 * Parapluie retourné : coupole à quartiers miel et terre cuite autour d'un tambour (le rebond
 * reste lisible), manche en crosse. Ø 4, dessus du tambour à 1,1 m.
 */
export function createUpturnedUmbrella(): THREE.Group {
  const g = group('parapluie');
  const canopy = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const seg = mesh(new THREE.SphereGeometry(2, 6, 6, (i / 8) * Math.PI * 2, Math.PI / 4, Math.PI / 2, Math.PI / 3.2), decor(i % 2 ? 'honey' : 'terracotta'));
    (seg.material as THREE.Material).side = THREE.DoubleSide;
    canopy.add(seg);
  }
  canopy.position.y = 2.2;
  g.add(canopy);
  const drum = createDrum(2.2, 0.5);
  drum.position.y = 1.0; // le tambour dépasse de la coupole : cordage visible
  g.add(drum);
  // Manche en crosse qui sort sur le côté.
  const shaft = withOutline(mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8), decor('fir')), 0.02);
  shaft.rotation.z = 1.1;
  shaft.position.set(2.2, 0.9, 0);
  g.add(shaft);
  const crook = withOutline(mesh(new THREE.TorusGeometry(0.35, 0.1, 6, 12, Math.PI), decor('fir')), 0.02);
  crook.position.set(3.25, 1.4, 0);
  g.add(crook);
  return g;
}

/** Réveil qui chante faux Ø 3 : cadran crème, cloches miel, pieds terre cuite ; deux boutons-poussoirs dessus. */
export function createAlarmClock(): THREE.Group {
  const g = group('reveil');
  for (const s of [-1, 1]) {
    const foot = withOutline(mesh(new THREE.SphereGeometry(0.3, 10, 8), decor('terracotta')), 0.02);
    foot.position.set(s * 0.9, 0.25, 0);
    g.add(foot);
  }
  const body = withOutline(mesh(new THREE.CylinderGeometry(1.5, 1.5, 1, 28), decor('terracotta')), 0.04);
  body.rotation.x = Math.PI / 2;
  body.position.y = 2;
  g.add(body);
  const face = mesh(new THREE.CircleGeometry(1.3, 28), decor('cream'));
  face.position.set(0, 2, 0.51);
  g.add(face);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.CircleGeometry(i % 3 ? 0.05 : 0.1, 6), toon(COCOA));
    tick.position.set(Math.cos(a) * 1.1, 2 + Math.sin(a) * 1.1, 0.52);
    g.add(tick);
  }
  for (const [len, rot] of [[0.9, 0.4], [0.6, 2.2]] as const) {
    const hand = new THREE.Mesh(new THREE.PlaneGeometry(0.08, len), toon(COCOA));
    hand.geometry.translate(0, len / 2, 0);
    hand.position.set(0, 2, 0.53);
    hand.rotation.z = rot;
    g.add(hand);
  }
  for (const s of [-1, 1]) {
    const bell = withOutline(mesh(new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), decor('honey')), 0.03);
    bell.position.set(s * 0.9, 3.3, 0);
    bell.rotation.z = -s * 0.5;
    g.add(bell);
  }
  return g;
}

/** Roue carrée 2,5 × 2,5 × 1 posée sur une face : bois terre cuite, moyeu miel, rayons. Sert de marche. */
export function createSquareWheel(size = 2.5): THREE.Group {
  const g = group('roue-carree');
  g.add(block(size, size, 1, 'terracotta', { r: 0.3, outline: 0.04 }));
  for (const z of [-0.52, 0.52]) {
    const hub = withOutline(mesh(new THREE.CircleGeometry(0.4, 16), decor('honey')), 0.02);
    hub.position.set(0, size / 2, z);
    if (z < 0) hub.rotation.y = Math.PI;
    g.add(hub);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.12, size * 0.7), decor('cream'));
      spoke.position.set(0, size / 2, z + Math.sign(z) * 0.005);
      spoke.rotation.z = (i * Math.PI) / 4;
      if (z < 0) spoke.rotation.y = Math.PI;
      g.add(spoke);
    }
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin 3 : la Maquette                                              */
/* ------------------------------------------------------------------ */

/** Boîte à outils 5 × 2 × 3 posée sur quatre cales : 1,4 m de jour dessous (cachette). */
export function createToolbox(clearance = 1.4): THREE.Group {
  const g = group('boite-outils');
  for (const x of [-2, 2]) for (const z of [-1, 1]) g.add(at(block(0.6, clearance, 0.6, 'fir', { r: 0.1, outline: 0.02 }), x, 0, z));
  g.add(at(block(5, 2, 3, 'terracotta', { r: 0.15, outline: 0.04 }), 0, clearance, 0));
  g.add(at(block(5.1, 0.3, 3.1, 'honey', { r: 0.1, outline: 0.03 }), 0, clearance + 2, 0));
  const handle = withOutline(mesh(new THREE.TorusGeometry(0.9, 0.12, 6, 16, Math.PI), decor('fir')), 0.02);
  handle.position.y = clearance + 2.3;
  g.add(handle);
  for (const x of [-1.6, 1.6]) g.add(at(block(0.5, 0.5, 0.15, 'cream', { r: 0.06, outline: 0.02 }), x, clearance + 1.6, 1.55));
  return g;
}

/** Cadre photo 3 × 4 posé debout sur son chevalet, photo crème avec deux silhouettes mousse. */
export function createPhotoFrame(): THREE.Group {
  const g = group('cadre-photo');
  const inner = new THREE.Group();
  inner.add(block(3, 4, 0.3, 'honey', { r: 0.15, outline: 0.04 }));
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.2), decor('cream'));
  photo.position.set(0, 2, 0.16);
  inner.add(photo);
  for (const [x, r] of [[-0.45, 0.35], [0.45, 0.25]] as const) {
    const head = mesh(new THREE.CircleGeometry(r, 16), decor('moss'));
    head.position.set(x, 2.5, 0.17);
    const body = mesh(new THREE.CircleGeometry(r * 1.6, 16, 0, Math.PI), decor('moss'));
    body.position.set(x, 1.2, 0.17);
    inner.add(head, body);
  }
  inner.rotation.x = -0.15;
  g.add(inner);
  const stand = block(0.4, 3.2, 0.2, 'honey', { r: 0.06, outline: 0.02 });
  stand.position.set(0, 0, -0.9);
  stand.rotation.x = 0.35;
  g.add(stand);
  return g;
}

/**
 * Petite maquette du grenier (but du dernier secret) 3 × 2,5 × 3 : socle miel, toit en carton,
 * lucarne, minuscules meubles-régions. La pelote est miel : le rose reste réservé à Bouli.
 */
export function createAtticModel(): THREE.Group {
  const g = group('maquette-grenier');
  g.add(block(3, 0.3, 3, 'honey', { r: 0.08, outline: 0.03 })); // socle
  // Toit à deux pans en carton, ouvert sur le devant.
  for (const s of [-1, 1]) {
    const pan = block(1.9, 0.12, 3, 'terracotta', { r: 0.04, outline: 0.03 });
    pan.position.set(s * 0.72, 1.0, 0);
    pan.rotation.z = -s * 0.75;
    g.add(pan);
  }
  g.add(at(block(3, 1.9, 0.15, 'cream', { r: 0.04, outline: 0.02 }), 0, 0.3, -1.45)); // pignon arrière
  const window_ = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), decor('honey'));
  window_.position.set(0, 1.4, -1.37);
  g.add(window_);
  g.add(at(block(0.6, 0.4, 0.4, 'terracotta', { r: 0.06, outline: 0.015 }), -0.6, 0.3, 0.3)); // malle
  g.add(at(block(0.5, 0.6, 0.4, 'lake', { r: 0.06, outline: 0.015 }), 0.7, 0.3, -0.2)); // boîte à jouets
  g.add(at(block(0.6, 0.45, 0.4, 'fir', { r: 0.06, outline: 0.015 }), 0.2, 0.3, -0.8)); // bureau
  const ball = withOutline(mesh(new THREE.SphereGeometry(0.15, 10, 8), decor('honey')), 0.015);
  ball.position.set(0, 0.45, 0.9);
  g.add(ball);
  return g;
}

export const ETABLI_MODELS: Record<string, () => THREE.Object3D> = {
  'etabli-interieur': () => createWorkbenchInterior(40, 56),
  etau: createVise,
  tablier: () => createHangingApron(),
  'boite-vis': () => createScrewBox(false),
  'boite-vis-ouverte': () => createScrewBox(true),
  marteau: () => createFoamHammer(false),
  'marteau-pont': () => createFoamHammer(true),
  'pot-colle': createGluePot,
  planche: () => createSeesawPlank(false),
  'planche-inclinee': () => createSeesawPlank(true),
  fusee: createRocket,
  rampe: () => createHingedRamp(false),
  'rampe-dressee': () => createHingedRamp(true),
  parapluie: createUpturnedUmbrella,
  reveil: createAlarmClock,
  'roue-carree': () => createSquareWheel(),
  'boite-outils': () => createToolbox(),
  'cadre-photo': createPhotoFrame,
  'maquette-grenier': createAtticModel,
};
