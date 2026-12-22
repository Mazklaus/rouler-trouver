/**
 * Props du Plancher (liste du Level Designer). Conventions communes :
 * - origine au centre au sol : x/z centrés, bas de l'objet à y = 0
 *   (sauf `plancher`, dont le DESSUS est à y = 0, et `lucarne`, posée à plat, à placer au plafond) ;
 * - tailles en mètres de jeu, celles de la liste ; `scale` du niveau pour ajuster ;
 * - aucune physique : les colliders restent dans le niveau ;
 * - formes arrondies (RoundedBoxGeometry), contours cacao sur les volumes principaux.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, toon, withOutline } from './materials';
import { COCOA, type PaletteKey } from './palette';

/** Pavé arrondi posé au sol (bas à y = 0), contour en option. */
function block(w: number, h: number, d: number, key: PaletteKey, opts: { r?: number; outline?: number; zone?: string } = {}): THREE.Mesh {
  const r = Math.min(opts.r ?? 0.08, w / 2, h / 2, d / 2);
  const geo = new RoundedBoxGeometry(w, h, d, 2, r);
  geo.translate(0, h / 2, 0);
  const m = mesh(geo, decor(key, opts.zone));
  return opts.outline ? withOutline(m, opts.outline) : m;
}

function group(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

/** Sol de lattes 36 × 28 m, dessus à y = 0, plinthes de 0,5 m sur les 4 bords. */
export function createFloor(width = 36, depth = 28): THREE.Group {
  const g = group('plancher');
  const base = block(width, 0.4, depth, 'terracotta', { r: 0.05 });
  base.position.y = -0.42; // visible dans les joints entre lattes
  g.add(base);
  const plank = 1.0;
  const n = Math.round(depth / plank);
  for (let i = 0; i < n; i++) {
    // Lattes en quinconce : deux morceaux par rangée, joint décalé.
    const split = width * (0.35 + ((i * 37) % 30) / 100);
    const z = -depth / 2 + plank * (i + 0.5);
    // Lattes surtout crème et miel ; la terre cuite ne se voit que dans les joints fins.
    const key: PaletteKey = i % 3 === 2 ? 'honey' : 'cream';
    g.add(at(block(split - 0.03, 0.12, plank - 0.03, key, { r: 0.04 }), -width / 2 + split / 2, -0.12, z));
    g.add(at(block(width - split - 0.03, 0.12, plank - 0.03, key, { r: 0.04 }), width / 2 - (width - split) / 2, -0.12, z));
  }
  const h = 0.5;
  const t = 0.25;
  g.add(at(block(width + t * 2, h, t, 'cream', { outline: 0.03 }), 0, 0, -depth / 2 - t / 2));
  g.add(at(block(width + t * 2, h, t, 'cream', { outline: 0.03 }), 0, 0, depth / 2 + t / 2));
  g.add(at(block(t, h, depth, 'cream', { outline: 0.03 }), -width / 2 - t / 2, 0, 0));
  g.add(at(block(t, h, depth, 'cream', { outline: 0.03 }), width / 2 + t / 2, 0, 0));
  return g;
}

/** Tapis rond en feutre, rayon 4 m (zone de départ). Bord cousu en ficelle. */
export function createRug(radius = 4): THREE.Group {
  const felt = mesh(new THREE.CylinderGeometry(radius, radius, 0.08, 48), decor('moss'));
  felt.position.y = 0.04;
  const inner = mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.09, 40), decor('fir'));
  inner.position.y = 0.045;
  const seam = mesh(new THREE.TorusGeometry(radius - 0.12, 0.05, 6, 64), decor('honey'));
  seam.rotation.x = Math.PI / 2;
  seam.position.y = 0.09;
  return group('tapis', felt, inner, seam);
}

