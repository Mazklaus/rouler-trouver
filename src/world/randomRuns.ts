/**
 * Exposition des secrets au hasard : part des parcours aléatoires (seedés, déterministes) qui touchent
 * chaque secret, avec la vraie physique. Critère du Game Director : 15 % au plus par secret.
 * Même marche aléatoire que la mesure de la QA (direction tirée toutes les 0,5 à 2,5 s, saut 4 % des pas),
 * départs répartis sur tous les points d'arrivée, interrupteurs activés comme en jeu.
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
 * Marge : sur 100 parcours, l'écart type d'un taux de 15 % est d'environ 3,6 points. Au-dessus de 10 %,
 * un avertissement (jamais bloquant) invite à vérifier en local avec HASARD_RUNS=150.
 */
export const WATCH_RANDOM_RATE = 0.1;

export interface RandomRunOptions {
  runs: number;
  seconds: number;
  seed: number;
}

/** Réglage de la CI : environ 24 s de calcul pour une région de 15 secrets. */
export const CI_RUNS: RandomRunOptions = { runs: 100, seconds: 90, seed: 7 };

export interface SecretExposure {
  id: string;
  /** Part des parcours qui le touchent (0 à 1). */
  rate: number;
  /** Point d'arrivée d'où il est le plus souvent trouvé, et sa part depuis là. */
  worstSpawn: string;
  worstRate: number;
}

/** Générateur congruentiel linéaire (même que la mesure QA). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

export function measureExposure(zone: Zone, opts: RandomRunOptions = CI_RUNS): SecretExposure[] {
  const random = rng(opts.seed);
  const spawns = Object.keys(zone.spawns);
  const steps = Math.round(opts.seconds / FIXED_DT);
  const reach2 = (BALL.radius + SECRET_RADIUS) ** 2;
  /** hits[secret][spawn] */
  const hits = new Map(zone.secrets.map((s) => [s.id, new Map<string, number>()]));
  const runsFrom = new Map<string, number>();

  for (let run = 0; run < opts.runs; run++) {
    const spawn = spawns[run % spawns.length]!;
    runsFrom.set(spawn, (runsFrom.get(spawn) ?? 0) + 1);
    const on = new Set<string>();
    const w = new ZoneWorld(zone, zone.spawns[spawn], () => false);
    const found = new Set<string>();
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
    for (const id of found) {
      const m = hits.get(id)!;
      m.set(spawn, (m.get(spawn) ?? 0) + 1);
    }
  }

  return zone.secrets.map((s) => {
    const m = hits.get(s.id)!;
    let total = 0;
    let worstSpawn = spawns[0]!;
    let worstRate = 0;
    for (const sp of spawns) {
      const n = m.get(sp) ?? 0;
      total += n;
      const r = n / (runsFrom.get(sp) || 1);
      if (r > worstRate) [worstSpawn, worstRate] = [sp, r];
    }
    return { id: s.id, rate: total / opts.runs, worstSpawn, worstRate };
  });
}

/**
 * Problèmes à signaler : au-dessus de MAX_RANDOM_RATE, erreur (avertissement si la zone est provisoire) ;
 * entre WATCH_RANDOM_RATE et MAX_RANDOM_RATE, avertissement « proche du seuil ».
 */
export function exposureIssues(zone: Zone, exposure: readonly SecretExposure[]): LevelIssue[] {
  const issues: LevelIssue[] = [];
  for (const e of exposure) {
    const detail = `${pct(e.rate)} des parcours (max ${pct(MAX_RANDOM_RATE)} ; ${pct(e.worstRate)} depuis « ${e.worstSpawn} »)`;
    if (e.rate > MAX_RANDOM_RATE) {
      issues.push({ zone: zone.id, severity: zone.draft ? 'warning' : 'error', message: `secret « ${e.id} » trouvé par hasard dans ${detail}` });
    } else if (e.rate > WATCH_RANDOM_RATE) {
      issues.push({ zone: zone.id, severity: 'warning', message: `secret « ${e.id} » proche du seuil : ${detail}, à vérifier avec HASARD_RUNS=150` });
    }
  }
  return issues;
}

export const pct = (r: number): string => `${Math.round(r * 100)} %`;
