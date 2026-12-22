/**
 * Contrôles physiques des niveaux, avec la vraie physique Rapier (utilisés par src/zones/levels.test.ts).
 * Rapier doit être initialisé avant l'appel.
 *
 * Ce n'est pas une preuve qu'un secret est atteignable (il faudrait jouer le chemin) ; on attrape les
 * casses courantes : point d'arrivée dans le vide ou dans un mur, secret enfoui dans un bloc, secret
 * sans aucune place pour Bouli autour, secret au-dessus du vide.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BALL } from '../game/control';
import type { LevelIssue } from '../game/levelCheck';
import { SECRET_RADIUS } from '../game/secrets';
import { inBox, type Vec3, type Zone } from '../game/zone';
import { ZoneWorld } from './ZoneWorld';

const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };
/** Durée de la chute d'essai depuis un point d'arrivée. */
const SETTLE_STEPS = 120;
/** Directions testées autour d'un secret pour y loger Bouli. */
const AROUND: Vec3[] = (() => {
  const dirs: Vec3[] = [];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        if (i === 0 && j === 0 && k === 0) continue;
        const n = Math.hypot(i, j, k);
        dirs.push({ x: i / n, y: j / n, z: k / n });
      }
  return dirs;
})();

export function checkZonePhysics(zone: Zone): LevelIssue[] {
  const issues: LevelIssue[] = [];
  const add = (message: string): void => void issues.push({ zone: zone.id, severity: zone.draft ? 'warning' : 'error', message });

  for (const [name, at] of Object.entries(zone.spawns)) {
    if (zone.portals.some((p) => inBox(p.center, p.size, at))) add(`point d'arrivée « ${name} » dans une boîte de portail`);
    const w = new ZoneWorld(zone, at, () => false);
    try {
      let fell = false;
      for (let i = 0; i < SETTLE_STEPS; i++) {
        if (w.step({ move: { x: 0, y: 0 }, jump: false, cameraYaw: 0 }).includes('respawn')) fell = true;
      }
      if (fell) add(`point d'arrivée « ${name} » : Bouli tombe dans le vide`);
      else if (!w.grounded) add(`point d'arrivée « ${name} » : Bouli ne se pose sur aucun sol`);
    } finally {
      w.free();
    }
  }

  // Tous les interrupteurs activés : ponts et passages présents.
  const w = new ZoneWorld(zone, zone.spawns.default, () => true);
  try {
    w.world.step();
    const solidAt = (p: Vec3, radius: number): boolean =>
      w.world.intersectionWithShape(p, IDENTITY, new RAPIER.Ball(radius), undefined, undefined, undefined, w.ball) !== null;
    const reach = BALL.radius + SECRET_RADIUS - 0.05;

    for (const s of zone.secrets) {
      const p = s.position;
      if (solidAt(p, 0.01)) {
        add(`secret « ${s.id} » enfoui dans un bloc`);
        continue;
      }
      const room = !solidAt(p, BALL.radius) || AROUND.some((d) => !solidAt({ x: p.x + d.x * reach, y: p.y + d.y * reach, z: p.z + d.z * reach }, BALL.radius));
      if (!room) add(`secret « ${s.id} » : aucune place pour Bouli autour, il ne peut pas le toucher`);
      const below = w.world.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), p.y - zone.killY, true, undefined, undefined, undefined, w.ball);
      if (!below) issues.push({ zone: zone.id, severity: 'warning', message: `secret « ${s.id} » au-dessus du vide (aucun sol dessous)` });
    }
  } finally {
    w.free();
  }
  return issues;
}
