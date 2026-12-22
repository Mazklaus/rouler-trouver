/**
 * Région « Boîte à jouets » (jeux, secrets de rebond). Liste d'objets du Level Designer.
 * Boîte en carton peint, jouets en bois et en tissu. Le tambour est LE signe du rebond.
 * Conventions : origine au centre, bas à y = 0, aucun collider, tailles par défaut = liste.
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

/* ------------------------------------------------------------------ */
/* Enveloppe                                                           */
/* ------------------------------------------------------------------ */

/** Boîte à jouets en carton peint 32 × 50, parois de 5 m, entrée de 4 m au sud (+Z). Sol à y = 0. */
export function createToyBoxInterior(width = 32, depth = 50, height = 5): THREE.Group {
  const g = group('jouets-interieur');
  // Fond de boîte : carton crème, grandes étoiles peintes en miel.
  g.add(at(block(width, 0.3, depth, 'cream', { r: 0.05 }), 0, -0.3, 0));
  for (let i = 0; i < 14; i++) {
    const x = ((i * 7.3) % (width - 4)) - width / 2 + 2;
    const z = ((i * 11.7) % (depth - 4)) - depth / 2 + 2;
    const star = mesh(new THREE.CircleGeometry(0.7, 5), decor('honey'));
    star.rotation.set(-Math.PI / 2, 0, i);
    star.position.set(x, 0.01, z);
    star.castShadow = false;
    g.add(star);
  }
  const t = 0.35;
  const wall = (len: number, h: number) => {
    const w = group('paroi');
    w.add(block(len, h, t, 'lake', { r: 0.08, outline: 0.04 }));
    w.add(at(block(len + 0.1, 0.3, t + 0.1, 'honey', { r: 0.1, outline: 0.03 }), 0, h - 0.15, 0)); // bord renforcé
    for (let x = -len / 2 + 1.5; x < len / 2 - 1; x += 3) {
      const dot = mesh(new THREE.CircleGeometry(0.4, 12), decor('cream'));
      dot.position.set(x, h * 0.55, t / 2 + 0.01);
      w.add(dot);
    }
    return w;
  };
  const north = wall(width, height);
  north.position.z = -depth / 2 - t / 2;
  const north2 = wall(width, height);
  north2.rotation.y = Math.PI;
  north2.position.z = -depth / 2 - t / 2;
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
/* Le tambour : signe du rebond                                        */
/* ------------------------------------------------------------------ */

/**
 * Tambour Ø 2 × 0,5 : fût terre cuite, peau crème, cercles miel, cordage en zigzag.
 * Silhouette réservée au rebond : ne pas l'utiliser en simple décor.
 */
export function createDrum(diameter = 2, height = 0.5): THREE.Group {
  const g = group('tambour');
  const r = diameter / 2;
  g.add(cyl(r * 0.96, height, 'terracotta', 0.03, 24));
  const skin = mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.03, 24), decor('cream'));
  skin.position.y = height + 0.005;
  g.add(skin);
  for (const y of [0.05, height - 0.04]) {
    const hoop = withOutline(mesh(new THREE.TorusGeometry(r, 0.07, 6, 28), decor('honey')), 0.02);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    g.add(hoop);
  }
  // Cordage en zigzag : signe distinctif, lisible de loin.
  const n = 10;
  const cord = toon(COCOA);
  for (let i = 0; i < n * 2; i++) {
    const a0 = (i / (n * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (n * 2)) * Math.PI * 2;
    const y0 = i % 2 === 0 ? 0.08 : height - 0.08;
    const y1 = i % 2 === 0 ? height - 0.08 : 0.08;
    const p0 = new THREE.Vector3(Math.cos(a0) * r * 1.0, y0, Math.sin(a0) * r * 1.0);
    const p1 = new THREE.Vector3(Math.cos(a1) * r * 1.0, y1, Math.sin(a1) * r * 1.0);
    const len = p0.distanceTo(p1);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 5), cord);
    seg.position.copy(p0).add(p1).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    g.add(seg);
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin du Club                                                      */
/* ------------------------------------------------------------------ */

