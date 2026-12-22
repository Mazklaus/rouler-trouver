import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { emptyFrame } from '../game/input';
import { CameraRig, RIG } from './CameraRig';

const still = emptyFrame();

function setup(): { rig: CameraRig; scene: THREE.Scene; ball: THREE.Vector3 } {
  const scene = new THREE.Scene();
  const rig = new CameraRig(scene, 0.5);
  const ball = new THREE.Vector3(0, 0.5, 0);
  rig.snapTo(ball);
  return { rig, scene, ball };
}

/** Un mur posé entre Bouli et la caméra par défaut (qui est côté +Z, en hauteur). */
function wall(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(4, 20, 0.5), new THREE.MeshStandardMaterial());
  m.position.set(0, 0, 4);
  m.updateMatrixWorld();
  return m;
}

function run(rig: CameraRig, ball: THREE.Vector3, seconds: number, input = still): void {
  for (let t = 0; t < seconds; t += 1 / 60) rig.update(input, ball, 1 / 60);
}

describe('CameraRig', () => {
  it('rend transparent un décor qui cache Bouli, puis le rend opaque', () => {
    const { rig, ball } = setup();
    const w = wall();
    rig.addOccluder(w);
    const original = w.material as THREE.Material;
    run(rig, ball, 1);
    expect((w.material as THREE.Material).opacity).toBeCloseTo(RIG.fadedOpacity, 1);
    expect(original.opacity).toBe(1);
    w.position.set(50, 0, 0);
    w.updateMatrixWorld();
    run(rig, ball, 1);
    // Une fois opaque, le décor retrouve sa matière d'origine (qui suit le réveil des couleurs).
    expect(w.material).toBe(original);
  });

  it('ne rend jamais transparente une cachette : silhouette de Bouli à la place', () => {
    const { rig, ball } = setup();
    const w = wall();
    rig.addOccluder(w, true);
    run(rig, ball, 1);
    expect((w.material as THREE.Material).opacity).toBe(1);
    expect(rig.hiddenBehindHideout).toBe(true);
  });

  it('clone les matériaux partagés pour ne pas rendre transparents les autres objets', () => {
    const { rig, ball } = setup();
    const shared = new THREE.MeshStandardMaterial();
    const w = wall();
    w.material = shared;
    rig.addOccluder(w);
    run(rig, ball, 1);
    expect(shared.opacity).toBe(1);
  });

  it('gère un groupe (modèle d’art) et suit la couleur de la matière d’origine', () => {
    const { rig, ball } = setup();
    const group = new THREE.Group();
    const shared = new THREE.MeshToonMaterial({ color: 0x000000 });
    const part = new THREE.Mesh(new THREE.BoxGeometry(4, 20, 0.5), shared);
    group.add(part);
    group.position.set(0, 0, 4);
    group.updateMatrixWorld();
    rig.addOccluder(group);
    run(rig, ball, 1);
    shared.color.setHex(0xffffff);
    run(rig, ball, 0.1);
    expect((part.material as THREE.MeshToonMaterial).color.getHex()).toBe(0xffffff);
    rig.clearOccluders();
    expect(part.material).toBe(shared);
  });

  it('tourne avec la souris ou le stick, selon les réglages', () => {
    const { rig, ball } = setup();
    run(rig, ball, 0.1, { ...still, look: { x: 0.05, y: 0 } });
    const normal = rig.yaw;
    const { rig: inv } = setup();
    inv.settings = { ...inv.settings, invertX: true };
    run(inv, ball, 0.1, { ...still, look: { x: 0.05, y: 0 } });
    expect(Math.sign(inv.yaw)).toBe(-Math.sign(normal));
  });

  it('panoramique vers un effet puis retour, interrompu si le joueur bouge la caméra', () => {
    const { rig, ball } = setup();
    const before = rig.camera.position.clone();
    rig.panTo(new THREE.Vector3(20, 0, 0));
    run(rig, ball, RIG.panDuration / 2);
    expect(rig.camera.position.x).toBeGreaterThan(before.x + 5);
    run(rig, ball, RIG.panDuration);
    expect(rig.panning).toBe(false);
    expect(rig.camera.position.x).toBeCloseTo(before.x, 1);

    rig.panTo(new THREE.Vector3(20, 0, 0));
    run(rig, ball, 0.1, { ...still, look: { x: 0.01, y: 0 } });
    expect(rig.panning).toBe(false);
  });
});
