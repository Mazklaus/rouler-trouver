/** Séquence de fin dans le Plancher, avec la vraie physique : Bouli atteint le bord de la lumière et y reste. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { ENDING, endingFrame, ENDING_TOTAL, steerToward } from '../game/ending';
import { ZONES } from '../zones';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

beforeAll(async () => {
  await RAPIER.init();
});

const home = ZONES.find((z) => z.trapdoor);

/** Joue la séquence comme GameScene.endingStep, depuis `start`. */
function play(start: { x: number; y: number; z: number }) {
  const trap = home!.trapdoor!;
  const world = new ZoneWorld(home!, start);
  // Comme GameScene.startEnding : trop loin, Bouli est posé au point d'arrivée de la trappe.
  if (Math.hypot(start.x - trap.edge.x, start.z - trap.edge.z) > ENDING.reach) world.placeAt(home!.spawns[trap.spawn]!);
  let arrivedAt: number | null = null;
  let spinStart: { x: number; z: number } | null = null;
  for (let t = 0; t < ENDING_TOTAL; t += FIXED_DT) {
    const f = endingFrame(t);
    const p = world.position;
    if (arrivedAt === null && Math.hypot(p.x - trap.edge.x, p.z - trap.edge.z) < ENDING.arrive + 0.1) arrivedAt = t;
    if (f.phase === 'spin' && !spinStart) spinStart = { x: p.x, z: p.z };
    const move = f.phase === 'roll' ? steerToward(p, trap.edge) : { x: 0, y: 0 };
    if (f.phase === 'spin') world.spin(ENDING.spinRate);
    world.step({ move, jump: false, cameraYaw: 0 });
  }
  const end = world.position;
  return { arrivedAt, end, spinDrift: spinStart ? Math.hypot(end.x - spinStart.x, end.z - spinStart.z) : Infinity };
}

describe('fin douce dans le Plancher', () => {
  it('une seule zone a la trappe, et c’est le Plancher', () => {
    expect(ZONES.filter((z) => z.trapdoor).map((z) => z.id)).toEqual(['plancher']);
  });

  it.each(['vers-trappe', 'default'])('depuis « %s », Bouli roule au bord de la lumière et y tourne sur lui-même', (spawn) => {
    const r = play(home!.spawns[spawn]!);
    expect(r.arrivedAt).not.toBeNull();
    expect(r.arrivedAt!).toBeLessThan(ENDING.light + ENDING.open + ENDING.roll);
    const edge = home!.trapdoor!.edge;
    expect(Math.hypot(r.end.x - edge.x, r.end.z - edge.z)).toBeLessThan(0.8);
    expect(r.spinDrift).toBeLessThan(0.4);
    expect(r.end.y).toBeGreaterThan(0);
  });
});
