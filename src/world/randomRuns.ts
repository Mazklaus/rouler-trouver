/**
 * Exposition des secrets au hasard : part des parcours aléatoires (seedés, déterministes) qui touchent
 * chaque secret, avec la vraie physique. Critère du Game Director : 15 % au plus par secret.
 * Même marche aléatoire que la mesure de la QA (direction tirée toutes les 0,5 à 2,5 s, saut 4 % des pas),
 * le même nombre de parcours depuis chaque point d'arrivée, interrupteurs activés comme en jeu.
 * Critère bloquant : le taux depuis le pire point d'arrivée.
 * Rapier doit être initialisé avant l'appel.
 */
import { BALL } from '../game/control';
import type { LevelIssue } from '../game/levelCheck';
import { SECRET_RADIUS } from '../game/secrets';
import { activates } from '../game/switches';
import { inBox, type Zone } from '../game/zone';
import { FIXED_DT, ZoneWorld } from './ZoneWorld';

/** Seuil du Game Director. */
export const MAX_RANDOM_RATE = 0.15;
/**
 * Marge : sur 50 parcours depuis une arrivée, l'écart type d'un taux de 15 % est d'environ 5 points. Au-dessus de 10 %,
 * un avertissement (jamais bloquant) invite à vérifier en local avec HASARD_RUNS=150.
 */
export const WATCH_RANDOM_RATE = 0.1;

export interface RandomRunOptions {
  /** Parcours lancés depuis CHAQUE point d'arrivée. */
  runsPerSpawn: number;
  seconds: number;
  seed: number;
}

/** Réglage de la CI : 50 parcours par point d'arrivée (environ 24 s pour une région à 2 arrivées). */
export const CI_RUNS: RandomRunOptions = { runsPerSpawn: 50, seconds: 90, seed: 7 };

export interface SecretExposure {
  id: string;
  /** Part de tous les parcours qui le touchent (0 à 1), toutes arrivées mesurées confondues. */
  rate: number;
  /** Point d'arrivée d'où il est le plus souvent trouvé, et sa part depuis là : c'est le critère bloquant. */
  worstSpawn: string;
  worstRate: number;
  /** Part depuis chaque point d'arrivée. */
  bySpawn: Record<string, number>;
}

/** Générateur congruentiel linéaire (même que la mesure QA). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** Un parcours aléatoire depuis `spawn` ; renvoie les secrets touchés. */
function randomRun(zone: Zone, spawn: string, steps: number, random: () => number): Set<string> {
  const reach2 = (BALL.radius + SECRET_RADIUS) ** 2;
  const on = new Set<string>();
  const found = new Set<string>();
  const w = new ZoneWorld(zone, zone.spawns[spawn], () => false);
  let dir = { x: 0, y: 0 };
  let next = 0;
  try {
    for (let i = 0; i < steps; i++) {
      if (i >= next) {
        const a = random() * Math.PI * 2;
        dir = { x: Math.cos(a), y: Math.sin(a) };
        next = i + 30 + Math.floor(random() * 120);
      }
      w.step({ move: dir, jump: random() < 0.04, cameraYaw: 0 });
      const p = w.position;

      for (const s of zone.switches) {
        if (on.has(s.id)) continue;
        const r2 = 2 * BALL.radius;
        const touching = inBox(s.position, { x: s.size.x + r2, y: s.size.y + r2, z: s.size.z + r2 }, p);
        const onTop = touching && w.grounded && p.y > s.position.y + s.size.y / 2;
        if (activates({ id: s.id, kind: s.kind, position: s.position, ...(s.pushDir && { pushDir: s.pushDir }) }, { onTop, touching, velocity: w.velocity })) {
          on.add(s.id);
          w.enableSwitch(s.id);
        }
      }
      for (const s of zone.secrets) {
        if (found.has(s.id) || (s.requires && !on.has(s.requires))) continue;
        const dx = s.position.x - p.x, dy = s.position.y - p.y, dz = s.position.z - p.z;
        if (dx * dx + dy * dy + dz * dz <= reach2) found.add(s.id);
      }
    }
  } finally {
    w.free();
  }
  return found;
}

/** Points d'arrivée d'une part de la mesure (part `shard` sur `of`, numérotées à partir de 1). */
export function shardSpawns(zone: Zone, shard = 1, of = 1): string[] {
  return Object.keys(zone.spawns).filter((_, k) => k % of === shard - 1);
}

/**
 * Mesure depuis les points d'arrivée `spawns` (par défaut tous). Chaque arrivée a sa propre graine,
 * tirée de son rang dans la zone : la mesure d'une arrivée est la même qu'on la calcule seule ou avec les autres.
 */
export function measureExposure(zone: Zone, opts: RandomRunOptions = CI_RUNS, spawns = Object.keys(zone.spawns)): SecretExposure[] {
  const allSpawns = Object.keys(zone.spawns);
  const steps = Math.round(opts.seconds / FIXED_DT);
  /** hits[secret][spawn] */
  const hits = new Map(zone.secrets.map((s) => [s.id, new Map<string, number>()]));

  // Une suite aléatoire par point d'arrivée : ajouter une arrivée ne change pas les mesures des autres.
  for (const spawn of spawns) {
    const random = rng(opts.seed + 1000 * allSpawns.indexOf(spawn));
    for (let run = 0; run < opts.runsPerSpawn; run++) {
      for (const id of randomRun(zone, spawn, steps, random)) {
        const m = hits.get(id)!;
        m.set(spawn, (m.get(spawn) ?? 0) + 1);
      }
    }
  }

  return zone.secrets.map((s) => {
    const m = hits.get(s.id)!;
    let total = 0;
    let worstSpawn = spawns[0]!;
    let worstRate = 0;
    const bySpawn: Record<string, number> = {};
    for (const sp of spawns) {
      const n = m.get(sp) ?? 0;
      total += n;
      const r = n / opts.runsPerSpawn;
      bySpawn[sp] = r;
      if (r > worstRate) [worstSpawn, worstRate] = [sp, r];
    }
    return { id: s.id, rate: total / (opts.runsPerSpawn * spawns.length), worstSpawn, worstRate, bySpawn };
  });
}

/**
 * Problèmes à signaler, sur le PIRE point d'arrivée (décision du Game Director) : au-dessus de MAX_RANDOM_RATE,
 * erreur (avertissement si la zone est provisoire) ; entre WATCH_RANDOM_RATE et MAX_RANDOM_RATE, avertissement « proche du seuil ».
 */
export function exposureIssues(zone: Zone, exposure: readonly SecretExposure[]): LevelIssue[] {
  const issues: LevelIssue[] = [];
  for (const e of exposure) {
    const detail = `${pct(e.worstRate)} des parcours depuis « ${e.worstSpawn} » (max ${pct(MAX_RANDOM_RATE)})`;
    if (e.worstRate > MAX_RANDOM_RATE) {
      issues.push({ zone: zone.id, severity: zone.draft ? 'warning' : 'error', message: `secret « ${e.id} » trouvé par hasard dans ${detail}` });
    } else if (e.worstRate > WATCH_RANDOM_RATE) {
      issues.push({ zone: zone.id, severity: 'warning', message: `secret « ${e.id} » proche du seuil : ${detail}, à vérifier avec HASARD_RUNS=150` });
    }
  }
  return issues;
}

export const pct = (r: number): string => `${Math.round(r * 100)} %`;