/** Rouleau de ficelle Ø 1,2 × 0,6, couché sur la tranche (axe vertical). */
export function createStringSpool(): THREE.Group {
  // Rouleau creux : trou central de 0,6 m où se loge un secret (collisions en anneau dans le niveau).
  const R = 0.6;
  const r = 0.3;
  const H = 0.6;
  const shell = withOutline(mesh(new THREE.CylinderGeometry(R, R, H, 24, 1, true), decor('honey')), 0.03);
  shell.position.y = H / 2;
  const g = group('ficelle', shell);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 16, 1, true), toon(COCOA));
  (inner.material as THREE.Material).side = THREE.DoubleSide;
  inner.position.y = H / 2;
  const top = mesh(new THREE.RingGeometry(r, R, 24), decor('honey'));
  top.rotation.x = -Math.PI / 2;
  top.position.y = H;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(r, 16), toon(COCOA));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.01;
  g.add(inner, top, bottom);
  // Spires de ficelle bien visibles.
  for (let i = 0; i < 5; i++) {
    const coil = mesh(new THREE.TorusGeometry(R, 0.045, 5, 28), decor('cream'));
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.08 + i * 0.11;
    g.add(coil);
  }
  const lip = mesh(new THREE.TorusGeometry(r, 0.04, 5, 20), decor('cream'));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = H;
  const tail = mesh(new THREE.TorusGeometry(0.35, 0.035, 5, 16, Math.PI * 0.7), decor('cream'));
  tail.position.set(0.55, 0.1, 0.3);
  tail.rotation.set(Math.PI / 2, 0, 0.6);
  g.add(lip, tail);
  // Brins de ficelle détendus en travers du trou (0,6 à 0,66 m) : ils cachent la gemme vue de dessus.
  for (const [dz, rot, sag] of [[-0.12, 0.25, 0.03], [0.02, -0.15, 0.04], [0.15, 0.4, 0.02]] as const) {
    const pts = [new THREE.Vector3(-r - 0.12, H + 0.04, dz), new THREE.Vector3(0, H + 0.06 - sag, dz + 0.03), new THREE.Vector3(r + 0.12, H + 0.04, dz - 0.02)];
    const strand = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.05, 6, false), decor('cream'));
    strand.rotation.y = rot;
    g.add(strand);
  }
  return g;
}

/**
 * Pile de livres 2 × 1,5 × 3 (largeur x, hauteur y, profondeur z). Les livres du bas (0 à 1,15 m)
 * n'occupent que le sud (z de -0,3 à +1,5) ; les deux du haut (1,15 à 1,5 m) couvrent toute la
 * profondeur et surplombent de 1,2 m vers le nord un creux tenu par deux serre-livres (x ±0,9).
 */
export function createBookStack(): THREE.Group {
  const g = group('livres');
  const lower: Array<[number, number, PaletteKey, number]> = [
    [0.4, 2.0, 'terracotta', 0],
    [0.3, 1.85, 'lake', 0.04],
    [0.25, 1.95, 'fir', -0.03],
    [0.2, 1.8, 'honey', 0.05],
  ];
  let y = 0;
  for (const [h, w, key, rot] of lower) {
    const cover = block(w, h, 1.8, key, { r: 0.05, outline: 0.025 });
    const pages = block(w - 0.08, h * 0.7, 1.82, 'cream', { r: 0.02 });
    pages.position.set(0.06, h * 0.15, 0);
    const book = group('livre', cover, pages);
    book.position.set(0, y, 0.6);
    book.rotation.y = rot;
    g.add(book);
    y += h;
  }
  // y = 1,15 : les deux grands livres du haut, à plat sur toute la profondeur.
  for (const [h, w, key] of [[0.2, 2.0, 'terracotta'], [0.15, 1.9, 'moss']] as Array<[number, number, PaletteKey]>) {
    const cover = block(w, h, 3, key, { r: 0.05, outline: 0.025 });
    const pages = block(w - 0.08, h * 0.7, 3.02, 'cream', { r: 0.02 });
    pages.position.set(0.06, h * 0.15, 0);
    g.add(at(group('livre', cover, pages), 0, y, 0));
    y += h;
  }
  // Serre-livres en L (bois sapin) qui tiennent le surplomb : 1,15 m de haut, 1,2 m de profondeur.
  for (const x of [-0.9, 0.9]) {
    g.add(at(block(0.2, 1.15, 1.2, 'fir', { r: 0.06, outline: 0.025 }), x, 0, -0.9));
    g.add(at(block(0.5, 0.08, 1.2, 'fir', { r: 0.03 }), x - Math.sign(x) * 0.25, 0, -0.9));
  }
  return g;
}

