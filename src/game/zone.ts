/**
 * Format des zones : types normalisés utilisés par le jeu, et lecture des fichiers JSON de `src/zones/`.
 * Sans Three.js ni Rapier. Convention : 1 unité = 1 m, Y vers le haut. Rotations en radians, ordre XYZ (comme Three.js).
 * Description complète du format : docs/format-niveau.md.
 */

export type Vec3 = { x: number; y: number; z: number };

/** Matière du sol, pour le son du roulé (note d'intentions sonores) et l'art. */
export const SURFACES = ['wood', 'felt', 'cardboard', 'paper', 'wool', 'fabric', 'wicker', 'clay', 'metal'] as const;
export type Surface = (typeof SURFACES)[number];

export type BlockKind = 'ground' | 'bounce';

/** Bloc statique avec collision : un pavé orienté. */
export interface Block {
  center: Vec3;
  /** Dimensions complètes (X, Y, Z) avant rotation. */
  size: Vec3;
  rotation: Vec3;
  kind: BlockKind;
  surface: Surface;
  /** Clé du registre d'art qui dessine ce bloc à la place du pavé par défaut. */
  model?: string;
  /** Faux : collision invisible (par exemple sous un prop). */
  visible: boolean;
  /** Le bloc n'existe (collision et rendu) qu'une fois cet interrupteur activé : pont, passage… */
  requires?: string;
  /** Le bloc disparaît (collision et rendu) dès que cet interrupteur est activé : version fermée d'un objet. */
  hiddenWhen?: string;
}

export const SECRET_TYPES = ['hidden', 'momentum', 'bounce', 'trigger', 'combo'] as const;
export type SecretType = (typeof SECRET_TYPES)[number];

export interface SecretDef {
  id: string;
  type: SecretType;
  position: Vec3;
  /** Recoin (1 à 3) dans la région. */
  nook?: number;
  /** Interrupteur à toucher avant que ce secret apparaisse (secret « déclencheur »). */
  requires?: string;
}
// Les textes (nom, étiquette, indices) ne sont pas ici : ils sont dans src/text/, indexés par id de secret.

/** Décor sans collision qui masque ce qui est dedans (secret « caché »). */
export interface Decor {
  center: Vec3;
  size: Vec3;
  rotation: Vec3;
  model?: string;
  /** Cachette : vrai par défaut. Faux pour un décor traversable qui ne cache rien (pas d'indice posé dessus). */
  hideout: boolean;
  /** Affiché seulement une fois cet interrupteur activé. */
  requires?: string;
  /** Caché dès que cet interrupteur est activé. */
  hiddenWhen?: string;
}

/** Recoin d'une région : zone de réveil des couleurs et regroupement des secrets. */
export interface Nook {
  id: number;
  center: Vec3;
  radius: number;
}

/** Monsieur Mèche posé dans un recoin. */
export interface MechePlacement {
  nook: number;
  position: Vec3;
  rotation: Vec3;
}

/** Objet purement visuel, dessiné par le registre d'art. Les collisions passent par des blocs. */
export interface Prop {
  model: string;
  position: Vec3;
  rotation: Vec3;
  scale: number;
  /**
   * Cachette : faux par défaut. Un prop qui passe devant Bouli devient transparent ;
   * mettre `hideout: true` sur un prop qui cache un secret (il reste opaque, silhouette de Bouli à la place).
   */
  hideout: boolean;
  /** Affiché seulement une fois cet interrupteur activé (version ouverte d'un objet). */
  requires?: string;
  /** Caché dès que cet interrupteur est activé (version fermée d'un objet). */
  hiddenWhen?: string;
}

/** Passage vers une autre zone ; il ne s'ouvre que si la zone cible est réveillée. */
export interface Portal {
  to: string;
  /** Point d'arrivée dans la zone cible (clé de ses `spawns`). */
  spawn: string;
  /** Boîte de passage : entrer dedans fait changer de zone. */
  center: Vec3;
  size: Vec3;
  /** Modèle d'art du passage (ex. « porte-malle ») ; sinon une arche provisoire. */
  model?: string;
  rotation: Vec3;
}