/** Pot de billes renversé 2 × 1,5 × 2 : bocal couché (ouverture vers +X), billes répandues. */
export function createMarbleJar(): THREE.Group {
  const g = group('pot-billes');
  const jar = withOutline(mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.8, 18, 1, true), decor('lake')), 0.03);
  (jar.material as THREE.Material).side = THREE.DoubleSide;
  jar.rotation.z = Math.PI / 2;
  jar.position.set(-0.1, 0.75, 0);
  const bottom = mesh(new THREE.CircleGeometry(0.75, 18), decor('lake'));
  bottom.rotation.y = -Math.PI / 2;
  bottom.position.set(-1.0, 0.75, 0);
  const lid = withOutline(mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 18), decor('terracotta')), 0.03);
  lid.position.set(1.1, 0.1, 0.5);
  g.add(jar, bottom, lid);
  const keys: PaletteKey[] = ['terracotta', 'moss', 'honey', 'fir', 'cream'];
  for (let i = 0; i < 9; i++) {
    const m = mesh(new THREE.SphereGeometry(0.16, 10, 8), decor(keys[i % keys.length]));
    m.position.set(-0.4 + (i % 3) * 0.35 + (i > 5 ? 0.9 : 0), 0.16, -0.5 + Math.floor(i / 3) * 0.45);
    g.add(m);
  }
  return g;
}

/** Cabane du club 4 × 4 × 4 : planches de jouet, porte, toit plat à 4 m avec rambarde et fanion. */
export function createClubHut(size = 4): THREE.Group {
  const g = group('cabane-club');
  const h = size - 0.3;
  g.add(block(size, h, size, 'honey', { r: 0.1, outline: 0.04 }));
  for (let y = 0.6; y < h; y += 0.7) g.add(at(block(size + 0.04, 0.06, size + 0.04, 'terracotta', { r: 0.02 }), 0, y, 0));
  g.add(at(block(1.2, 1.8, 0.1, 'fir', { r: 0.1 }), 0, 0, size / 2 + 0.02));
  g.add(at(block(0.9, 0.9, 0.1, 'cream', { r: 0.08 }), 1.1, 2.0, size / 2 + 0.02)); // fenêtre
  g.add(at(block(size + 0.4, 0.3, size + 0.4, 'terracotta', { r: 0.1, outline: 0.04 }), 0, h, 0)); // toit plat
  for (const [x, z, w, d] of [[0, size / 2 + 0.1, size + 0.4, 0.1], [0, -size / 2 - 0.1, size + 0.4, 0.1], [size / 2 + 0.1, 0, 0.1, size + 0.4], [-size / 2 - 0.1, 0, 0.1, size + 0.4]] as Array<[number, number, number, number]>) {
    g.add(at(block(w, 0.35, d, 'fir', { r: 0.03 }), x, size, z)); // rambarde basse
  }
  const pole = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), decor('fir'));
  pole.position.set(-size / 2 + 0.3, size + 0.7, -size / 2 + 0.3);
  const flag = mesh(new THREE.ConeGeometry(0.35, 0.8, 3), decor('moss'));
  flag.rotation.z = -Math.PI / 2;
  flag.position.set(-size / 2 + 0.7, size + 1.2, -size / 2 + 0.3);
  g.add(pole, flag);
  return g;
}

/** Circuit de voitures : piste 6 × 2 à plat le long de X (le niveau l'incline), lèvre au bout (+X). */
export function createCarTrack(length = 6, width = 2): THREE.Group {
  const g = group('circuit');
  g.add(block(length, 0.15, width, 'fir', { r: 0.05, outline: 0.02 }));
  for (const z of [-width / 2 + 0.1, width / 2 - 0.1]) g.add(at(block(length, 0.25, 0.12, 'terracotta', { r: 0.05 }), 0, 0.1, z));
  for (let x = -length / 2 + 0.4; x < length / 2 - 0.3; x += 0.9) g.add(at(block(0.45, 0.02, 0.1, 'cream', { r: 0.01 }), x, 0.15, 0));
  const lip = block(0.5, 0.4, width, 'terracotta', { r: 0.12, outline: 0.03 });
  lip.position.set(length / 2 - 0.25, 0.05, 0);
  lip.rotation.z = 0.5;
  g.add(lip);
  // Petite voiture garée au départ.
  const car = block(0.8, 0.35, 0.45, 'moss', { r: 0.12, outline: 0.02 });
  car.position.set(-length / 2 + 0.6, 0.17, 0.4);
  g.add(car);
  return g;
}

/** Boîte de jeu debout 4 × 5 × 3 : couvercle imprimé en damier, dessus à 5 m. */
export function createBoardGameBox(w = 4, h = 5, d = 3): THREE.Group {
  const g = group('boite-jeu');
  g.add(block(w, h, d, 'lake', { r: 0.08, outline: 0.04 }));
  g.add(at(block(w + 0.08, h * 0.25, d + 0.08, 'honey', { r: 0.08, outline: 0.03 }), 0, h * 0.75, 0)); // couvercle
  const n = 4;
  const c = Math.min(w, h * 0.6) / (n + 1);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i + j) % 2) continue;
      const sq = mesh(new THREE.PlaneGeometry(c, c), decor('cream'));
      sq.position.set(-((n - 1) * c) / 2 + i * c, h * 0.1 + c / 2 + j * c, d / 2 + 0.01);
      g.add(sq);
    }
  }
  // Dés posés dessus.
  const die = block(0.6, 0.6, 0.6, 'cream', { r: 0.12, outline: 0.02 });
  die.position.set(1.0, h + 0.04, 0.3);
  die.rotation.y = 0.4;
  g.add(die);
  return g;
}