/** Tabouret : assise 1,8 × 1,8 dont le dessus est à 1,4 m (Bouli passe dessous), quatre pieds ronds. */
export function createStool(size = 1.8, height = 1.4): THREE.Group {
  const seatH = 0.18;
  const seat = block(size, seatH, size, 'terracotta', { r: 0.08, outline: 0.03 });
  seat.position.y = height - seatH;
  const g = group('tabouret', seat);
  const legH = height - seatH;
  const off = size / 2 - 0.12; // pieds alignés sur les collisions (±0,78)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = withOutline(mesh(new THREE.CylinderGeometry(0.08, 0.1, legH, 10), decor('honey')), 0.025);
    leg.position.set(x * off, legH / 2, z * off);
    g.add(leg);
  }
  // Traverses au nord, à l'est et à l'ouest (de 0,3 à 0,65 m, comme les collisions) : seul le sud reste libre.
  const rail = off * 2 + 0.1;
  g.add(at(block(rail, 0.35, 0.1, 'honey', { r: 0.04, outline: 0.02 }), 0, 0.3, -0.78));
  for (const x of [-0.78, 0.78]) g.add(at(block(0.1, 0.35, rail, 'honey', { r: 0.04, outline: 0.02 }), x, 0.3, 0));
  return g;
}

/**
 * Carton 4 × 3 × 4, ouvert : un rabat rabattu côté -Z (à tourner vers le mur),
 * intérieur creux visible par le haut.
 */
export function createCardboardBox(): THREE.Group {
  const w = 4, h = 3, d = 4, t = 0.08;
  const g = group('carton');
  g.add(at(block(w, t, d, 'terracotta', { r: 0.02 }), 0, 0, 0));
  g.add(at(block(w, h, t, 'terracotta', { r: 0.03, outline: 0.03 }), 0, 0, d / 2 - t / 2));
  g.add(at(block(w, h, t, 'terracotta', { r: 0.03, outline: 0.03 }), 0, 0, -d / 2 + t / 2));
  g.add(at(block(t, h, d, 'terracotta', { r: 0.03, outline: 0.03 }), -w / 2 + t / 2, 0, 0));
  g.add(at(block(t, h, d, 'terracotta', { r: 0.03, outline: 0.03 }), w / 2 - t / 2, 0, 0));
  // Rabats : deux entrouverts, un rabattu vers l'arrière (côté mur).
  const flap = (w2: number, d2: number) => block(w2, t, d2, 'honey', { r: 0.02, outline: 0.02 });
  const back = flap(w, d / 2);
  back.geometry.translate(0, 0, -d / 4);
  back.position.set(0, h, -d / 2);
  back.rotation.x = -2.4;
  const left = flap(w / 2, d);
  left.geometry.translate(-w / 4, 0, 0);
  left.position.set(-w / 2, h, 0);
  left.rotation.z = 0.5;
  const right = flap(w / 2, d);
  right.geometry.translate(w / 4, 0, 0);
  right.position.set(w / 2, h, 0);
  right.rotation.z = -0.35;
  // Ruban adhésif et flèche « haut » dessinés.
  const tape = block(0.5, 0.02, d + 0.02, 'cream', { r: 0.01 });
  tape.position.set(0, -0.01, 0);
  const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 3), toon(COCOA));
  arrow.position.set(0.9, h * 0.6, d / 2 + 0.01);
  arrow.rotation.z = Math.PI / 2;
  g.add(back, left, right, tape, arrow);
  return g;
}

/** Carton fermé 4 × 3 × 4 : rabats scotchés, étiquette crème. Simple meuble, jamais une cachette. */
export function createClosedBox(): THREE.Group {
  const g = group('carton-ferme', block(4, 3, 4, 'terracotta', { r: 0.06, outline: 0.04 }));
  g.add(at(block(4.04, 0.03, 0.5, 'cream', { r: 0.01 }), 0, 3, 0)); // scotch sur le dessus
  g.add(at(block(0.5, 1.2, 4.04, 'cream', { r: 0.01 }), 0, 1.82, 0)); // scotch qui descend sur les côtés
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), decor('cream'));
  label.position.set(-0.9, 1.6, 2.01);
  g.add(label);
  return g;
}

/** Panier à tricot Ø 1,6 × 0,6, couvercle plat, pelote qui dépasse. */
export function createKnittingBasket(): THREE.Group {
  const body = withOutline(mesh(new THREE.CylinderGeometry(0.8, 0.72, 0.52, 22), decor('honey')), 0.03);
  body.position.y = 0.26;
  const g = group('panier', body);
  for (let i = 0; i < 3; i++) {
    const weave = mesh(new THREE.TorusGeometry(0.76 - i * 0.03, 0.03, 5, 28), decor('terracotta'));
    weave.rotation.x = Math.PI / 2;
    weave.position.y = 0.1 + i * 0.16;
    g.add(weave);
  }
  const lid = withOutline(mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.08, 24), decor('terracotta')), 0.025);
  lid.position.y = 0.56;
  const knob = mesh(new THREE.SphereGeometry(0.1, 10, 8), decor('honey'));
  knob.position.y = 0.64;
  // Aiguilles à tricoter qui dépassent sous le couvercle.
  const needle = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), decor('fir'));
  needle.position.set(0.4, 0.55, 0.2);
  needle.rotation.z = 1.2;
  g.add(lid, knob, needle);
  return g;
}