export const SWITCH_KINDS = ['plate', 'button', 'lever'] as const;
export type SwitchKind = (typeof SWITCH_KINDS)[number];

/** Déclencheur (plaque, bouton, levier) ; il reste activé (sauvegardé). Règles : src/game/switches.ts. */
export interface Switch {
  id: string;
  kind: SwitchKind;
  /** Centre de la boîte de contact. */
  position: Vec3;
  /** Taille de la boîte de contact (défaut 1 × 0.3 × 1). */
  size: Vec3;
  /** Levier : direction horizontale de poussée qui l'active. */
  pushDir?: { x: number; z: number };
}

export interface Zone {
  id: string;
  name: string;
  /** Zone provisoire : le contrôle des niveaux (src/game/levelCheck.ts) n'y donne que des avertissements. */
  draft: boolean;
  /** Nombre total de secrets trouvés (toutes zones) qui réveille cette zone. */
  unlockAt: number;
  /** Clés pour l'art et le son. Par défaut : l'id de la zone. */
  palette: string;
  music: string;
  /** Matière par défaut des blocs. */
  surface: Surface;
  /** En dessous de cette hauteur, la boule est tombée. */
  killY: number;
  /** Points d'apparition ; `default` est obligatoire. */
  spawns: Record<string, Vec3>;
  blocks: Block[];
  secrets: SecretDef[];
  decors: Decor[];
  props: Prop[];
  portals: Portal[];
  switches: Switch[];
  nooks: Nook[];
  meches: MechePlacement[];
  /** Trappe de la fin douce (Plancher seulement) : s'entrouvre au seuil ENDING_AT. */
  trapdoor?: Trapdoor;
}

/** Trappe de la fin douce : modèle `trappe-fin` posé par son bas à `position`. */
export interface Trapdoor {
  position: Vec3;
  rotation: Vec3;
  /** Bord de la lumière : Bouli y roule pendant la séquence de fin. */
  edge: Vec3;
  /** Point d'arrivée (clé de `spawns`) quand la fin se déclenche dans une autre zone. */
  spawn: string;
}

export const ZONE_FORMAT_VERSION = 1;

/* ---------- Géométrie ---------- */

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };
export const DEFAULT_THICKNESS = 1;

/** Quaternion d'une rotation d'Euler XYZ (même convention que THREE.Euler). */
export function quatFromEuler(r: Vec3): { x: number; y: number; z: number; w: number } {
  const c1 = Math.cos(r.x / 2);
  const c2 = Math.cos(r.y / 2);
  const c3 = Math.cos(r.z / 2);
  const s1 = Math.sin(r.x / 2);
  const s2 = Math.sin(r.y / 2);
  const s3 = Math.sin(r.z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };
}

/**
 * Pente dont la ligne médiane du dessus relie `from` à `to` (n'importe quelle direction horizontale).
 * Renvoie le centre, la taille et la rotation du pavé correspondant.
 */
export function rampBox(from: Vec3, to: Vec3, width: number, thickness = DEFAULT_THICKNESS): Pick<Block, 'center' | 'size' | 'rotation'> {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const h = Math.hypot(dx, dz);
  const a = Math.atan2(dy, h); // inclinaison
  const b = Math.atan2(-dz, dx); // cap
  // Normale du dessus = Ry(b)·Rz(a)·(0,1,0)
  const n = { x: -Math.sin(a) * Math.cos(b), y: Math.cos(a), z: Math.sin(a) * Math.sin(b) };
  return {
    center: {
      x: (from.x + to.x) / 2 - (n.x * thickness) / 2,
      y: (from.y + to.y) / 2 - (n.y * thickness) / 2,
      z: (from.z + to.z) / 2 - (n.z * thickness) / 2,
    },
    size: { x: Math.hypot(dx, dy, dz), y: thickness, z: width },
    rotation: { x: 0, y: b, z: a },
  };
}

