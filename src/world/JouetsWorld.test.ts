/**
 * Simule la Boîte à jouets avec la vraie physique Rapier (Level Designer).
 * Chaque secret de rebond s'atteint par son tambour (ou sa chaîne de tambours), et pas sans.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BALL, type MoveInput } from '../game/control';
import { memoryStorage, Progress } from '../game/progress';
import { touchedSecrets } from '../game/secrets';
import type { Vec3 } from '../game/zone';
import { ZONES } from '../zones';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

const JOUETS = ZONES.find((z) => z.id === 'jouets')!;

beforeAll(async () => {
  await RAPIER.init();
});

type Control = (w: ZoneWorld) => { move: MoveInput; jump?: boolean };

/** Caméra de face (yaw 0) : l'entrée x pousse vers +X, l'entrée y vers -Z. */
const toward = (dx: number, dz: number): MoveInput => {
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, y: -dz / len };
};

function play(control: Control, seconds: number, start: [number, number, number] | Vec3): { found: string[]; end: Vec3 } {
  const world = new ZoneWorld(JOUETS, Array.isArray(start) ? { x: start[0], y: start[1], z: start[2] } : start);
  const progress = new Progress(ZONES, memoryStorage());
  const found: string[] = [];
  try {
    for (let t = 0; t < seconds; t += FIXED_DT) {
      const c = control(world);
      world.step({ move: c.move, jump: c.jump ?? false, cameraYaw: 0 });
      for (const s of touchedSecrets(JOUETS, progress, world.position, BALL.radius)) {
        progress.markFound(s.id);
        found.push(s.id);
      }
    }
    const p = world.position;
    return { found, end: { x: p.x, y: p.y, z: p.z } };
  } finally {
    world.free();
  }
}

/** Suit des points de passage [x, z] en freinant près du but ; `jump` : saut tenu tant que la fonction dit oui. */
function route(points: [number, number][], jump: (p: Vec3) => boolean = () => false, cruise = 3): Control {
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
    return { move: toward((dx / dist) * speed - v.x, (dz / dist) * speed - v.z), jump: jump(p) };
  };
}

/**
 * Élan : stick à fond le long d'un axe (comme un joueur qui fonce), avec une petite correction pour rester
 * dans l'axe du secret ; saut quand Bouli passe dans la fenêtre `jumpAt` (coordonnée le long de l'axe).
 */
function dash(axis: 'x' | 'z', sign: 1 | -1, lane: number, jumpAt?: [number, number]): Control {
  return (w) => {
    const p = w.position;
    const v = w.velocity;
    const along = axis === 'x' ? p.x : p.z;
    const side = axis === 'x' ? p.z : p.x;
    const sideV = axis === 'x' ? v.z : v.x;
    const correct = Math.max(-0.4, Math.min(0.4, (lane - side) * 0.8 - sideV * 0.3));
    const move = axis === 'x' ? toward(sign, correct) : toward(correct, sign);
    const jump = jumpAt !== undefined && along > Math.min(...jumpAt) && along < Math.max(...jumpAt);
    return { move, jump };
  };
}

const none = (r: { found: string[] }, id: string) => expect(r.found).not.toContain(id);