/** Caisse en bois 2 × 1,5 × 2, planches et coins renforcés. */
export function createCrate(): THREE.Group {
  const g = group('caisse', block(2, 1.5, 2, 'honey', { r: 0.06, outline: 0.03 }));
  for (const y of [0.25, 1.25]) {
    g.add(at(block(2.04, 0.18, 2.04, 'terracotta', { r: 0.04 }), 0, y - 0.09, 0));
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.add(at(block(0.2, 1.54, 0.2, 'terracotta', { r: 0.05 }), x * 0.92, 0, z * 0.92));
  }
  return g;
}

/** Règle en bois 4 × 1,4 (largeur de la rampe de collision), épaisseur 0,1, posée à plat le long de X (le niveau l'incline). */
export function createRuler(length = 4, width = 1.4): THREE.Group {
  const g = group('regle', block(length, 0.1, width, 'honey', { r: 0.03, outline: 0.02 }));
  const tickMat = toon(COCOA);
  for (let i = 1; i < length * 4; i++) {
    const big = i % 4 === 0;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, big ? 0.28 : 0.14), tickMat);
    tick.position.set(-length / 2 + i * 0.25, 0.105, -width / 2 + (big ? 0.14 : 0.07) + 0.03);
    g.add(tick);
  }
  return g;
}

/**
 * Lucarne 3 × 2 (x × z), cadre et vitre ; posée à plat (vitre vers -Y), à placer au plafond.
 * La vitre est non éclairée et chaude : c'est d'elle que vient la lumière du grenier.
 */
export function createSkylight(w = 3, d = 2): THREE.Group {
  const g = group('lucarne');
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.3, d - 0.3),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false, side: THREE.DoubleSide }),
  );
  glass.rotation.x = Math.PI / 2;
  g.add(glass);
  const t = 0.18;
  g.add(at(block(w, 0.2, t, 'fir', { r: 0.05, outline: 0.03 }), 0, -0.1, -d / 2 + t / 2));
  g.add(at(block(w, 0.2, t, 'fir', { r: 0.05, outline: 0.03 }), 0, -0.1, d / 2 - t / 2));
  g.add(at(block(t, 0.2, d, 'fir', { r: 0.05, outline: 0.03 }), -w / 2 + t / 2, -0.1, 0));
  g.add(at(block(t, 0.2, d, 'fir', { r: 0.05, outline: 0.03 }), w / 2 - t / 2, -0.1, 0));
  g.add(at(block(0.1, 0.15, d, 'fir', { r: 0.04 }), 0, -0.08, 0));
  return g;
}

/** Trappe 2 × 2 au sol (dessus à y = 0,04), anneau de tirage. Jamais un secret : simple repère. */
export function createTrapdoor(size = 2): THREE.Group {
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(size + 0.1, size + 0.1), toon(COCOA));
  gap.rotation.x = -Math.PI / 2;
  gap.position.y = 0.005;
  const g = group('trappe', gap);
  for (let i = 0; i < 4; i++) {
    g.add(at(block(size / 4 - 0.04, 0.04, size, 'terracotta', { r: 0.015 }), -size / 2 + size / 8 + (i * size) / 4, 0, 0));
  }
  const ring = mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 16), toon(COCOA));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.06, size / 2 - 0.35);
  g.add(ring);
  return g;
}

/**
 * Meubles-portes des régions : fermés et désaturés tant que la région dort.
 * Leurs matières appartiennent à la zone de la région (applyWake(w, '<id>')).
 * Façade vers +Z, environ 7 m de large.
 */
export function createTrunkDoor(): THREE.Group {
  const z = 'malle';
  const g = group('porte-malle', block(7, 3.2, 3.5, 'terracotta', { r: 0.25, outline: 0.05, zone: z }));
  const lid = block(7.1, 1.2, 3.6, 'terracotta', { r: 0.5, outline: 0.05, zone: z });
  lid.position.y = 3.1;
  g.add(lid);
  for (const x of [-2.2, 2.2]) {
    g.add(at(block(0.5, 4.35, 3.7, 'honey', { r: 0.06, zone: z }), x, 0, 0));
  }
  g.add(at(block(0.8, 0.8, 0.2, 'honey', { r: 0.1, zone: z }), 0, 2.8, 1.8));
  return g;
}