/** Lit de poupée 3 × 1,8 × 2 : sommier à 1,4 m (on roule dessous), matelas, oreiller, couverture. */
export function createDollBed(w = 3, d = 2, clearance = 1.4): THREE.Group {
  const g = group('lit-poupee');
  for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) for (const z of [-d / 2 + 0.15, d / 2 - 0.15]) {
    g.add(at(block(0.25, clearance + 0.2, 0.25, 'honey', { r: 0.08, outline: 0.02 }), x, 0, z));
  }
  g.add(at(block(0.2, 1.0, d, 'honey', { r: 0.08, outline: 0.03 }), -w / 2 + 0.1, clearance, 0)); // tête de lit
  g.add(at(block(w, 0.15, d, 'terracotta', { r: 0.05, outline: 0.02 }), 0, clearance, 0));
  g.add(at(block(w - 0.3, 0.25, d - 0.1, 'cream', { r: 0.1 }), 0.05, clearance + 0.15, 0));
  g.add(at(block(0.6, 0.2, d * 0.6, 'cream', { r: 0.1, outline: 0.02 }), -w / 2 + 0.6, clearance + 0.4, 0));
  g.add(at(block(w * 0.55, 0.12, d + 0.1, 'moss', { r: 0.06, outline: 0.02 }), w * 0.18, clearance + 0.38, 0));
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin des Mercredis                                                */
/* ------------------------------------------------------------------ */

/** Cube de jeu de 2 m (empilable pour la tour) : faces de couleurs, motif en relief. */
export function createToyCube(size = 2, variant = 0): THREE.Group {
  const g = group('cube');
  const keys: PaletteKey[] = ['terracotta', 'lake', 'moss', 'honey'];
  g.add(block(size, size, size, keys[variant % keys.length], { r: 0.15, outline: 0.04 }));
  const motif = keys[(variant + 2) % keys.length];
  // Une forme simple en relief sur chaque face latérale.
  for (let f = 0; f < 4; f++) {
    const shape = f % 2 === 0 ? new THREE.CircleGeometry(size * 0.28, 16) : new THREE.CircleGeometry(size * 0.3, 3);
    const m = mesh(shape, decor(motif));
    const a = (f * Math.PI) / 2;
    m.position.set(Math.sin(a) * (size / 2 + 0.01), size / 2, Math.cos(a) * (size / 2 + 0.01));
    m.rotation.y = a;
    g.add(m);
  }
  return g;
}

/** Cabane en coussins 4 × 2,5 × 4 : coussins en cercle, couverture tendue dessus, entrée au sud. */
export function createPillowFort(w = 4, h = 2.5, d = 4): THREE.Group {
  const g = group('cabane-coussins');
  const keys: PaletteKey[] = ['moss', 'terracotta', 'lake', 'honey', 'cream'];
  const spots: Array<[number, number, number]> = [[-w / 2 + 0.5, -d / 2 + 0.5, 0], [0, -d / 2 + 0.4, 0], [w / 2 - 0.5, -d / 2 + 0.5, 0], [-w / 2 + 0.4, 0, Math.PI / 2], [w / 2 - 0.4, 0, Math.PI / 2], [-w / 2 + 0.5, d / 2 - 0.5, 0], [w / 2 - 0.5, d / 2 - 0.5, 0]];
  spots.forEach(([x, z, ry], i) => {
    const c = block(1.4, h * 0.65, 0.8, keys[i % keys.length], { r: 0.35, outline: 0.03 });
    c.position.set(x, 0, z);
    c.rotation.y = ry;
    g.add(c);
  });
  const sheet = block(w + 0.4, 0.12, d + 0.4, 'cream', { r: 0.05, outline: 0.03 });
  sheet.position.y = h * 0.65;
  g.add(sheet);
  const tent = mesh(new THREE.ConeGeometry(Math.min(w, d) * 0.5, h * 0.35, 4), decor('cream'));
  tent.rotation.y = Math.PI / 4;
  tent.position.y = h * 0.65 + h * 0.175;
  g.add(withOutline(tent, 0.03));
  return g;
}

