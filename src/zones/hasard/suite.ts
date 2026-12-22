/**
 * Mesure du hasard pour une zone (critère du Game Director : aucun secret trouvé dans plus de 15 %
 * de parcours aléatoires). Un fichier par zone pour que Vitest les calcule en parallèle.
 * Lancée par `npm run check:levels`, pas par `npm test` (trop longue).
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { CI_RUNS, exposureIssues, measureExposure, pct, type RandomRunOptions } from '../../world/randomRuns';
import { ZONES } from '..';
import { report } from '../report';

/** Plus de parcours en local pour une mesure plus fine : HASARD_RUNS=150 npm run check:levels */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OPTS: RandomRunOptions = { ...CI_RUNS, runs: Number(env.HASARD_RUNS) || CI_RUNS.runs };

export function randomRunSuite(zoneId: string): void {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it(`hasard : ${zoneId}`, () => {
    const zone = ZONES.find((z) => z.id === zoneId);
    expect(zone, `zone « ${zoneId} » absente de src/zones/index.ts`).toBeDefined();
    if (!zone || zone.secrets.length === 0) return;
    const exposure = measureExposure(zone, OPTS);
    const rows = [...exposure].sort((a, b) => b.rate - a.rate).map((e) => `  ${e.id.padEnd(12)} ${pct(e.rate).padStart(5)}  (pire : ${pct(e.worstRate)} depuis ${e.worstSpawn})`);
    console.log([`[niveaux] hasard ${zoneId} : ${OPTS.runs} parcours de ${OPTS.seconds} s, graine ${OPTS.seed}`, ...rows].join('\n'));
    const issues = exposureIssues(zone, exposure);
    report(issues);
    expect(issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
  }, 600_000);
}