export function createToyBoxDoor(): THREE.Group {
  const z = 'jouets';
  const g = group('porte-jouets', block(6.5, 3.5, 4, 'lake', { r: 0.3, outline: 0.05, zone: z }));
  // Cubes alphabet qui dépassent du couvercle entrouvert.
  const lid = block(6.6, 0.3, 4.1, 'fir', { r: 0.12, outline: 0.04, zone: z });
  lid.position.set(0, 3.5, -0.6);
  lid.rotation.x = -0.35;
  g.add(lid);
  const cubes: Array<[number, number, PaletteKey]> = [[-1.6, 0.2, 'terracotta'], [0.3, -0.4, 'honey'], [1.8, 0.4, 'moss']];
  for (const [x, zz, key] of cubes) {
    const c = block(1, 1, 1, key, { r: 0.12, outline: 0.03, zone: z });
    c.position.set(x, 3.1, zz);
    c.rotation.y = x * 0.3;
    g.add(c);
  }
  return g;
}

export function createDeskDoor(): THREE.Group {
  const z = 'bureau';
  const g = group('porte-bureau');
  const top = block(8, 0.4, 4, 'honey', { r: 0.12, outline: 0.05, zone: z });
  top.position.y = 4.2;
  g.add(top);
  // Caisson à tiroirs à gauche, pieds à droite.
  g.add(at(block(3, 4.2, 3.6, 'terracotta', { r: 0.12, outline: 0.04, zone: z }), -2.4, 0, 0));
  for (let i = 0; i < 3; i++) {
    g.add(at(block(2.6, 1.1, 0.15, 'honey', { r: 0.08, zone: z }), -2.4, 0.3 + i * 1.3, 1.85));
    g.add(at(block(0.5, 0.18, 0.15, 'fir', { r: 0.06, zone: z }), -2.4, 0.75 + i * 1.3, 1.97));
  }
  for (const zz of [-1.6, 1.6]) {
    g.add(at(block(0.35, 4.2, 0.35, 'terracotta', { r: 0.12, outline: 0.03, zone: z }), 3.6, 0, zz));
  }
  return g;
}

export function createWorkbenchDoor(): THREE.Group {
  const z = 'etabli';
  const g = group('porte-etabli');
  const top = block(8, 0.6, 3.5, 'honey', { r: 0.1, outline: 0.05, zone: z });
  top.position.y = 3.4;
  g.add(top);
  for (const x of [-3.5, 3.5]) {
    for (const zz of [-1.4, 1.4]) g.add(at(block(0.5, 3.4, 0.5, 'terracotta', { r: 0.1, outline: 0.03, zone: z }), x, 0, zz));
  }
  g.add(at(block(7.2, 0.25, 3, 'terracotta', { r: 0.08, zone: z }), 0, 0.8, 0));
  // Étau et marteau posés dessus.
  g.add(at(block(1, 0.8, 0.8, 'fir', { r: 0.12, outline: 0.03, zone: z }), -2.8, 4, 1.1));
  const handle = block(0.2, 0.2, 1.6, 'honey', { r: 0.08, zone: z });
  handle.position.set(1.5, 4, 0.5);
  handle.rotation.y = 0.7;
  const head = block(0.7, 0.35, 0.3, 'lake', { r: 0.1, outline: 0.03, zone: z });
  head.position.set(2.0, 4, 1.1);
  head.rotation.y = 0.7;
  g.add(handle, head);
  return g;
}

export const PLANCHER_MODELS: Record<string, () => THREE.Object3D> = {
  plancher: createFloor,
  tapis: createRug,
  ficelle: createStringSpool,
  livres: createBookStack,
  tabouret: createStool,
  carton: createCardboardBox,
  'carton-ferme': createClosedBox,
  panier: createKnittingBasket,
  caisse: createCrate,
  regle: createRuler,
  lucarne: createSkylight,
  trappe: createTrapdoor,
  'porte-malle': createTrunkDoor,
  'porte-jouets': createToyBoxDoor,
  'porte-bureau': createDeskDoor,
  'porte-etabli': createWorkbenchDoor,
};
