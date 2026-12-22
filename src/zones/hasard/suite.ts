/**
 * Mesure du hasard pour une zone (critère du Game Director : aucun secret trouvé dans plus de 15 %
 * de parcours aléatoires). Un fichier par zone pour que Vitest les calcule en parallèle.
 * Lancée par `npm run check:hasard` (job CI « hasard ») et `npm run check:levels`, pas par `npm test` (trop longue).
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { CI_RUNS, exposureIssues, measureExposure, pct, shardSpawns, type RandomRunOptions } from '../../world/randomRuns';
import { ZONES } from '..';
import { report } from '../report';

/** Plus de parcours par point d'arrivée en local, pour une mesure plus fine : HASARD_RUNS=150 npm run check:hasard */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OPTS: RandomRunOptions = { ...CI_RUNS, runsPerSpawn: Number(env.HASARD_RUNS) || CI_RUNS.runsPerSpawn };

/**
 * `shard` / `of` : pour une zone à beaucoup d'arrivées, la mesure est répartie sur plusieurs fichiers
 * (`<zone>-1.test.ts` … `<zone>-N.test.ts`), calculés en parallèle. Le résultat par arrivée ne change pas.
 */
export function randomRunSuite(zoneId: string, shard = 1, of = 1): void {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it(`hasard : ${zoneId}${of > 1 ? ` (${shard}/${of})` : ''}`, () => {
    const zone = ZONES.find((z) => z.id === zoneId);
    expect(zone, `zone « ${zoneId} » absente de src/zones/index.ts`).toBeDefined();
    if (!zone || zone.secrets.length === 0) return;
    const spawns = shardSpawns(zone, shard, of);
    const exposure = measureExposure(zone, OPTS, spawns);
    const rows = [...exposure]
      .sort((a, b) => b.worstRate - a.worstRate)
      .map((e) => `  ${e.id.padEnd(12)} pire ${pct(e.worstRate).padStart(5)} (${e.worstSpawn})  ·  ${spawns.map((s) => `${s} ${pct(e.bySpawn[s] ?? 0)}`).join(', ')}`);
    console.log([`[niveaux] hasard ${zoneId}${of > 1 ? ` (${shard}/${of})` : ''} : ${OPTS.runsPerSpawn} parcours de ${OPTS.seconds} s depuis chacune des arrivées ${spawns.join(', ')}, graine ${OPTS.seed}`, ...rows].join('\n'));
    const issues = exposureIssues(zone, exposure);
    report(issues);
    expect(issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
  }, 600_000);
}