/** Le point est-il dans la boîte (alignée sur les axes, sans rotation) ? */
export function inBox(center: Vec3, size: Vec3, p: Vec3): boolean {
  return (
    Math.abs(p.x - center.x) <= size.x / 2 && Math.abs(p.y - center.y) <= size.y / 2 && Math.abs(p.z - center.z) <= size.z / 2
  );
}

/* ---------- Lecture et validation du JSON ---------- */

export class ZoneFormatError extends Error {}

type Json = Record<string, unknown>;

class Reader {
  constructor(private readonly where: string) {}

  fail(msg: string): never {
    throw new ZoneFormatError(`${this.where} : ${msg}`);
  }

  obj(v: unknown, path: string): Json {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) this.fail(`${path} doit être un objet`);
    return v as Json;
  }

  arr(v: unknown, path: string): unknown[] {
    if (v === undefined) return [];
    if (!Array.isArray(v)) this.fail(`${path} doit être une liste`);
    return v;
  }

  num(v: unknown, path: string, fallback?: number): number {
    if (v === undefined && fallback !== undefined) return fallback;
    if (typeof v !== 'number' || !Number.isFinite(v)) this.fail(`${path} doit être un nombre`);
    return v;
  }

  str(v: unknown, path: string, fallback?: string): string {
    if (v === undefined && fallback !== undefined) return fallback;
    if (typeof v !== 'string' || v === '') this.fail(`${path} doit être un texte non vide`);
    return v;
  }

  optStr(v: unknown, path: string): string | undefined {
    return v === undefined ? undefined : this.str(v, path);
  }

  oneOf<T extends string>(v: unknown, allowed: readonly T[], path: string, fallback?: T): T {
    const s = this.str(v, path, fallback);
    if (!(allowed as readonly string[]).includes(s)) this.fail(`${path} vaut « ${s} », attendu : ${allowed.join(', ')}`);
    return s as T;
  }

  /** Accepte [x, y, z] ou { x, y, z }. */
  vec(v: unknown, path: string, fallback?: Vec3): Vec3 {
    if (v === undefined && fallback) return { ...fallback };
    if (Array.isArray(v)) {
      if (v.length !== 3) this.fail(`${path} doit avoir 3 nombres`);
      return { x: this.num(v[0], `${path}[0]`), y: this.num(v[1], `${path}[1]`), z: this.num(v[2], `${path}[2]`) };
    }
    const o = this.obj(v, path);
    return { x: this.num(o.x, `${path}.x`), y: this.num(o.y, `${path}.y`), z: this.num(o.z, `${path}.z`) };
  }

  range(v: unknown, path: string): [number, number] {
    if (!Array.isArray(v) || v.length !== 2) this.fail(`${path} doit être [min, max]`);
    const a = this.num(v[0], `${path}[0]`);
    const b = this.num(v[1], `${path}[1]`);
    if (b <= a) this.fail(`${path} : max doit être plus grand que min`);
    return [a, b];
  }

  positiveSize(v: Vec3, path: string): Vec3 {
    if (v.x <= 0 || v.y <= 0 || v.z <= 0) this.fail(`${path} doit être strictement positif`);
    return v;
  }
}

