/**
 * Anime les Monsieur Mèche d'une zone selon les règles de production 3D (partie 2) :
 * endormi loin de Bouli, faisceau Miel qui balaie et clignote en turquoise tant qu'il reste
 * un secret dans SON recoin, « content » (faisceau vers le haut, sautillement) quand il est complet.
 */
import * as THREE from 'three';
import { AWAKE, HINT } from '../art/palette';
import { beamAngle, blinkClick, blinkLit, MECHE, mecheMood, type MecheMood } from '../game/meche';
import type { Vec3 } from '../game/zone';

const HONEY = new THREE.Color(AWAKE.honey);
const TURQUOISE = new THREE.Color(HINT);
const DIM = new THREE.Color(AWAKE.honey).multiplyScalar(0.35);
/** Demi-angle du balayage (rad). */
const SWEEP = 0.9;

interface Tracked {
  nook: number;
  object: THREE.Object3D;
  pivot: THREE.Object3D | null;
  baseY: number;
  mood: MecheMood;
  /** Instant où il s'est réveillé (pour l'origine du balayage et des clignements). */
  since: number;
}

export interface MecheTick {
  /** Position de Bouli. */
  ball: Vec3;
  /** Secrets non trouvés et disponibles dans un recoin. */
  remaining: (nook: number) => number;
  time: number;
}

export class MecheAnimator {
  private readonly list: Tracked[];
  /** Fin douce : la lampe la plus proche de ce point l'éclaire en Miel, quoi qu'il arrive. */
  private spot: { target: THREE.Vector3; index: number } | null = null;

  /** @param onClick appelé pour chaque déclic (le son s'y abonne via le bus). */
  constructor(
    meches: readonly { nook: number; object: THREE.Object3D }[],
    private readonly onClick: (position: Vec3, mood: MecheMood) => void = () => {},
  ) {
    this.list = meches.map((m) => ({ ...m, pivot: wrapBeam(m.object), baseY: m.object.position.y, mood: 'asleep', since: 0 }));
  }

  /** Braque la lampe la plus proche sur `target` (null : rend les lampes à leur humeur). */
  spotlight(target: Vec3 | null): void {
    if (!target || this.list.length === 0) {
      this.spot = null;
      return;
    }
    const d = (m: Tracked) => m.object.position.distanceToSquared(new THREE.Vector3(target.x, target.y, target.z));
    let index = 0;
    this.list.forEach((m, i) => d(m) < d(this.list[index]!) && (index = i));
    this.spot = { target: new THREE.Vector3(target.x, target.y, target.z), index };
  }

  update({ ball, remaining, time }: MecheTick, dt: number): void {
    for (const [i, m] of this.list.entries()) {
      if (this.spot?.index === i) {
        this.aim(m, this.spot.target);
        continue;
      }
      const p = m.object.position;
      const distance = Math.hypot(ball.x - p.x, ball.y - p.y, ball.z - p.z);
      const mood = mecheMood(distance, remaining(m.nook));
      if (mood !== m.mood) {
        m.mood = mood;
        m.since = time;
      }
      const t = time - m.since;
      const lens = m.object.userData.lens as THREE.MeshBasicMaterial | undefined;
      const beam = m.object.userData.beam as THREE.MeshBasicMaterial | undefined;
      if (!lens || !beam || !m.pivot) continue;

      m.object.position.y = m.baseY;
      if (mood === 'asleep') {
        lens.color.copy(DIM);
        beam.opacity = 0;
        m.pivot.rotation.set(0, 0, 0);
      } else if (mood === 'blinking') {
        const lit = blinkLit(t);
        lens.color.copy(lit ? TURQUOISE : HONEY);
        beam.color.copy(lens.color);
        beam.opacity = lit ? 0.35 : 0.2;
        m.pivot.rotation.set(0, beamAngle(t, SWEEP), 0);
        if (blinkClick(t - dt, t)) this.onClick({ x: p.x, y: p.y, z: p.z }, mood);
      } else {
        // Content : faisceau fixe vers le haut ; petit sautillement quand Bouli passe près.
        lens.color.copy(HONEY);
        beam.color.copy(HONEY);
        beam.opacity = 0.2;
        m.pivot.rotation.set(-Math.PI / 2, 0, 0);
        if (distance < MECHE.wakeRadius) m.object.position.y = m.baseY + Math.abs(Math.sin(time * 6)) * 0.12;
      }
    }
  }

  private aim(m: Tracked, target: THREE.Vector3): void {
    const lens = m.object.userData.lens as THREE.MeshBasicMaterial | undefined;
    const beam = m.object.userData.beam as THREE.MeshBasicMaterial | undefined;
    m.object.position.y = m.baseY;
    if (!lens || !beam || !m.pivot) return;
    lens.color.copy(HONEY);
    beam.color.copy(HONEY);
    beam.opacity = 0.45;
    // Le faisceau part le long de +Z du pivot : lookAt l'oriente vers la trappe.
    m.object.updateWorldMatrix(true, false);
    m.pivot.rotation.set(0, 0, 0);
    m.pivot.lookAt(target);
  }

  moodOf(index: number): MecheMood | undefined {
    return this.list[index]?.mood;
  }
}

/** Place le faisceau sous un pivot situé au verre de la lampe, pour pouvoir le faire balayer. */
function wrapBeam(meche: THREE.Object3D): THREE.Object3D | null {
  const beam = meche.getObjectByName('beam');
  if (!beam || !beam.parent) return null;
  const pivot = new THREE.Group();
  pivot.name = 'beam-pivot';
  const lensZ = 0.52;
  pivot.position.set(0, 0, lensZ);
  beam.parent.add(pivot);
  beam.position.z -= lensZ;
  pivot.add(beam);
  return pivot;
}