/** Marelle : 8 cases de 1,5 m peintes au sol, le long de -Z, numérotées par des points. */
export function createHopscotch(cell = 1.5, cells = 8): THREE.Group {
  const g = group('marelle');
  const line = toon(COCOA);
  for (let i = 0; i < cells; i++) {
    const z = -i * cell;
    const sq = mesh(new THREE.PlaneGeometry(cell - 0.12, cell - 0.12), decor(i % 2 ? 'honey' : 'cream'));
    sq.rotation.x = -Math.PI / 2;
    sq.position.set(0, 0.015, z);
    sq.castShadow = false;
    g.add(sq);
    const frame = new THREE.Mesh(new THREE.RingGeometry(cell * 0.66, cell * 0.7, 4, 1), line);
    frame.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    frame.position.set(0, 0.02, z);
    g.add(frame);
    for (let k = 0; k <= i; k++) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), line);
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(-0.45 + (k % 4) * 0.3, 0.025, z - 0.45 + Math.floor(k / 4) * 0.25);
      g.add(dot);
    }
  }
  return g;
}

/** Étagère 6 × 6 × 1,5 (2 planches), cerf-volant posé en haut. Plateau du haut à 6 m. */
export function createShelfKite(w = 6, h = 6, d = 1.5): THREE.Group {
  const g = group('etagere');
  for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) g.add(at(block(0.3, h, d, 'honey', { r: 0.06, outline: 0.03 }), x, 0, 0));
  for (const y of [h * 0.45, h - 0.25]) g.add(at(block(w, 0.25, d, 'honey', { r: 0.06, outline: 0.03 }), 0, y, 0));
  g.add(at(block(w, 0.3, 0.15, 'terracotta', { r: 0.04 }), 0, 0, -d / 2 + 0.08)); // plinthe arrière
  // Cerf-volant adossé au fond du plateau du haut : silhouette de cerf-volant (pointe basse allongée),
  // croisillon cacao et longue queue à nœuds qui pend devant l'étagère, pour ne pas ressembler à une gemme.
  const kiteShape = new THREE.Shape();
  kiteShape.moveTo(0, 0.7);
  kiteShape.lineTo(0.65, 0.15);
  kiteShape.lineTo(0, -1.2);
  kiteShape.lineTo(-0.65, 0.15);
  kiteShape.closePath();
  const kiteGeo = new THREE.ExtrudeGeometry(kiteShape, { depth: 0.06, bevelEnabled: false });
  const kite = new THREE.Group();
  kite.add(withOutline(mesh(kiteGeo, decor('terracotta')), 0.03));
  const spar = (len: number, y: number, rz: number) => {
    const sp = mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 5), toon(COCOA));
    sp.rotation.z = rz;
    sp.position.set(0, y, 0.09);
    kite.add(sp);
  };
  spar(1.9, -0.25, 0);
  spar(1.3, 0.15, Math.PI / 2);
  const tilt = 0.3;
  kite.rotation.x = -tilt;
  kite.position.set(-1.2, h + 1.2 * Math.cos(tilt), -d / 2 + 0.25);
  g.add(kite);
  // Queue : ficelle qui passe par-dessus le bord avant et pend le long de l'étagère, nœuds alternés.
  const tailX = -1.2;
  const tail = mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 4), toon(COCOA));
  tail.position.set(tailX, h - 1.0, d / 2 + 0.08);
  g.add(tail);
  for (let i = 0; i < 4; i++) {
    const bow = mesh(new THREE.ConeGeometry(0.14, 0.28, 3), decor(i % 2 ? 'lake' : 'honey'));
    bow.rotation.z = Math.PI / 2;
    bow.position.set(tailX, h - 0.1 - 0.55 * i, d / 2 + 0.1);
    g.add(bow);
  }
  // Livres et toupie sur l'étagère du milieu.
  for (let i = 0; i < 5; i++) g.add(at(block(0.3, 1.0 + (i % 3) * 0.2, d * 0.7, (['lake', 'moss', 'terracotta', 'cream', 'fir'] as PaletteKey[])[i], { r: 0.04, outline: 0.015 }), 1.0 + i * 0.33, h * 0.45 + 0.25, 0));
  return g;
}

/* ------------------------------------------------------------------ */
/* Recoin de Lucien                                                    */
/* ------------------------------------------------------------------ */

