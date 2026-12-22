import { describe, expect, it } from 'vitest';
import { checkWorld, inBox, parseZone, quatFromEuler, rampBox, ZoneFormatError } from './zone';

const minimal = (extra: Record<string, unknown> = {}) => ({
  format: 1,
  id: 'test',
  name: 'Test',
  spawns: { default: [0, 0.5, 0] },
  blocks: [{ shape: 'flat', x: [-5, 5], z: [-5, 5], top: 0 }],
  ...extra,
});

describe('parseZone', () => {
  it('applique les valeurs par défaut', () => {
    const z = parseZone(minimal());
    expect(z).toMatchObject({ unlockAt: 0, palette: 'test', music: 'test', surface: 'wood', killY: -10 });
    expect(z.blocks[0]).toMatchObject({ kind: 'ground', surface: 'wood', visible: true, size: { x: 10, y: 1, z: 10 } });
    expect(z.blocks[0]!.center).toEqual({ x: 0, y: -0.5, z: 0 });
    expect(z.secrets).toEqual([]);
  });

  it('accepte vecteurs en liste ou en objet', () => {
    const z = parseZone(minimal({ spawns: { default: { x: 1, y: 2, z: 3 } } }));
    expect(z.spawns.default).toEqual({ x: 1, y: 2, z: 3 });
  });

  it('lit secrets, interrupteurs, recoins, Monsieur Mèche, portails et props', () => {
    const z = parseZone(
      minimal({
        secrets: [{ id: 'a', type: 'trigger', position: [1, 0.5, 0], nook: 1, requires: 'plaque' }],
        switches: [{ id: 'plaque', kind: 'plate', position: [3, 0, 0] }],
        nooks: [{ id: 1, center: [0, 0, 0], radius: 8 }],
        meches: [{ nook: 1, position: [2, 0, 2] }],
        portals: [{ to: 'test', center: [0, 1, 4], size: [2, 2, 1] }],
        props: [
          { model: 'tabouret', position: [0, 0, 0], scale: 2 },
          { model: 'carton', position: [4, 0, 0], hideout: true },
        ],
        decors: [{ center: [0, 1, 0], size: [1, 1, 1], hideout: false }],
      }),
    );
    expect(z.secrets[0]).toMatchObject({ requires: 'plaque', nook: 1 });
    expect(z.switches[0]).toMatchObject({ kind: 'plate', size: { x: 1, y: 0.3, z: 1 } });
    expect(z.portals[0]!.spawn).toBe('default');
    expect(z.props[0]).toMatchObject({ scale: 2, rotation: { x: 0, y: 0, z: 0 }, hideout: false });
    expect(z.props[1]!.hideout).toBe(true);
    expect(z.decors[0]!.hideout).toBe(false);
    expect(z.meches).toHaveLength(1);
  });

  it('lit requires et hiddenWhen sur blocs, décors et props', () => {
    const z = parseZone(
      minimal({
        switches: [{ id: 'levier', kind: 'lever', position: [3, 0, 0], pushDir: { x: 1, z: 0 } }],
        blocks: [{ shape: 'box', center: [0, 0, 0], size: [1, 1, 1], hiddenWhen: 'levier' }],
        decors: [{ center: [0, 1, 0], size: [1, 1, 1], requires: 'levier' }],
        props: [
          { model: 'tiroir-ferme', position: [4, 0, 0], hiddenWhen: 'levier' },
          { model: 'tiroir-ouvert', position: [4, 0, 0], requires: 'levier' },
        ],
      }),
    );
    expect(z.blocks[0]!.hiddenWhen).toBe('levier');
    expect(z.decors[0]!.requires).toBe('levier');
    expect(z.props[0]!.hiddenWhen).toBe('levier');
    expect(z.props[1]!.requires).toBe('levier');
    expect(z.props[1]!.hiddenWhen).toBeUndefined();
  });

  it.each([
    [{ format: 2 }, /format 2/],
    [{ id: 'Avec Espace' }, /minuscules/],
    [{ spawns: { ailleurs: [0, 0, 0] } }, /spawns.default/],
    [{ blocks: [{ shape: 'flat', x: [5, -5], z: [0, 1], top: 0 }] }, /blocks\[0\]\.x/],
    [{ blocks: [{ shape: 'box', center: [0, 0, 0], size: [1, 0, 1] }] }, /strictement positif/],
    [{ surface: 'lave' }, /surface vaut « lave »/],
    [{ secrets: [{ id: 'a', type: 'hidden', position: [0, 0, 0] }, { id: 'a', type: 'hidden', position: [1, 0, 0] }] }, /en double/],
    [{ secrets: [{ id: 'a', type: 'trigger', position: [0, 0, 0], requires: 'x' }] }, /interrupteur « x »/],
    [{ secrets: [{ id: 'a', type: 'magie', position: [0, 0, 0] }] }, /type vaut « magie »/],
    [{ blocks: [{ shape: 'flat', x: [0, 1], z: [0, 1], top: 0, requires: 'x' }] }, /bloc : interrupteur/],
    [{ blocks: [{ shape: 'flat', x: [0, 1], z: [0, 1], top: 0, hiddenWhen: 'x' }] }, /bloc : interrupteur « x »/],
    [{ props: [{ model: 'm', position: [0, 0, 0], hiddenWhen: 'x' }] }, /prop : interrupteur « x »/],
    [{ decors: [{ center: [0, 1, 0], size: [1, 1, 1], requires: 'x' }] }, /décor : interrupteur « x »/],
    [
      { switches: [{ id: 'p', kind: 'plate', position: [3, 0, 0] }], props: [{ model: 'm', position: [0, 0, 0], requires: 'p', hiddenWhen: 'p' }] },
      /jamais visible/,
    ],
    [{ nooks: [{ id: 1, center: [0, 0, 0], radius: 5 }], secrets: [{ id: 'a', type: 'hidden', position: [0, 0, 0], nook: 2 }] }, /recoin 2/],
  ])('refuse un fichier invalide (%#)', (patch, msg) => {
    expect(() => parseZone(minimal(patch), 'f.json')).toThrow(ZoneFormatError);
    expect(() => parseZone(minimal(patch), 'f.json')).toThrow(msg);
  });

  it('indique le fichier dans le message', () => {
    expect(() => parseZone({}, 'src/zones/x.json')).toThrow(/^src\/zones\/x\.json : /);
  });
});

