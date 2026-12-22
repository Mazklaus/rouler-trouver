/**
 * Lumière du grenier : fin d'après-midi, un rayon chaud qui entre par une lucarne,
 * ambiance douce sans ombre noire, poussière dorée qui flotte.
 */
import * as THREE from 'three';
import { AWAKE, COCOA } from './palette';

export interface AtticLighting {
  readonly group: THREE.Group;
  readonly sun: THREE.DirectionalLight;
  /** Garde l'ombre nette autour de la cible (Bouli) et anime la poussière. */
  update(target: THREE.Vector3, time: number): void;
}

/** Direction du rayon de la lucarne (venant d'en haut à gauche, derrière). */
const SUN_OFFSET = new THREE.Vector3(-7, 14, 6);

export function createLighting(): AtticLighting {
  const group = new THREE.Group();
  group.name = 'attic-lighting';

  // Ciel crème, sol cacao clair : les ombres restent chaudes, jamais noires.
  const ground = new THREE.Color(COCOA).lerp(new THREE.Color(AWAKE.honey), 0.45);
  group.add(new THREE.HemisphereLight(AWAKE.cream, ground, 1.5));

  const sun = new THREE.DirectionalLight(0xffe3b3, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  group.add(sun, sun.target);

  const dust = createDust();
  group.add(dust);

  return {
    group,
    sun,
    update(target, time) {
      sun.position.copy(target).add(SUN_OFFSET);
      sun.target.position.copy(target);
      dust.position.set(target.x, target.y, target.z);
      dust.rotation.y = time * 0.02;
      (dust.material as THREE.PointsMaterial).opacity = 0.55 + 0.15 * Math.sin(time * 0.7);
    },
  };
}

/** Grains de poussière dorés autour de Bouli (déterministes, pas d'aléatoire). */
function createDust(count = 160, radius = 10): THREE.Points {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963; // angle d'or : répartition régulière
    const r = radius * Math.sqrt((i + 0.5) / count);
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = 1 + ((i * 7919) % 97) / 97 * 6;
    pos[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: AWAKE.honey, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.name = 'dust';
  return points;
}

/** Fond et brume du grenier : crème qui s'éteint en miel dans le lointain. */
export function applyAtticBackground(scene: THREE.Scene): void {
  scene.background = new THREE.Color(AWAKE.cream);
  scene.fog = new THREE.Fog(new THREE.Color(AWAKE.cream).lerp(new THREE.Color(AWAKE.honey), 0.25), 35, 85);
}
