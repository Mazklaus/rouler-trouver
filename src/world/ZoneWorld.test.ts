/** Simule le Plancher (hub) avec la vraie physique Rapier : chaque secret doit être atteignable depuis le départ. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BALL, type MoveInput } from '../game/control';
import { memoryStorage, Progress } from '../game/progress';
import { touchedSecrets } from '../game/secrets';
import { ZONES } from '../zones';
import { FIXED_DT, ZoneWorld, type StepEvent } from './ZoneWorld';

const PLANCHER = ZONES.find((z) => z.id === 'plancher')!;

beforeAll(async () => {
  await RAPIER.init();
});

interface Run {
  found: string[];
  events: StepEvent[];
  world: ZoneWorld;
}

type Control = (w: ZoneWorld) => { move: MoveInput; jump?: boolean };

/** Caméra de face (yaw 0) : l'entrée x pousse vers +X, l'entrée y vers -Z. */
const toward = (dx: number, dz: number): MoveInput => {
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, y: -dz / len };
};

function play(control: Control, seconds: number, start = PLANCHER.spawns['default']!): Run {
  const world = new ZoneWorld(PLANCHER, start);
  const progress = new Progress(ZONES, memoryStorage());
  const found: string[] = [];
  const events: StepEvent[] = [];
  for (let t = 0; t < seconds; t += FIXED_DT) {
    const c = control(world);
    events.push(...world.step({ move: c.move, jump: c.jump ?? false, cameraYaw: 0 }));
    for (const s of touchedSecrets(PLANCHER, progress, world.position, BALL.radius)) {
      progress.markFound(s.id);
      found.push(s.id);
    }
  }
  return { found, events, world };
}

/**
 * Suit des points de passage [x, z] en pilotant comme un joueur prudent : vise une vitesse qui baisse
 * près du but (freinage avec la touche opposée). `jumpNear` saute quand Bouli passe près de ce point.
 */
function route(points: [number, number][], jumpNear?: [number, number], cruise = 3): Control {
  let i = 0;
  return (w) => {
    const p = w.position;
    const v = w.velocity;
    let t = points[i]!;
    if (i < points.length - 1 && Math.hypot(t[0] - p.x, t[1] - p.z) < 0.6) t = points[++i]!;
    const dx = t[0] - p.x;
    const dz = t[1] - p.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = Math.min(cruise, dist * 1.5);
    const wantX = (dx / dist) * speed - v.x;
    const wantZ = (dz / dist) * speed - v.z;
    const jump = jumpNear !== undefined && Math.hypot(jumpNear[0] - p.x, jumpNear[1] - p.z) < 0.5;
    return { move: toward(wantX, wantZ), jump };
  };
}

describe('Plancher (Rapier)', () => {
  it('a 6 secrets, tous cachés, en 2 recoins de 3', () => {
    expect(PLANCHER.secrets).toHaveLength(6);
    expect(PLANCHER.secrets.every((s) => s.type === 'hidden')).toBe(true);
    expect(PLANCHER.secrets.filter((s) => s.nook === 1)).toHaveLength(3);
  });

  it('la boule roule et garde de la vitesse sur le plat', () => {
    const r = play(() => ({ move: { x: 1, y: 0 } }), 1.5);
    expect(r.world.velocity.x).toBeGreaterThan(3);
  });

  it('S1 : le panneau dans le trou du rouleau de ficelle, en sautant dessus', () => {
    const r = play(route([[6.5, 4], [6.5, 1.5]], [6.5, 2.7]), 8);
    expect(r.found).toContain('plancher-01');
  });

  it('S1 : en roulant autour du rouleau sans sauter, on ne le touche pas', () => {
    const r = play(route([[6.5, 4], [6.5, 1.5]]), 8);
    expect(r.found).not.toContain('plancher-01');
  });

  it('S2 : le ticket sous les livres qui dépassent, au dos de la pile (on entre par le nord)', () => {
    const r = play(route([[-5, 1.5], [-5, 3.7]]), 8);
    expect(r.found).toContain('plancher-02');
  });

  it('S2 : les serre-livres ferment les côtés', () => {
    const r = play(route([[-7.5, 2], [-7.5, 3.7], [-5, 3.7]]), 8);
    expect(r.found).not.toContain('plancher-02');
  });

  it('S3 : la clé sous le tabouret, en entrant par le sud (barreaux sur les trois autres côtés)', () => {
    const r = play(route([[5, 0.5], [5, -2.3]]), 6);
    expect(r.found).toContain('plancher-06');
  });

  it('S3 : par l’ouest, le barreau arrête Bouli', () => {
    const r = play(route([[2, -2.3], [5, -2.3]]), 6);
    expect(r.found).not.toContain('plancher-06');
  });

  it('S4 : la boîte à boutons, au fond de la fente entre les deux cartons', () => {
    const r = play(route([[9.55, -6], [9.5, -13.3]]), 10);
    expect(r.found).toContain('plancher-04');
  });

  it('S5 : la photo sur le panier, avec le petit saut', () => {
    const r = play(route([[-5, -6], [-5, -10]], [-5, -8.4]), 8);
    expect(r.found).toContain('plancher-03');
  });

  it('S5 : sans saut, le panier ne se monte pas', () => {
    const r = play(route([[-5, -6], [-5, -10]]), 8);
    expect(r.found).not.toContain('plancher-03');
  });

  it('S6 : le plan du royaume, en montant la règle sur la caisse', () => {
    const r = play(route([[4.3, -7], [4.3, -12.5], [-1.2, -12.5], [-1.5, -13.1]]), 14);
    expect(r.found).toContain('plancher-05');
  });

  it('les murs retiennent Bouli dans le grenier', () => {
    const r = play(() => ({ move: { x: 0, y: -1 }, jump: true }), 8);
    expect(r.world.position.z).toBeLessThan(14);
    expect(r.events).not.toContain('respawn');
  });
});

describe('ZoneWorld', () => {
  it('signale atterrissage et matière du sol (feutre du tapis)', () => {
    const r = play(() => ({ move: { x: 0, y: 0 } }), 1.5, { x: 0, y: 3, z: 0 });
    expect(r.events).toContain('land');
    expect(r.world.surface).toBe('felt');
    expect(r.world.lastImpact).toBeGreaterThan(3);
    r.world.free();
  });

  it("démarre au point d'apparition demandé", () => {
    const w = new ZoneWorld(PLANCHER, PLANCHER.spawns['depuis-malle']);
    expect(w.position.x).toBeCloseTo(9.5);
    w.free();
  });
});

describe('Plancher : rien ne se trouve par hasard', () => {
  it('rouler tout droit depuis le départ, dans les 4 directions, ne trouve aucun secret en 3 s', () => {
    for (const move of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const r = play(() => ({ move }), 3);
      expect(r.found, JSON.stringify(move)).toEqual([]);
    }
  });
});
