/**
 * Simule la Malle de voyage avec la vraie physique Rapier (Level Designer).
 * Chaque secret d'élan doit s'atteindre avec de l'élan, et pas sans : c'est le thème de la région.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BALL, type MoveInput } from '../game/control';
import { keyboardFrame, padFrame, type PadState } from '../game/input';
import { memoryStorage, Progress } from '../game/progress';
import { touchedSecrets } from '../game/secrets';
import type { Vec3 } from '../game/zone';
import { ZONES } from '../zones';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

const MALLE = ZONES.find((z) => z.id === 'malle')!;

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
  const world = new ZoneWorld(MALLE, Array.isArray(start) ? { x: start[0], y: start[1], z: start[2] } : start);
  const progress = new Progress(ZONES, memoryStorage());
  const found: string[] = [];
  try {
    for (let t = 0; t < seconds; t += FIXED_DT) {
      const c = control(world);
      world.step({ move: c.move, jump: c.jump ?? false, cameraYaw: 0 });
      for (const s of touchedSecrets(MALLE, progress, world.position, BALL.radius)) {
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

const secret = (id: string) => MALLE.secrets.find((s) => s.id === id)!;

describe('Malle de voyage (Rapier)', () => {
  it('15 secrets en 3 recoins de 5 : 8 d’élan, 7 cachés', () => {
    expect(MALLE.secrets).toHaveLength(15);
    for (const nook of [1, 2, 3]) expect(MALLE.secrets.filter((s) => s.nook === nook)).toHaveLength(5);
    expect(MALLE.secrets.filter((s) => s.type === 'momentum')).toHaveLength(8);
    expect(MALLE.secrets.filter((s) => s.type === 'hidden')).toHaveLength(7);
  });

  it('rien ne se trouve par hasard : rouler tout droit 3 s depuis l’arrivée', () => {
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r = play(() => ({ move: toward(dir[0], dir[1]) }), 3, MALLE.spawns['depuis-plancher']!);
      expect(r.found, `direction ${dir}`).toEqual([]);
    }
  });

  describe('belvédères', () => {
    it('quai du Train : en tenant « avant » depuis l’arrivée, Bouli monte la rampe sans sauter (retour du GD)', () => {
      let maxY = 0;
      const r = play((w) => {
        maxY = Math.max(maxY, w.position.y);
        return { move: { x: 0, y: 1 } };
      }, 4, MALLE.spawns['depuis-plancher']!);
      expect(maxY).toBeGreaterThan(4.6);
      expect(r.found).toEqual([]);
    });
    it('aucune marche ni rien d’infranchissable dans l’axe de l’arrivée', () => {
      // En 4 s, Bouli a dépassé le haut de la rampe et roule sur le quai.
      const r = play(() => ({ move: { x: 0, y: 1 } }), 4, MALLE.spawns['depuis-plancher']!);
      expect(r.end.z).toBeLessThan(-4);
      expect(r.end.y).toBeGreaterThan(4.6);
    });
    it('dune de la Mer (4,5 m) par sa rampe, sans sauter', () => {
      const r = play(route([[14.5, -15.5], [0, -15.5], [0, -19]]), 12, [15, 0.5, -12]);
      expect(r.end.y).toBeGreaterThan(4.6);
    });
    it('sentier puis sommet de la Montagne (8 m), en roulant sans sauter', () => {
      const r = play(route([[-12, -39.6], [0.2, -39.6], [0, -41.5], [0, -52.5]]), 20, [-12, 0.5, -36.5]);
      expect(r.end.y).toBeGreaterThan(8.1);
    });
  });

  // [id, départ, axe, sens, fenêtre de saut]
  const runs: [string, [number, number, number], 'x' | 'z', 1 | -1, [number, number] | undefined][] = [
    ['malle-02', [1.5, 5, -6], 'x', -1, [-7.33, -6.95]],
    ['malle-05', [-1.5, 5, -6], 'x', 1, undefined],
    ['malle-07', [1.5, 5, -19], 'x', -1, [-8.33, -7.95]],
    ['malle-09', [-1.5, 5, -19], 'x', 1, undefined],
    ['malle-10', [0, 5, -17.5], 'z', -1, [-26.33, -25.95]],
    ['malle-14', [-1.5, 8.5, -52.5], 'x', 1, [7.39, 7.77]],
    ['malle-11', [1.5, 8.5, -52.5], 'x', -1, undefined],
    ['malle-15', [-0.5, 4.5, -39.6], 'x', 1, undefined],
  ];

  describe('élan : chaque secret d’élan s’atteint en fonçant depuis le haut', () => {
    for (const [id, start, axis, sign, jumpAt] of runs) {
      it(id, () => {
        const s = secret(id);
        const lane = axis === 'x' ? s.position.z : s.position.x;
        const r = play(dash(axis, sign, lane, jumpAt), 8, start);
        expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain(id);
      });
    }
  });

  describe('sans élan, les secrets d’élan restent hors de portée', () => {
    const none = (r: { found: string[] }, id: string) => expect(r.found).not.toContain(id);
    it('vides : départ arrêté sur la lèvre, saut au bord', () => {
      none(play(dash('x', -1, -6.2, [-7.33, -7.1]), 5, [-6.5, 2.5, -6]), 'malle-02');
      none(play(dash('x', -1, -19.2, [-8.33, -8.1]), 5, [-6.6, 2.5, -19]), 'malle-07');
      none(play(dash('z', -1, 0, [-26.33, -26.1]), 5, [0, 2.5, -25.5]), 'malle-10');
      none(play(dash('x', 1, -52.6, [7.55, 7.77]), 5, [7.0, 4.5, -52.5]), 'malle-14');
    });
    it('vides : en fonçant sans sauter, Bouli tombe', () => {
      none(play(dash('x', -1, -6.2), 8, [1.5, 5, -6]), 'malle-02');
      none(play(dash('x', 1, -52.6), 8, [-1.5, 8.5, -52.5]), 'malle-14');
    });
    it('pentes raides : départ arrêté au pied, stick à fond', () => {
      none(play(dash('x', 1, -6.2), 6, [8.9, 0.5, -6]), 'malle-05');
      none(play(dash('x', 1, -19.6), 6, [8.9, 0.5, -19]), 'malle-09');
      none(play(dash('x', -1, -52.6), 6, [-7.2, 4.5, -52.5]), 'malle-11');
      none(play(dash('x', 1, -39.8), 6, [7.4, 0.5, -39.6]), 'malle-15');
    });
    it('pentes raides : impossible d’y entrer en biais depuis le sol (murets)', () => {
      none(play(route([[11.5, -6.2], [14.6, -6.2]], () => false, 5), 8, [5, 0.5, 6]), 'malle-05');
      none(play(route([[11.5, -19.6], [13.8, -19.6]], () => false, 5), 8, [3, 0.5, -12]), 'malle-09');
      none(play(route([[10, -39.8], [12.7, -39.8]], () => false, 5), 8, [5, 0.5, -45]), 'malle-15');
    });
    it('murets des pentes raides : hors de portée d’un saut depuis le sol (retour QA)', () => {
      // Cas de la QA : départ (11 ; -12), pousser vers -Z et sauter près du muret, puis viser le rebord.
      for (const [id, zc, ledgeX] of [['malle-05', -6, 14.6], ['malle-09', -19, 13.8], ['malle-15', -39.6, 12.7]] as const) {
        for (const side of [-1, 1]) {
          for (let x = 7.5; x <= 12.5; x += 1) {
            const z0 = zc + side * 5;
            let t = 0;
            const ctrl: Control = (w) => {
              t += FIXED_DT;
              const p = w.position;
              // 2 s contre le muret en sautant, puis 3 s vers le rebord en sautant toujours.
              if (t < 2) return { move: toward(0, -side), jump: Math.abs(p.z - zc) < 2.6 };
              return { move: toward(ledgeX - p.x, zc - p.z), jump: true };
            };
            const r = play(ctrl, 5, [x, 0.5, z0]);
            expect(r.found, `${id} depuis (${x} ; ${z0})`).not.toContain(id);
            expect(r.end.y, `${id} : posé sur un muret depuis (${x} ; ${z0})`).toBeLessThan(3);
          }
        }
      }
    });
    it('aucun raccourci depuis le sol ou le sentier', () => {
      // Du sol, sauter contre les plateaux d'arrivée (2 m et plus).
      none(play(route([[-14.5, -6.2]], () => true, 5), 6, [-10, 0.5, -6]), 'malle-02');
      none(play(route([[-14.8, -19.2]], () => true, 5), 6, [-11, 0.5, -24]), 'malle-07');
      none(play(route([[0, -32.9]], () => true, 5), 6, [0, 0.5, -29]), 'malle-10');
      // Du palier (4 m) ou des rampes du sentier de la Montagne, vers le plateau de malle-10 (falaise).
      none(play(dash('z', 1, 0, [-38.6, -38.1]), 5, [0, 4.5, -40.8]), 'malle-10');
      none(play(dash('z', 1, -1, [-39, -38.4]), 5, [-4, 3.3, -39.6]), 'malle-10');
      none(play(dash('z', 1, 1, [-39, -38.4]), 5, [3, 3.4, -39.6]), 'malle-10');
    });
  });

  // [id, départ [x, z] au sol, points de passage]
  const hidden: [string, [number, number], [number, number][]][] = [
    ['malle-01', [0, 7.5], [[-3, 8], [-6, 4], [-6, -0.5], [-10, -0.5], [-10, 1.8]]],
    ['malle-03', [0, 7.5], [[10, 7.5], [13, 3], [13, -2.4]]],
    ['malle-04', [0, 7.5], [[10, 7.5], [13, 4], [13, -1.5], [15.2, -1.5], [15.2, -3.6]]],
    ['malle-06', [-4, -14], [[-7.4, -15], [-7.4, -19.4]]],
    ['malle-08', [4, -24], [[4, -32], [8, -32], [8, -27.6]]],
    ['malle-12', [-4, -37], [[-12, -37], [-12, -42], [-8.4, -42], [-8.4, -44.3]]],
    ['malle-13', [8, -34], [[15.2, -34.5], [15.2, -40.4]]],
  ];

  describe('cachés : chaque secret caché s’atteint au sol en contournant (malle-04 : par-dessous le wagon)', () => {
    for (const [id, [x, z], points] of hidden) {
      it(id, () => {
        const r = play(route(points), 14, [x, 0.5, z]);
        expect(r.found, `arrivée ${JSON.stringify(r.end)}`).toContain(id);
      });
    }
  });

  describe('manette : stick à fond = clavier (demande du Game Director)', () => {
    const pad = (x: number, y: number): PadState => ({ axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, () => false) });
    it('stick à fond vers la gauche donne la même entrée que la touche Q / A', () => {
      const stick = padFrame(pad(-1, 0), new Set(), 1 / 60).move;
      const key = keyboardFrame(new Set(['KeyA']), new Set()).move;
      expect(stick.x).toBeCloseTo(key.x);
      expect(stick.y).toBeCloseTo(key.y);
    });
    it('stick réel un peu en dessous de 1 (0,97 et légère dérive) : le saut de malle-02 passe quand même', () => {
      const base = dash('x', -1, -6.2, [-7.33, -6.95]);
      const viaPad: Control = (w) => {
        const c = base(w);
        // Le stick physique : axe y inversé, amplitude 0,97 au lieu de 1.
        const m = padFrame(pad(c.move.x * 0.97, -c.move.y * 0.97), new Set(), 1 / 60).move;
        return { move: m, jump: c.jump };
      };
      expect(play(viaPad, 8, [1.5, 5, -6]).found).toContain('malle-02');
    });
  });
});
