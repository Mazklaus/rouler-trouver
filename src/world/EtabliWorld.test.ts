/**
 * Simule l'Établi avec la vraie physique Rapier (Level Designer).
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

const ETABLI = ZONES.find((z) => z.id === 'etabli')!;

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
  const world = new ZoneWorld(ETABLI, { x: start[0], y: start[1], z: start[2] }, (id) => on.has(id));
  const progress = new Progress(ZONES, memoryStorage());
  for (const id of preOn) progress.pressSwitch(id);
  const found: string[] = [];
  const pressed: string[] = [];
  try {
    for (let t = 0; t < seconds; t += FIXED_DT) {
      const c = control(world, on);
      world.step({ move: c.move, jump: c.jump ?? false, cameraYaw: 0 });
      const p = world.position;
      for (const s of ETABLI.switches) {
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
      for (const s of touchedSecrets(ETABLI, progress, p, BALL.radius)) {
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

const SPAWN = ETABLI.spawns['depuis-plancher']! as unknown as Vec3;
const spawn: [number, number, number] = [SPAWN.x, SPAWN.y, SPAWN.z];


describe('Établi (Rapier)', () => {
  it('15 secrets en 3 recoins de 5 : 9 combinaisons, 3 cachés, 1 élan, 1 rebond, 1 déclencheur', () => {
    expect(ETABLI.secrets).toHaveLength(15);
    for (const nook of [1, 2, 3]) expect(ETABLI.secrets.filter((s) => s.nook === nook)).toHaveLength(5);
    const count = (t: string) => ETABLI.secrets.filter((s) => s.type === t).length;
    expect([count('combo'), count('hidden'), count('momentum'), count('bounce'), count('trigger')]).toEqual([9, 3, 1, 1, 1]);
  });

  it('rien ne se trouve par hasard : rouler tout droit 3 s depuis l’arrivée', () => {
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r = play(() => ({ move: toward(dir[0], dir[1]) }), 3, spawn);
      expect(r.found, `direction ${dir}`).toEqual([]);
    }
  });

  describe('recoin 1 : l’Atelier', () => {
    it('01 : sous le tablier, par l’est', () => {
      const r = play(route([[-17, 0.8], [-19.4, 0.6]]), 6, [-14, 0.5, 0.8]);
      expect(r.found).toContain('etabli-01');
    });
    it('02 : la plaque ouvre la boîte à vis, le tambour fait sauter dedans', () => {
      const r = play(then(route([[-6, 2.5], [-12, 5.5], [-12, 4]]), (p, on) => on.has('plaque-vis') && p.x < -11.4 && p.z < 4.6, then(dash('z', -1, -12), (p) => p.y > 2.5, route([[-12, -1.5]]))), 10, [-4, 0.5, 4]);
      expect(r.pressed).toContain('plaque-vis');
      expect(r.found).toContain('etabli-02');
    });
    it('02 : sans la plaque, le couvercle reste fermé', () => {
      const r = play(then(dash('z', -1, -12), (p) => p.y > 2.5, route([[-12, -1.5]])), 6, [-12, 0.5, 5.5]);
      expect(r.found).not.toContain('etabli-02');
    });
    it('03 : descente du rack, saut lancé jusqu’au bouton', () => {
      const r = play(dash('x', -1, -8, [10.8, 11.4]), 5, [19, 6, -8]);
      expect(r.pressed).toContain('bouton-marteau');
    });
    it('03 : sans la descente, le saut est trop court', () => {
      const r = play(dash('x', -1, -6.2, [10.9, 11.4]), 5, [17.5, 3.5, -6.2]);
      expect(r.pressed).not.toContain('bouton-marteau');
    });
    it('03 : le marteau tombé fait un pont vers la gemme', () => {
      const r = play(route([[-3.5, -8]]), 6, [5, 3.5, -8], ['bouton-marteau']);
      expect(r.found).toContain('etabli-03');
      const no = play(route([[0.3, -9], [-3.5, -8]]), 6, [4.5, 3.5, -9.1]);
      expect(no.found).not.toContain('etabli-03');
    });
    it('04 : le levier poussé lancé incline la planche, le pot roule au fond de la fente', () => {
      const r = play(then(dash('x', 1, 7), (_p, on) => on.has('levier-colle'), route([[7, 4.5], [15.5, 4.5], [15.5, 7], [18.3, 7]])), 14, [3, 0.5, 7]);
      expect(r.pressed).toContain('levier-colle');
      expect(r.found).toContain('etabli-04');
    });
    it('05 : tambour, bouton haut, l’étagère apparaît sous Bouli', () => {
      const r = play(then(dash('x', -1, 7.75), (p) => p.y > 1.5, route([[-19.1, 7.75]])), 6, [-13, 0.5, 7.75]);
      expect(r.pressed).toContain('bouton-meche');
      expect(r.found).toContain('etabli-05');
    });
  });

  describe('recoin 2 : les Inventions', () => {
    it('06 : le levier poussé lancé dresse la rampe, qui se monte', () => {
      const r = play(route([[-10.5, -27], [-10.5, -23], [-8, -30], [-8, -22], [-11.4, -22], [-11.4, -20], [-4.6, -20]]), 20, [-10.5, 0.5, -29]);
      expect(r.pressed).toContain('levier-fusee');
      expect(r.end.y).toBeGreaterThan(5.2);
    });
    it('06 : descente de la rampe dressée, saut vers la fusée', () => {
      const r = play(dash('x', -1, -20, [-11.8, -11.2]), 5, [-4.6, 5.5, -20], ['levier-fusee']);
      expect(r.found).toContain('etabli-06');
    });
    it('06 : sans la rampe, le saut depuis le plot est trop court', () => {
      const r = play(dash('x', -1, -20, [-11.8, -11.2]), 5, [-6.3, 3, -20]);
      expect(r.found).not.toContain('etabli-06');
    });
    it('07 : la plaque fait apparaître la pente vers le tambour, rebond vers les lacets', () => {
      const r = play(then(route([[-2, -30], [-6, -31]]), (p) => p.x < -5.5, then(dash('x', -1, -31), (p) => p.y > 4, route([[-19, -31.5]]))), 14, [0, 0.5, -28]);
      expect(r.pressed).toContain('plaque-lacets');
      expect(r.found).toContain('etabli-07');
    });
    it('07 : sans la plaque, le plot du tambour ne se monte pas', () => {
      const r = play(then(route([[-6, -31]]), (p) => p.x < -5.5, then(dash('x', -1, -31), (p) => p.y > 4, route([[-19, -31.5]]))), 10, [-4, 0.5, -31]);
      expect(r.found).not.toContain('etabli-07');
    });
    it('08 : le parapluie renvoie sur le plateau du coin', () => {
      const r = play(then(dash('x', -1, -40, [-14.9, -14.4]), (p) => p.y > 2.5, route([[-19, -44.5]])), 6, [-11, 0.5, -40]);
      expect(r.found).toContain('etabli-08');
    });
    it('09 : bouton A, le tambour apparaît, bouton B sur le réveil, la gemme tombe devant', () => {
      const ctl = then(route([[-5.8, -36.9]]), (_p, on) => on.has('reveil-a'), then(route([[-4.5, -32]]), (p) => p.z > -32.4, then(then(dash('z', -1, -4.5), (p) => p.y > 2, route([[-4.5, -38]])), (_p, on) => on.has('reveil-b'), route([[-4.5, -36], [-3.2, -36.6]]))));
      const r = play(ctl, 16, [-5.8, 0.5, -33]);
      expect(r.pressed).toEqual(expect.arrayContaining(['reveil-a', 'reveil-b']));
      expect(r.found).toContain('etabli-09');
    });
    it('09 : sans le bouton A, le bouton B est hors de portée', () => {
      const r = play(route([[-4.5, -37]], () => true), 5, [-4.5, 0.5, -33]);
      expect(r.pressed).not.toContain('reveil-b');
    });
    it('10 : la cale puis la roue carrée font monter sur le plateau', () => {
      const r = play(route([[1.75, -43]], () => true, 2), 8, [1.75, 0.5, -37.5]);
      expect(r.end.y).toBeGreaterThan(3.9);
    });
    it('10 : descente, saut lancé vers l’îlot', () => {
      const r = play(dash('x', -1, -45, [-3.4, -2.9]), 5, [5.8, 7.1, -45]);
      expect(r.found).toContain('etabli-10');
    });
    it('10 : sans la descente, le saut est trop court', () => {
      const r = play(dash('x', -1, -43, [-3.4, -2.9]), 5, [4, 4.1, -43]);
      expect(r.found).not.toContain('etabli-10');
    });
  });

  describe('recoin 3 : la Maquette', () => {
    it('11 : plaque, le pont apparaît, rebond sur l’étau', () => {
      const r = play(then(route([[5, -20], [4, -21.4], [7, -21.25], [14.5, -21.25]]), (p) => p.y > 4.5, route([[14.5, -17.8]])), 20, [5, 0.5, -12]);
      expect(r.pressed).toContain('plaque-etau');
      expect(r.found).toContain('etabli-11');
    });
    it('11 : sans le pont, on tombe entre les deux plots', () => {
      const r = play(dash('x', 1, -20.3, [6.5, 6.9]), 5, [3.2, 3, -20.3]);
      expect(r.found).not.toContain('etabli-11');
      expect(r.end.y).toBeLessThan(1);
    });
    it('12 : sous la boîte à outils, par l’entrée nord', () => {
      const r = play(route([[17.6, -27.6], [17.6, -25.4], [15.8, -25.1]]), 8, [17.6, 0.5, -31]);
      expect(r.found).toContain('etabli-12');
    });
    it('13 : descente rapide, levier, le tambour s’ouvre vers la pelote', () => {
      const r = play(then(dash('z', -1, 4), (_p, on) => on.has('levier-pelote'), route([[6, -28.5], [11.5, -28.5]], () => false, 3.5)), 10, [4, 3, -21]);
      expect(r.pressed).toContain('levier-pelote');
      expect(r.found).toContain('etabli-13');
    });
    it('13 : sans le levier, pas de tambour', () => {
      const r = play(route([[6, -28.5], [11.5, -28.5]], () => false, 3.5), 8, [5, 0.5, -26]);
      expect(r.found).not.toContain('etabli-13');
    });
    it('14 : derrière le cadre photo, par l’est', () => {
      const r = play(route([[19, -45.1], [15.6, -45.1]]), 8, [19, 0.5, -41]);
      expect(r.found).toContain('etabli-14');
    });
    it('15 : tambour, bouton sur le plot', () => {
      const r = play(then(dash('z', -1, 19), (p, on) => p.y > 5.2 && on.has('bouton-maquette'), route([[19, -36.5]])), 6, [19, 0.5, -28]);
      expect(r.pressed).toContain('bouton-maquette');
    });
    it('15 : la pente apparue, descente et saut vers la maquette', () => {
      const r = play(dash('x', -1, -36.5, [11.0, 11.6]), 5, [19.3, 5.5, -36.5], ['bouton-maquette']);
      expect(r.found).toContain('etabli-15');
      const no = play(dash('x', -1, -36.5, [17.9, 18.3]), 5, [19.6, 5.5, -36.5]);
      expect(no.found).not.toContain('etabli-15');
    });
  });
});