/** Camion à benne 4 × 2 × 2, avance vers +X, benne relevée vers l'arrière. */
export function createDumpTruck(): THREE.Group {
  const g = group('camion-benne');
  g.add(at(block(4, 0.4, 1.6, 'fir', { r: 0.1, outline: 0.03 }), 0, 0.45, 0)); // châssis
  g.add(at(block(1.2, 1.1, 1.7, 'terracotta', { r: 0.2, outline: 0.03 }), 1.3, 0.85, 0)); // cabine
  g.add(at(block(0.9, 0.45, 0.06, 'cream', { r: 0.05 }), 1.35, 1.35, 0.86)); // vitre
  const bed = block(2.4, 0.9, 1.8, 'honey', { r: 0.1, outline: 0.03 });
  bed.geometry.translate(1.2, 0, 0);
  bed.position.set(-1.9, 0.85, 0);
  bed.rotation.z = 0.35;
  g.add(bed);
  for (const x of [-1.3, 1.3]) for (const z of [-0.85, 0.85]) {
    const w = withOutline(mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14), decor('fir')), 0.025);
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 0.45, z);
    const hub = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 8), decor('cream'));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, 0.45, z);
    g.add(w, hub);
  }
  return g;
}

/** Carton de déménagement (2 à 3 m, empilable) : adhésif, flèche « haut » et étiquette. */
export function createMovingBox(w = 2.5, h = 2.5, d = 2.5): THREE.Group {
  const g = group('carton-demenagement');
  g.add(block(w, h, d, 'terracotta', { r: 0.06, outline: 0.03 }));
  g.add(at(block(w + 0.02, 0.03, 0.4, 'cream', { r: 0.01 }), 0, h - 0.01, 0));
  g.add(at(block(0.4, h * 0.3, 0.03, 'cream', { r: 0.01 }), 0, h * 0.7, d / 2));
  const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 3), toon(COCOA));
  arrow.rotation.z = Math.PI / 2;
  arrow.position.set(w * 0.3, h * 0.45, d / 2 + 0.02);
  g.add(arrow);
  g.add(at(block(0.8, 0.5, 0.03, 'cream', { r: 0.02 }), -w * 0.2, h * 0.35, d / 2 + 0.01));
  return g;
}

/** Armoire 3 × 7 × 2 : deux portes, poignées, corniche ; dessus à 7 m. */
export function createWardrobe(w = 3, h = 7, d = 2): THREE.Group {
  const g = group('armoire');
  g.add(block(w, h - 0.3, d, 'honey', { r: 0.08, outline: 0.04 }));
  g.add(at(block(w + 0.3, 0.3, d + 0.3, 'terracotta', { r: 0.1, outline: 0.04 }), 0, h - 0.3, 0));
  for (const x of [-w / 4, w / 4]) {
    g.add(at(block(w / 2 - 0.2, h * 0.75, 0.08, 'cream', { r: 0.08, outline: 0.02 }), x, h * 0.1, d / 2 + 0.02));
    const knob = mesh(new THREE.SphereGeometry(0.1, 10, 8), decor('fir'));
    knob.position.set(x > 0 ? 0.25 : -0.25, h * 0.45, d / 2 + 0.12);
    g.add(knob);
  }
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) g.add(at(block(0.3, 0.25, d - 0.2, 'terracotta', { r: 0.08 }), x, -0.01, 0));
  return g;
}

/** Rampe de déménagement : planche de bois 6 × 2 à plat le long de X (le niveau l'incline), tasseaux. */
export function createMovingRamp(length = 6, width = 2): THREE.Group {
  const g = group('rampe-demenagement');
  g.add(block(length, 0.2, width, 'honey', { r: 0.05, outline: 0.03 }));
  for (let x = -length / 2 + 0.5; x < length / 2; x += 1) g.add(at(block(0.12, 0.06, width - 0.2, 'terracotta', { r: 0.02 }), x, 0.2, 0));
  return g;
}

export const JOUETS_MODELS: Record<string, () => THREE.Object3D> = {
  'jouets-interieur': () => createToyBoxInterior(),
  tambour: () => createDrum(),
  'pot-billes': createMarbleJar,
  'cabane-club': () => createClubHut(),
  circuit: () => createCarTrack(),
  'boite-jeu': () => createBoardGameBox(),
  'lit-poupee': () => createDollBed(),
  cube: () => createToyCube(),
  'cube-bleu': () => createToyCube(2, 1),
  'cube-vert': () => createToyCube(2, 2),
  'cube-miel': () => createToyCube(2, 3),
  'cabane-coussins': () => createPillowFort(),
  marelle: () => createHopscotch(),
  etagere: () => createShelfKite(),
  'camion-benne': createDumpTruck,
  'carton-demenagement': () => createMovingBox(),
  armoire: () => createWardrobe(),
  'rampe-demenagement': () => createMovingRamp(),
};