describe('géométrie', () => {
  it('rampBox place le dessus sur ses deux extrémités, dans toutes les directions', () => {
    for (const to of [{ x: 8, y: 4, z: 0 }, { x: 0, y: 4, z: -8 }, { x: -6, y: -3, z: 6 }]) {
      const from = { x: 0, y: 0, z: 0 };
      const b = rampBox(from, to, 4);
      // Coins milieu-dessus à ±size.x/2 le long de l'axe local X, transformés en repère monde.
      const q = quatFromEuler(b.rotation);
      const rotate = (v: { x: number; y: number; z: number }) => {
        // v' = q v q*
        const { x, y, z, w } = q;
        const ix = w * v.x + y * v.z - z * v.y;
        const iy = w * v.y + z * v.x - x * v.z;
        const iz = w * v.z + x * v.y - y * v.x;
        const iw = -x * v.x - y * v.y - z * v.z;
        return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z, z: iz * w + iw * -z + ix * -y - iy * -x };
      };
      for (const [sign, target] of [[-1, from], [1, to]] as const) {
        const local = rotate({ x: (sign * b.size.x) / 2, y: b.size.y / 2, z: 0 });
        expect(b.center.x + local.x).toBeCloseTo(target.x);
        expect(b.center.y + local.y).toBeCloseTo(target.y);
        expect(b.center.z + local.z).toBeCloseTo(target.z);
      }
    }
  });

  it('inBox', () => {
    expect(inBox({ x: 0, y: 0, z: 0 }, { x: 2, y: 2, z: 2 }, { x: 1, y: -1, z: 0.5 })).toBe(true);
    expect(inBox({ x: 0, y: 0, z: 0 }, { x: 2, y: 2, z: 2 }, { x: 1.1, y: 0, z: 0 })).toBe(false);
  });
});

describe('checkWorld', () => {
  it('repère secrets partagés entre zones et portails cassés', () => {
    const a = parseZone(minimal({ id: 'a', secrets: [{ id: 's', type: 'hidden', position: [0, 0, 0] }], portals: [{ to: 'b', spawn: 'nulle-part', center: [0, 0, 0], size: [1, 1, 1] }] }));
    const b = parseZone(minimal({ id: 'b', secrets: [{ id: 's', type: 'hidden', position: [0, 0, 0] }], portals: [{ to: 'c', center: [0, 0, 0], size: [1, 1, 1] }] }));
    const errors = checkWorld([a, b]);
    expect(errors).toHaveLength(3);
    expect(errors.join('\n')).toMatch(/secret « s »/);
    expect(errors.join('\n')).toMatch(/zone inconnue « c »/);
    expect(errors.join('\n')).toMatch(/« nulle-part » inconnu/);
  });
});