function readBlock(r: Reader, raw: unknown, path: string, zoneSurface: Surface): Block {
  const o = r.obj(raw, path);
  const shape = r.oneOf(o.shape, ['box', 'flat', 'ramp'] as const, `${path}.shape`, 'box');
  const common = {
    kind: r.oneOf(o.kind, ['ground', 'bounce'] as const, `${path}.kind`, 'ground'),
    surface: r.oneOf(o.surface, SURFACES, `${path}.surface`, zoneSurface),
    model: r.optStr(o.model, `${path}.model`),
    visible: o.visible === undefined ? true : o.visible === true,
    ...(o.requires !== undefined && { requires: r.str(o.requires, `${path}.requires`) }),
    ...(o.hiddenWhen !== undefined && { hiddenWhen: r.str(o.hiddenWhen, `${path}.hiddenWhen`) }),
  };
  if (shape === 'box') {
    return {
      center: r.vec(o.center, `${path}.center`),
      size: r.positiveSize(r.vec(o.size, `${path}.size`), `${path}.size`),
      rotation: r.vec(o.rotation, `${path}.rotation`, ZERO),
      ...common,
    };
  }
  if (shape === 'flat') {
    // Plateau : étendue en X et Z, dessus à `top`, dessous à `bottom` (par défaut top - 1).
    const [x0, x1] = r.range(o.x, `${path}.x`);
    const [z0, z1] = r.range(o.z, `${path}.z`);
    const top = r.num(o.top, `${path}.top`);
    const bottom = r.num(o.bottom, `${path}.bottom`, top - DEFAULT_THICKNESS);
    if (bottom >= top) r.fail(`${path} : bottom doit être sous top`);
    return {
      center: { x: (x0 + x1) / 2, y: (top + bottom) / 2, z: (z0 + z1) / 2 },
      size: { x: x1 - x0, y: top - bottom, z: z1 - z0 },
      rotation: { ...ZERO },
      ...common,
    };
  }
  const from = r.vec(o.from, `${path}.from`);
  const to = r.vec(o.to, `${path}.to`);
  if (Math.hypot(to.x - from.x, to.z - from.z) === 0) r.fail(`${path} : from et to ne peuvent pas être l'un au-dessus de l'autre`);
  const width = r.num(o.width, `${path}.width`);
  if (width <= 0) r.fail(`${path}.width doit être positif`);
  return { ...rampBox(from, to, width, r.num(o.thickness, `${path}.thickness`, DEFAULT_THICKNESS)), ...common };
}

function readDraft(r: Reader, v: unknown): boolean {
  if (v === undefined) return false;
  if (typeof v !== 'boolean') r.fail('draft doit valoir true ou false');
  return v;
}

/**
 * Lit et valide un fichier de zone. Lève ZoneFormatError avec un message en français
 * qui indique le fichier et le champ fautif.
 */
