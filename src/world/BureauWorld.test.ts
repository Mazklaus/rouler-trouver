/**
 * Simule le Bureau-tiroirs avec la vraie physique Rapier (Level Designer).
 * Les déclencheurs sont détectés comme dans le jeu (GameScene) : chaque secret s'atteint par son
 * déclencheur (ou sa mécanique), et pas sans.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BALL, type MoveInput } from '../game/control';
import { memoryStorage, Progress } from '../game/progress';
import { touchedSecrets } from '../game/secrets';
import { activates } from '../game/switches';
import { inBox, type Vec3 } from '../game/zone';
import { ZONES } from '../zones';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

const BUREAU = ZONES.find((z) => z.id === 'bureau')!;
const P = 3;

beforeAll(async () => {
  await RAPIER.init();
});

type Control = (w: ZoneWorld, on: Set<string>) => { move: MoveInput; jump?: boolean };

/** Caméra de face (yaw 0) : l'entrée x pousse vers +X, l'entrée y vers -Z. */
const toward = (dx: number, dz: number): MoveInput => {
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, y: -dz / len };
};

interface Run {
  found: string[];
  pressed: string[];
  end: Vec3;
}

function play(control: Control, seconds: number, start: [number, number, number], preOn: string[] = []): Run {
  const on = new Set(preOn);
  const world = new ZoneWorld(BUREAU, { x: start[0], y: start[1], z: start[2] }, (id) => on.has(id));
  const progress = new Progress(ZONES, memoryStorage());
  for (const id of preOn) progress.pressSwitch(id);
  const found: string[] = [];
  const pressed: string[] = [];
  try {
    for (let t = 0; t < seconds; t += FIXED_DT) {
      const c = control(world, on);
      world.step({ move: c.move, jump: c.jump ?? false, cameraYaw: 0 });
      const p = world.position;
      for (const s of BUREAU.switches) {
        if (on.has(s.id)) continue;
        const r2 = 2 * BALL.radius;
        const touching = inBox(s.position, { x: s.size.x + r2, y: s.size.y + r2, z: s.size.z + r2 }, p);
        const onTop = touching && world.grounded && p.y > s.position.y + s.size.y / 2;
        if (activates({ id: s.id, kind: s.kind, position: s.position, ...(s.pushDir && { pushDir: s.pushDir }) }, { onTop, touching, velocity: world.velocity })) {
          on.add(s.id);
          pressed.push(s.id);
          progress.pressSwitch(s.id);
          world.enableSwitch(s.id);
        }
      }
      for (const s of touchedSecrets(BUREAU, progress, p, BALL.radius)) {
        progress.markFound(s.id);
        found.push(s.id);
      }
    }
    const p = world.position;
    return { found, pressed, end: { x: p.x, y: p.y, z: p.z } };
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

/** Élan : stick à fond le long d'un axe, avec une petite correction de couloir ; saut dans la fenêtre `jumpAt`. */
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

/** Enchaîne deux pilotages : le second prend la main dès que `until` est vrai. */
function then(a: Control, until: (p: Vec3, on: Set<string>) => boolean, b: Control): Control {
  let switched = false;
  return (w, on) => {
    if (!switched && until(w.position, on)) switched = true;
    return switched ? b(w, on) : a(w, on);
  };
}

const SPAWN = BUREAU.spawns['depuis-plancher']! as unknown as Vec3;
const spawn: [number, number, number] = [SPAWN.x, SPAWN.y, SPAWN.z];

describe('Bureau-tiroirs (Rapier)', () => {
  it('15 secrets en 3 recoins de 5 : 8 déclencheurs, 4 cachés, 2 rebonds, 1 élan', () => {
    expect(BUREAU.secrets).toHaveLength(15);
    for (const nook of [1, 2, 3]) expect(BUREAU.secrets.filter((s) => s.nook === nook)).toHaveLength(5);
    expect(BUREAU.secrets.filter((s) => s.type === 'trigger')).toHaveLength(8);
    expect(BUREAU.secrets.filter((s) => s.type === 'hidden')).toHaveLength(4);
    expect(BUREAU.secrets.filter((s) => s.type === 'bounce')).toHaveLength(2);
    expect(BUREAU.secrets.filter((s) => s.type === 'momentum')).toHaveLength(1);
    // Chaque secret déclencheur attend un interrupteur.
    for (const s of BUREAU.secrets.filter((x) => x.type === 'trigger')) expect(s.requires, s.id).toBeDefined();
  });

  it('rien ne se trouve par hasard : rouler tout droit 3 s depuis l’arrivée', () => {
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r = play(() => ({ move: toward(dir[0], dir[1]) }), 3, spawn);
      expect(r.found, `direction ${dir}`).toEqual([]);
    }
  });

  describe('recoin 1 : la Trousse', () => {
    it('01 : derrière le cartable, par la fente ouverte à l’est', () => {
      const r = play(route([[-11, 2.3], [-15.2, 2.3]]), 6, [-9, P + 0.5, 2.3]);
      expect(r.found).toContain('bureau-01');
    });
    it('03 : sous la trousse, par l’entrée nord', () => {
      const r = play(route([[13, 2], [13, 4.6], [13.9, 5.3]]), 6, [13, P + 0.5, 1]);
      expect(r.found).toContain('bureau-03');
    });
    it('02 : la plaque du cahier ouvre la trousse, on saute contre son bout ouest', () => {
      const r = play(route([[3, 3], [3, 5], [9.6, 5]], (p) => p.x > 9.2), 9, [1, P + 0.5, 3]);
      expect(r.pressed).toContain('plaque-cahier');
      expect(r.found).toContain('bureau-02');
    });
    it('02 : sans la plaque, rien dans la trousse', () => {
      const r = play(route([[3, 5.5], [9.6, 5]], (p) => p.x > 9.2), 9, [1, P + 0.5, 5.5]);
      expect(r.found).not.toContain('bureau-02');
    });
    it('04 : le tambour mène sur le pot à crayons', () => {
      const r = play(dash('z', -1, -9), 4, [-9, P + 0.5, 1.8]);
      expect(r.found).toContain('bureau-04');
    });
    it('05 : le bouton abaisse la règle, on traverse vers l’îlot', () => {
      const r = play(route([[2.5, -8], [4, -6], [15, -6]], () => false, 2.5), 14, [1, P + 0.5, -8]);
      expect(r.pressed).toContain('bouton-regle');
      expect(r.found).toContain('bureau-05');
    });
    it('05 : sans le bouton, Bouli tombe dans le tiroir et remonte par la rampe', () => {
      const r = play(route([[4, -6], [15, -6]], () => false, 2.5), 8, [3, P + 0.5, -6]);
      expect(r.found).not.toContain('bureau-05');
      const back = play(route([[11, -1], [5, -1]]), 6, [12.5, 0.5, -1]);
      expect(back.end.y).toBeGreaterThan(P);
    });
  });

  describe('recoin 2 : le Tiroir du carnet', () => {
    it('09 : la pile de livres se monte en roulant', () => {
      const r = play(route([[-4.5, -20.5], [4.5, -20.5]]), 8, [-4.5, P + 0.5, -22.5]);
      expect(r.end.y).toBeGreaterThan(P + 3.4);
    });
    it('09 : descente, saut au bord du tiroir, îlot de l’encrier', () => {
      const r = play(dash('x', -1, -18, [-5.2, -4.4]), 4, [4.6, P + 3.5, -18]);
      expect(r.found).toContain('bureau-09');
    });
    it('09 : sans élan depuis le bord, le saut est trop court', () => {
      const r = play(dash('x', -1, -18, [-5.2, -4.4]), 4, [-3.2, P + 0.5, -18]);
      expect(r.found).not.toContain('bureau-09');
    });
    it('06 : la plaque au fond du tiroir ouvre la boîte de bons points', () => {
      const r = play(route([[-4.5, -13], [-12, -13], [-8, -21], [-8, -22.2], [-13.3, -16], [-13.3, -13], [-4.5, -13], [-4, -25], [-11.0, -26]]), 30, [-3, P + 0.5, -13]);
      expect(r.pressed).toContain('plaque-tiroir');
      expect(r.found).toContain('bureau-06');
    });
    it('07 : sous la couverture du carnet, par l’est', () => {
      const r = play(route([[-8, -30.5], [-11.6, -30.5]]), 6, [-7, P + 0.5, -30.5]);
      expect(r.found).toContain('bureau-07');
    });
    it('08 : le levier poussé lancé tourne la page, l’alcôve s’ouvre', () => {
      const r = play(then(dash('x', 1, -26.5), (p) => p.x > -5.6, route([[-2, -26.8], [-2, -32.5]])), 10, [-11, P + 0.5, -26.5]);
      expect(r.pressed).toContain('levier-page');
      expect(r.found).toContain('bureau-08');
    });
    it('08 : la page fermée barre l’alcôve', () => {
      const r = play(route([[-2, -26], [-2, -32.5]]), 6, [-2, P + 0.5, -24]);
      expect(r.found).not.toContain('bureau-08');
    });
    it('10 : sauter sur la gomme, puis contre le rebord : le bouton déplie le compas', () => {
      const ctl = then(
        route([[2.3, -26.5], [2.3, -29.3]], (p) => p.z < -27.6),
        (p) => p.y > P + 1.1,
        (w) => ({ move: toward(0, -1), jump: w.position.y > P + 1.1 }),
      );
      const r = play(ctl, 5, [2.3, P + 0.5, -25.5]);
      expect(r.pressed).toContain('bouton-compas');
    });
    it('10 : le compas déplié monte au rebord', () => {
      const r = play(route([[4.15, -24], [4.15, -31.5], [4, -32.4]]), 10, [4.15, P + 0.5, -23], ['bouton-compas']);
      expect(r.found).toContain('bureau-10');
    });
    it('10 : depuis le plateau, le bouton est trop haut', () => {
      const r = play(route([[2.3, -30.4]], () => true), 4, [0.8, P + 0.5, -30.4]);
      expect(r.pressed).not.toContain('bouton-compas');
    });
  });

  describe('recoin 3 : le Tiroir du collège', () => {
    it('13 : le levier au bas de la rampe ouvre la boîte aux lettres', () => {
      const r = play(then(dash('z', -1, 15), (p) => p.z < -30.8, route([[12.5, -31], [11.6, -30.3]])), 8, [15, P + 0.5, -20.5]);
      expect(r.pressed).toContain('levier-lettres');
      expect(r.found).toContain('bureau-13');
    });
    it('11 : plaque A, la rampe apparaît, plaque B sur le rebord, le classeur s’ouvre', () => {
      const r = play(
        route([[12.8, -30.3], [15.3, -31], [15.3, -32.5], [9, -32.5], [7, -33.2], [9.5, -32.5], [15.2, -32.5], [15.2, -30.8], [12.5, -28.7], [8.2, -28.7], [8.2, -23.5], [11.4, -23.5], [11.4, -24.3]]),
        40,
        [12, 0.5, -29],
      );
      expect(r.pressed).toEqual(expect.arrayContaining(['plaque-a', 'plaque-b']));
      expect(r.found).toContain('bureau-11');
    });
    it('11 : sans la plaque A, le rebord ne se monte pas', () => {
      const r = play(route([[15.3, -32.5], [7, -33.2]], (p) => p.x < 10), 8, [15.3, 0.5, -31]);
      expect(r.pressed).not.toContain('plaque-b');
    });
    it('12 : derrière le classeur, par la poche ouverte à l’ouest', () => {
      const r = play(route([[8.2, -23.4], [8.2, -27], [13.1, -27]]), 10, [10, 0.5, -23.2]);
      expect(r.found).toContain('bureau-12');
    });
    it('15 : le tambour du rebord mène sur l’agenda, le bouton l’ouvre', () => {
      const r = play(
        then(dash('z', 1, 7.5), (p) => p.y > 6.5 && p.z > -29.2, route([[6.75, -27]])),
        6,
        [7.5, 2.8, -33.3],
        ['plaque-a', 'plaque-b'],
      );
      expect(r.pressed).toContain('bouton-agenda');
      const g = play(route([[8.1, -27.8]]), 4, [8.1, 0.5, -24], ['plaque-a', 'plaque-b', 'bouton-agenda']);
      expect(g.found).toContain('bureau-15');
    });
    it('14 : chaîne de deux tambours vers le dessus de l’abat-jour', () => {
      // Élan vers le tambour A, puis on se pose au milieu du plot (tambour B), puis on vise l'abat-jour.
      const ctl = then(dash('x', 1, -14), (p) => p.y > P + 1.5, then(route([[11.8, -14]]), (p) => p.y > P + 7.2, route([[14.7, -14]])));
      const r = play(ctl, 8, [4.2, P + 0.5, -14]);
      expect(r.found).toContain('bureau-14');
    });
    it('14 : du tambour A, on ne rejoint pas l’îlot de la règle sans le pont', () => {
      const r = play(then(dash('x', 1, -14), (p) => p.x > 7.2, (w) => ({ move: toward(15 - w.position.x, -6 - w.position.z) })), 6, [4.2, P + 0.5, -14]);
      expect(r.found).not.toContain('bureau-05');
    });
  });
});