describe('Boîte à jouets (Rapier)', () => {
  it('15 secrets en 3 recoins de 5 : 9 de rebond, 4 cachés, 2 d’élan', () => {
    expect(JOUETS.secrets).toHaveLength(15);
    for (const nook of [1, 2, 3]) expect(JOUETS.secrets.filter((s) => s.nook === nook)).toHaveLength(5);
    expect(JOUETS.secrets.filter((s) => s.type === 'bounce')).toHaveLength(9);
    expect(JOUETS.secrets.filter((s) => s.type === 'hidden')).toHaveLength(4);
    expect(JOUETS.secrets.filter((s) => s.type === 'momentum')).toHaveLength(2);
  });

  it('rien ne se trouve par hasard : rouler tout droit 3 s depuis l’arrivée', () => {
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r = play(() => ({ move: toward(dir[0], dir[1]) }), 3, JOUETS.spawns['depuis-plancher']!);
      expect(r.found, `direction ${dir}`).toEqual([]);
    }
  });

  describe('belvédères : rampes de 22°, sans sauter', () => {
    it('circuit du Club : en tenant « avant » depuis l’arrivée', () => {
      const r = play(() => ({ move: { x: 0, y: 1 } }), 4, JOUETS.spawns['depuis-plancher']!);
      expect(r.end.y).toBeGreaterThan(4.6);
      expect(r.found).toEqual([]);
    });
    it('pile de cartons de Lucien, par la rampe de déménagement', () => {
      const r = play(route([[15.5, -36], [15.3, -38.5], [2, -38.5]]), 10, [15, 0.5, -34]);
      expect(r.end.y).toBeGreaterThan(4.6);
    });
  });

  // [id, départ, axe, sens, couloir, fenêtre de saut]
  const runs: [string, [number, number, number], 'x' | 'z', 1 | -1, number][] = [
    ['jouets-02', [-10, 0.5, 9.3], 'z', -1, -10],
    ['jouets-04', [7, 0.5, -3.8], 'z', 1, 7],
    ['jouets-03', [-1.5, 5, -6], 'x', 1, -6.2],
    ['jouets-06', [-13, 0.5, -7], 'z', -1, -13],
    ['jouets-08', [5, 0.5, -11.5], 'x', 1, -11.5],
    ['jouets-09', [-1.5, 0.5, -20], 'x', 1, -20],
    ['jouets-12', [11.9, 0.5, -22.5], 'z', -1, 11.9],
    ['jouets-14', [4, 5, -38.4], 'x', -1, -38.2],
  ];

  describe('chaque secret de rebond ou d’élan s’atteint en fonçant sur son tambour ou sa pente', () => {
    for (const [id, start, axis, sign, lane] of runs) {
      it(id, () => {
        const r = play(dash(axis, sign, lane), 8, start);
        expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain(id);
      });
    }
    // Rebond lancé : le joueur vise le cerf-volant ou l'armoire en l'air (Bouli se dirige en vol).
    it('jouets-10 : descente du circuit, tambour, cerf-volant', () => {
      // Stick à fond vers le nord, puis on freine au-dessus du cerf-volant.
      const brake = route([[0, -26]], () => false, 2);
      const r = play((w) => (w.position.z < -24.5 ? brake(w) : dash('z', -1, 0)(w)), 8, [0, 5, -4.5]);
      expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain('jouets-10');
    });
    it('jouets-13 : tambour au bord de la pile de cartons, armoire', () => {
      const r = play(route([[2, -36.5], [2, -33]], () => false, 4.5), 8, [2, 5, -39.5]);
      expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain('jouets-13');
    });
    it('jouets-15 : en haut de la chaîne, faire le tour du dernier carton', () => {
      let t = 0;
      const after = route([[12, -35.3], [10.3, -35.3]], () => false, 1.5);
      const r = play((w) => {
        t += FIXED_DT;
        return w.position.y > 9.7 && t > 1 ? after(w) : dash('z', -1, 11.9)(w);
      }, 10, [11.9, 0.5, -22.5]);
      expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain('jouets-15');
    });
  });

  describe('sans tambour ni élan, hors de portée', () => {
    it('plateaux des rebonds : sauter depuis le sol contre chacun', () => {
      none(play(route([[-10, -0.4]], () => true, 5), 6, [-14, 0.5, -1]), 'jouets-02');
      none(play(route([[7, 3.8]], () => true, 5), 6, [12, 0.5, 3]), 'jouets-04');
      none(play(route([[13.5, -11.5]], () => true, 5), 6, [12.5, 0.5, -16]), 'jouets-08');
      none(play(route([[14.8, -20]], () => true, 5), 6, [12, 0.5, -24]), 'jouets-09');
    });
    it('jouets-10 : sur le tambour sans la descente, le cerf-volant est trop loin', () => {
      none(play(route([[0, -15], [0, -27]], () => false, 5), 8, [5, 0.5, -11]), 'jouets-10');
      none(play(dash('z', -1, 0), 8, [0, 0.5, -14.2]), 'jouets-10');
    });
    it('pentes raides : départ arrêté au pied, et en biais depuis le sol (murets)', () => {
      none(play(dash('x', 1, -6.2), 6, [8.9, 0.5, -6]), 'jouets-03');
      none(play(dash('x', -1, -38.2), 6, [-8.4, 0.5, -38.4]), 'jouets-14');
      none(play(route([[11.5, -6.2], [14.6, -6.2]], () => true, 5), 8, [5, 0.5, -1]), 'jouets-03');
      none(play(route([[-9.5, -38.2], [-14.6, -38.2]], () => true, 5), 8, [-6, 0.5, -33]), 'jouets-14');
    });
  });

  // [id, départ [x, z] au sol, points de passage]
  const hidden: [string, [number, number], [number, number][]][] = [
    ['jouets-01', [-6, -6], [[-15.2, -6.5], [-15.2, -4], [-13.1, -4]]],
    ['jouets-05', [-10, 8.5], [[-12.5, 8.5], [-12.5, 5.9], [-14.6, 5.9], [-14.8, 4.3]]],
    ['jouets-07', [-6, -12], [[-9, -12], [-9, -20.5], [-6, -20.5], [-6, -16.2]]],
    ['jouets-11', [-8, -27], [[-9, -32.6], [-13.8, -32.6]]],
  ];

  describe('cachés : chaque secret caché s’atteint au sol en contournant', () => {
    for (const [id, [x, z], points] of hidden) {
      it(id, () => {
        const r = play(route(points), 14, [x, 0.5, z]);
        expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain(id);
      });
    }
  });
});
