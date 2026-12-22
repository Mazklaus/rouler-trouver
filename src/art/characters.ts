/**
 * Personnages : Bouli (boule de laine et feutre rose, yeux-boutons) et
 * Monsieur Mèche (vieille lampe de poche cabossée). Low-poly lissé, contours cacao.
 */
import * as THREE from 'three';
import { mesh, toon, withOutline } from './materials';
import { AWAKE, COCOA, HERO, HERO_LIGHT, HERO_SHADE, HINT } from './palette';

/** Rayon physique de Bouli (doit rester égal à BALL.radius). */
export const BOULI_RADIUS = 0.5;

/**
 * Bouli. Le groupe tourne avec la physique : les brins de laine et les yeux
 * roulent avec lui, ce qui rend la rotation lisible.
 */
export function createBouli(radius = BOULI_RADIUS): THREE.Group {
  const g = new THREE.Group();
  g.name = 'bouli';

  // Corps : icosphère peu détaillée, ombrage lissé.
  const body = withOutline(mesh(new THREE.IcosahedronGeometry(radius, 3), toon(HERO)), 0.035);
  g.add(body);

  // Brins de laine : anneaux fins enroulés dans plusieurs directions.
  const strandMats = [toon(HERO_SHADE), toon(HERO_LIGHT)];
  const tilts: Array<[number, number]> = [[0.3, 0], [1.2, 0.6], [-0.7, 1.4], [0.9, -1.1], [-1.3, -0.4]];
  tilts.forEach(([x, z], i) => {
    const strand = mesh(new THREE.TorusGeometry(radius * 0.985, radius * 0.045, 5, 28), strandMats[i % 2]);
    strand.rotation.set(x, 0, z);
    g.add(strand);
  });

  // Yeux-boutons : deux disques cacao avec deux trous, posés sur l'avant (+Z).
  for (const side of [-1, 1]) {
    const eye = createButton(radius * 0.21);
    const dir = new THREE.Vector3(side * 0.36, 0.2, 0.91).normalize();
    eye.position.copy(dir.clone().multiplyScalar(radius * 1.01));
    eye.lookAt(dir.multiplyScalar(radius * 3));
    g.add(eye);
  }
  return g;
}

function createButton(r: number): THREE.Group {
  const b = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, r * 0.35, 14), toon(COCOA));
  disc.rotation.x = Math.PI / 2;
  b.add(disc);
  const holeMat = toon(AWAKE.cream);
  for (const s of [-1, 1]) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.17, 8), holeMat);
    hole.position.set(s * r * 0.33, 0, r * 0.18);
    b.add(hole);
  }
  return b;
}

/** Couleurs du faisceau : miel au repos, turquoise près d'un secret. */
const BEAM_REST = new THREE.Color(AWAKE.honey);
const BEAM_HINT = new THREE.Color(HINT);

/**
 * Monsieur Mèche : lampe de poche couchée, tête vers +Z, environ 0,9 m de long.
 * Animer avec updateMeche().
 */
export function createMeche(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'meche';

  // Corps cabossé : cylindre dont quelques sommets sont enfoncés (déterministe).
  const bodyGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12, 4);
  dent(bodyGeo, [[0.6, 0.1, 0.18], [2.6, -0.12, 0.14]]);
  const body = withOutline(mesh(bodyGeo, toon(AWAKE.terracotta)), 0.02);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  // Tête évasée en métal miel, bague cacao.
  const head = withOutline(mesh(new THREE.CylinderGeometry(0.25, 0.17, 0.22, 14), toon(AWAKE.honey)), 0.02);
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.41;
  g.add(head);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 5, 18), toon(COCOA));
  ring.position.z = 0.52;
  g.add(ring);

  // Bouton-poussoir et capuchon arrière.
  const button = mesh(new THREE.SphereGeometry(0.055, 8, 6), toon(COCOA));
  button.position.set(0, 0.16, 0.05);
  g.add(button);
  const cap = mesh(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon(AWAKE.terracotta));
  cap.rotation.x = -Math.PI / 2;
  cap.position.z = -0.3;
  g.add(cap);

  // Verre : non éclairé, prend la couleur du faisceau.
  const lensMat = new THREE.MeshBasicMaterial({ color: BEAM_REST.clone(), toneMapped: false });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), lensMat);
  lens.position.z = 0.525;
  g.add(lens);

  // Faisceau : cône transparent, ne projette pas d'ombre.
  const beamMat = new THREE.MeshBasicMaterial({
    color: BEAM_REST.clone(),
    transparent: true,
    opacity: 0.22,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 18, 1, true), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.z = 0.52 + 1.3;
  beam.name = 'beam';
  g.add(beam);

  g.userData.lens = lensMat;
  g.userData.beam = beamMat;
  return g;
}

/**
 * Anime Monsieur Mèche. Au repos : faisceau miel qui « respire ».
 * Près d'un secret : clignote en turquoise (couleur + rythme, pas seulement la couleur).
 */
export function updateMeche(meche: THREE.Object3D, time: number, nearSecret: boolean): void {
  const lens = meche.userData.lens as THREE.MeshBasicMaterial | undefined;
  const beam = meche.userData.beam as THREE.MeshBasicMaterial | undefined;
  if (!lens || !beam) return;
  if (nearSecret) {
    const on = Math.sin(time * 9) > 0; // clignotement franc
    lens.color.copy(on ? BEAM_HINT : BEAM_REST);
    beam.color.copy(lens.color);
    beam.opacity = on ? 0.35 : 0.12;
  } else {
    lens.color.copy(BEAM_REST);
    beam.color.copy(BEAM_REST);
    beam.opacity = 0.18 + 0.05 * Math.sin(time * 1.3);
  }
}

/** Enfonce le flanc du cylindre autour de points donnés : [angle (rad), hauteur y, profondeur (0..1)]. */
function dent(geo: THREE.BufferGeometry, dents: Array<[number, number, number]>): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let k = 1;
    for (const [angle, dy, depth] of dents) {
      let da = Math.abs(Math.atan2(z, x) - angle);
      if (da > Math.PI) da = Math.PI * 2 - da;
      const d = Math.hypot(da * 0.3, y - dy) / 0.22;
      if (d < 1) k -= depth * (1 - d);
    }
    pos.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
}