export function parseZone(raw: unknown, file = 'zone'): Zone {
  const r = new Reader(file);
  const o = r.obj(raw, 'racine');
  const format = r.num(o.format, 'format');
  if (format !== ZONE_FORMAT_VERSION) r.fail(`format ${format} inconnu (attendu ${ZONE_FORMAT_VERSION})`);
  const id = r.str(o.id, 'id');
  if (!/^[a-z0-9-]+$/.test(id)) r.fail(`id « ${id} » : minuscules, chiffres et tirets seulement`);
  const surface = r.oneOf(o.surface, SURFACES, 'surface', 'wood');

  const spawnsRaw = r.obj(o.spawns, 'spawns');
  const spawns: Record<string, Vec3> = {};
  for (const [k, v] of Object.entries(spawnsRaw)) spawns[k] = r.vec(v, `spawns.${k}`);
  if (!spawns.default) r.fail('spawns.default est obligatoire');

  const secrets = r.arr(o.secrets, 'secrets').map((raw, i): SecretDef => {
    const p = `secrets[${i}]`;
    const s = r.obj(raw, p);
    const nook = s.nook === undefined ? undefined : r.num(s.nook, `${p}.nook`);
    return {
      id: r.str(s.id, `${p}.id`),
      type: r.oneOf(s.type, SECRET_TYPES, `${p}.type`),
      position: r.vec(s.position, `${p}.position`),
      ...(nook !== undefined && { nook }),
      ...(s.requires !== undefined && { requires: r.str(s.requires, `${p}.requires`) }),
    };
  });

  const switches = r.arr(o.switches, 'switches').map((raw, i): Switch => {
    const p = `switches[${i}]`;
    const s = r.obj(raw, p);
    let pushDir: Switch['pushDir'];
    if (s.pushDir !== undefined) {
      const d = r.obj(s.pushDir, `${p}.pushDir`);
      pushDir = { x: r.num(d.x, `${p}.pushDir.x`), z: r.num(d.z, `${p}.pushDir.z`) };
    }
    return {
      id: r.str(s.id, `${p}.id`),
      kind: r.oneOf(s.kind, SWITCH_KINDS, `${p}.kind`, 'plate'),
      position: r.vec(s.position, `${p}.position`),
      size: r.positiveSize(r.vec(s.size, `${p}.size`, { x: 1, y: 0.3, z: 1 }), `${p}.size`),
      ...(pushDir && { pushDir }),
    };
  });

  const zone: Zone = {
    id,
    name: r.str(o.name, 'name'),
    draft: readDraft(r, o.draft),
    unlockAt: r.num(o.unlockAt, 'unlockAt', 0),
    palette: r.str(o.palette, 'palette', id),
    music: r.str(o.music, 'music', id),
    surface,
    killY: r.num(o.killY, 'killY', -10),
    spawns,
    blocks: r.arr(o.blocks, 'blocks').map((b, i) => readBlock(r, b, `blocks[${i}]`, surface)),
    secrets,
    decors: r.arr(o.decors, 'decors').map((raw, i): Decor => {
      const p = `decors[${i}]`;
      const d = r.obj(raw, p);
      return {
        center: r.vec(d.center, `${p}.center`),
        size: r.positiveSize(r.vec(d.size, `${p}.size`), `${p}.size`),
        rotation: r.vec(d.rotation, `${p}.rotation`, ZERO),
        model: r.optStr(d.model, `${p}.model`),
        hideout: d.hideout === undefined ? true : d.hideout === true,
        ...(d.requires !== undefined && { requires: r.str(d.requires, `${p}.requires`) }),
        ...(d.hiddenWhen !== undefined && { hiddenWhen: r.str(d.hiddenWhen, `${p}.hiddenWhen`) }),
      };
    }),
    props: r.arr(o.props, 'props').map((raw, i): Prop => {
      const p = `props[${i}]`;
      const d = r.obj(raw, p);
      return {
        model: r.str(d.model, `${p}.model`),
        position: r.vec(d.position, `${p}.position`),
        rotation: r.vec(d.rotation, `${p}.rotation`, ZERO),
        scale: r.num(d.scale, `${p}.scale`, 1),
        hideout: d.hideout === true,
        ...(d.requires !== undefined && { requires: r.str(d.requires, `${p}.requires`) }),
        ...(d.hiddenWhen !== undefined && { hiddenWhen: r.str(d.hiddenWhen, `${p}.hiddenWhen`) }),
      };
    }),
    portals: r.arr(o.portals, 'portals').map((raw, i): Portal => {
      const p = `portals[${i}]`;
      const d = r.obj(raw, p);
      return {
        to: r.str(d.to, `${p}.to`),
        spawn: r.str(d.spawn, `${p}.spawn`, 'default'),
        center: r.vec(d.center, `${p}.center`),
        size: r.positiveSize(r.vec(d.size, `${p}.size`), `${p}.size`),
        model: r.optStr(d.model, `${p}.model`),
        rotation: r.vec(d.rotation, `${p}.rotation`, ZERO),
      };
    }),
    switches,
    nooks: r.arr(o.nooks, 'nooks').map((raw, i): Nook => {
      const p = `nooks[${i}]`;
      const d = r.obj(raw, p);
      const radius = r.num(d.radius, `${p}.radius`);
      if (radius <= 0) r.fail(`${p}.radius doit être positif`);
      return { id: r.num(d.id, `${p}.id`), center: r.vec(d.center, `${p}.center`), radius };
    }),
    ...(o.trapdoor !== undefined && {
      trapdoor: ((): Trapdoor => {
        const d = r.obj(o.trapdoor, 'trapdoor');
        return {
          position: r.vec(d.position, 'trapdoor.position'),
          rotation: r.vec(d.rotation, 'trapdoor.rotation', ZERO),
          edge: r.vec(d.edge, 'trapdoor.edge'),
          spawn: r.str(d.spawn ?? 'default', 'trapdoor.spawn'),
        };
      })(),
    }),
    meches: r.arr(o.meches, 'meches').map((raw, i): MechePlacement => {
      const p = `meches[${i}]`;
      const d = r.obj(raw, p);
      return { nook: r.num(d.nook, `${p}.nook`), position: r.vec(d.position, `${p}.position`), rotation: r.vec(d.rotation, `${p}.rotation`, ZERO) };
    }),
  };

  // Cohérence interne de la zone.
  const ids = new Set<string>();
  for (const s of zone.secrets) {
    if (ids.has(s.id)) r.fail(`secret « ${s.id} » en double`);
    ids.add(s.id);
    if (s.requires && !switches.some((w) => w.id === s.requires)) r.fail(`secret « ${s.id} » : interrupteur « ${s.requires} » introuvable`);
    if (s.position.y < zone.killY) r.fail(`secret « ${s.id} » sous killY`);
  }
  if (new Set(switches.map((w) => w.id)).size !== switches.length) r.fail('interrupteur en double');
  const gatedThings: [string, { requires?: string; hiddenWhen?: string }[]][] = [
    ['bloc', zone.blocks],
    ['décor', zone.decors],
    ['prop', zone.props],
  ];
  for (const [what, list] of gatedThings) {
    for (const b of list) {
      for (const id of [b.requires, b.hiddenWhen]) {
        if (id !== undefined && !switches.some((w) => w.id === id)) r.fail(`${what} : interrupteur « ${id} » introuvable`);
      }
      if (b.requires !== undefined && b.requires === b.hiddenWhen) r.fail(`${what} : requires et hiddenWhen sur le même interrupteur « ${b.requires} » (jamais visible)`);
    }
  }
  if (zone.trapdoor && !zone.spawns[zone.trapdoor.spawn]) r.fail(`trapdoor.spawn : point d'arrivée « ${zone.trapdoor.spawn} » introuvable`);
  const nookIds = new Set(zone.nooks.map((n) => n.id));
  if (nookIds.size !== zone.nooks.length) r.fail('recoin en double');
  if (nookIds.size > 0) {
    for (const s of zone.secrets) if (s.nook !== undefined && !nookIds.has(s.nook)) r.fail(`secret « ${s.id} » : recoin ${s.nook} non déclaré dans nooks`);
    for (const m of zone.meches) if (!nookIds.has(m.nook)) r.fail(`Monsieur Mèche : recoin ${m.nook} non déclaré dans nooks`);
  }
  return zone;
}

/**
 * Cohérence entre zones : identifiants de secrets uniques dans tout le jeu,
 * portails vers des zones et des points d'arrivée existants. Renvoie la liste des erreurs.
 */
export function checkWorld(zones: readonly Zone[]): string[] {
  const errors: string[] = [];
  const byId = new Map<string, Zone>();
  for (const z of zones) {
    if (byId.has(z.id)) errors.push(`zone « ${z.id} » en double`);
    byId.set(z.id, z);
  }
  const owner = new Map<string, string>();
  for (const z of zones) {
    for (const s of z.secrets) {
      const other = owner.get(s.id);
      if (other) errors.push(`secret « ${s.id} » présent dans ${other} et ${z.id}`);
      owner.set(s.id, z.id);
    }
    for (const p of z.portals) {
      const target = byId.get(p.to);
      if (!target) errors.push(`${z.id} : portail vers une zone inconnue « ${p.to} »`);
      else if (!target.spawns[p.spawn]) errors.push(`${z.id} : portail vers ${p.to}, point d'arrivée « ${p.spawn} » inconnu`);
    }
  }
  return errors;
}
