/**
 * Fin douce (45 secrets) : la trappe du Plancher s'entrouvre et laisse passer un filet de lumière chaude.
 * Déroulé du Narrative Designer : Mèche éclaire la trappe (Miel), la lumière passe par la fente,
 * la trappe se soulève de quelques centimètres. Rien n'entre ni ne sort. Aucun turquoise : ce n'est pas un secret.
 *
 * `trappe-fin` a la même silhouette que `trappe` (2 × 2, dessus à y = 0,04) et expose
 * `userData.setOpen(k)` avec k de 0 (fermée, sans lumière) à 1 (entrouverte, lumière pleine).
 * Le code de la séquence fait varier k sur une ou deux secondes ; la pose finale reste à k = 1.
 * `userData.setGlow(g)` : 1 (défaut) = pleine lumière de la séquence, 0 = lueur douce une fois la main rendue.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { decor, mesh, toon } from './materials';
import { AWAKE, COCOA } from './palette';

export type SetOpen = (k: number) => void;

/** Angle d'ouverture maximal : environ 20 cm au bord libre pour une trappe de 2 m. */
export const TRAPDOOR_MAX_ANGLE = 0.1;

export function createTrapdoorEnding(size = 2): THREE.Group {
  const g = new THREE.Group();
  g.name = 'trappe-fin';

  // Le trou sous la trappe : cacao, puis une lame de lumière miel qui s'allume.
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(size + 0.1, size + 0.1), toon(COCOA));
  gap.rotation.x = -Math.PI / 2;
  gap.position.y = 0.005;
  g.add(gap);
  const glowMat = new THREE.MeshBasicMaterial({ color: AWAKE.honey, transparent: true, opacity: 0, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(size, size), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.01;
  g.add(glow);

  // Battant : charnière au nord (-Z), il se soulève côté sud (+Z), vers le joueur qui arrive du Plancher.
  const lid = new THREE.Group();
  lid.position.set(0, 0, -size / 2);
  for (let i = 0; i < 4; i++) {
    const w = size / 4 - 0.04;
    const geo = new RoundedBoxGeometry(w, 0.04, size, 2, 0.015);
    geo.translate(0, 0.02, size / 2);
    const plank = mesh(geo, decor('terracotta'));
    plank.position.x = -size / 2 + size / 8 + (i * size) / 4;
    lid.add(plank);
  }
  const ring = mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 16), toon(COCOA));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.06, size - 0.35);
  lid.add(ring);
  g.add(lid);

  // Filet de lumière : une lame fine et chaude qui sort de la fente sud et monte en s'évasant.
  const shaftMat = new THREE.MeshBasicMaterial({
    color: AWAKE.honey,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const shaftGeo = new THREE.CylinderGeometry(1.0, 0.75, 2.2, 4, 1, true);
  shaftGeo.translate(0, 1.1, 0);
  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  shaft.rotation.y = Math.PI / 4;
  shaft.scale.set(1, 1, 0.15); // lame plate, plus large que profonde
  shaft.position.set(0, 0, size / 2);
  const tilt = new THREE.Group(); // la lumière s'échappe en biais vers le sud
  tilt.rotation.x = 0.3;
  tilt.position.set(0, 0, size / 2);
  shaft.position.set(0, 0, 0);
  tilt.add(shaft);
  shaft.renderOrder = 2;
  g.add(tilt);
  // Grains de poussière dorés dans la lumière.
  const motes: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: AWAKE.cream, transparent: true, opacity: 0 }));
    m.position.set(-0.7 + i * 0.23, 0.4 + ((i * 0.37) % 1.6), size / 2 + ((i % 3) - 1) * 0.05);
    motes.push(m);
    g.add(m);
  }

  // Colonne de lumière chaude (retour du GD) : monte droit de la trappe, large, en couches additives
  // pour un cœur plus clair et des bords doux. Hauteur 7 m pour se voir de loin dans le Plancher.
  const columnMats: THREE.MeshBasicMaterial[] = [];
  const column = new THREE.Group();
  for (const [rTop, rBot, base] of [[1.6, 1.0, 0.08], [1.1, 0.75, 0.13], [0.6, 0.45, 0.2]] as const) {
    const mat = new THREE.MeshBasicMaterial({
      color: AWAKE.honey,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    mat.userData.base = base;
    columnMats.push(mat);
    const geo = new THREE.CylinderGeometry(rTop, rBot, 7, 20, 1, true);
    geo.translate(0, 3.5, 0);
    const layer = new THREE.Mesh(geo, mat);
    layer.renderOrder = 3;
    column.add(layer);
  }
  column.position.set(0, 0, size * 0.15);
  g.add(column);

  // Lumière qui éclaire Bouli et les objets autour : forte pendant la séquence, douce ensuite.
  const light = new THREE.PointLight(AWAKE.honey, 0, 12, 1.5);
  light.position.set(0, 1.2, size / 2);
  g.add(light);

  let open = 0;
  let glowLevel = 1;
  const apply = () => {
    const t = open;
    const power = t * (0.4 + 0.6 * glowLevel); // repos (glow 0) : 40 % de la séquence
    lid.rotation.x = -TRAPDOOR_MAX_ANGLE * t;
    glowMat.opacity = 0.9 * t;
    shaftMat.opacity = 0.25 * t;
    shaft.scale.y = 0.3 + 0.7 * t;
    for (const m of motes) (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * t;
    for (const m of columnMats) m.opacity = (m.userData.base as number) * power;
    column.scale.set(0.8 + 0.2 * power, 0.25 + 0.75 * t, 0.8 + 0.2 * power);
    light.intensity = 9 * power;
  };
  const setOpen: SetOpen = (k) => {
    open = Math.max(0, Math.min(1, k));
    apply();
  };
  /** g = 1 pendant la séquence (pleine lumière), g = 0 ensuite (lueur douce et durable). */
  const setGlow = (v: number) => {
    glowLevel = Math.max(0, Math.min(1, v));
    apply();
  };
  g.userData.setGlow = setGlow;
  setOpen(0);
  g.userData.setOpen = setOpen;
  return g;
}

/** Fait varier l'ouverture d'un modèle qui expose `userData.setOpen` (sans effet sinon). */
export function setTrapdoorOpen(o: THREE.Object3D, k: number): void {
  (o.userData.setOpen as SetOpen | undefined)?.(k);
}

export const FIN_MODELS: Record<string, () => THREE.Object3D> = {
  'trappe-fin': () => createTrapdoorEnding(),
};
