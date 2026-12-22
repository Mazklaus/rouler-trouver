/**
 * Chrono de développement (?chrono), invisible pour le joueur : écrit dans la console
 * le temps de chaque secret, le temps passé dans chaque zone et le temps du 45e secret (fin douce).
 * Demande du Game Designer pour mesurer la durée visée (fin vers 1 h 45, environ 2,3 min par secret).
 * Le temps compte le jeu seulement : carnet ouvert = pause. Il repart de zéro à chaque chargement.
 */
import type { EventBus } from './events';

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m > 0) return `${m} min ${String(r).padStart(2, '0')} s`;
  return `${r} s`;
}

export function installChrono(bus: EventBus, now: () => number = () => performance.now() / 1000, log: (line: string) => void = (l) => console.info(l)): void {
  let paused = false;
  let pausedTotal = 0;
  let pausedAt = 0;
  const start = now();
  const play = (): number => (paused ? pausedAt : now()) - start - pausedTotal;

  let lastSecret = 0;
  let zone: { id: string; since: number } | null = null;
  let secretsInZone = 0;

  bus.on('notebook:toggle', ({ open }) => {
    if (open === paused) return;
    if (open) pausedAt = now();
    else pausedTotal += now() - pausedAt;
    paused = open;
  });
  bus.on('zone:enter', ({ zone: z }) => {
    const t = play();
    if (zone) log(`[chrono] zone ${zone.id} : ${formatDuration(t - zone.since)} (${secretsInZone} secret(s))`);
    zone = { id: z.id, since: t };
    secretsInZone = 0;
  });
  bus.on('secret:found', ({ secret, totalFound }) => {
    const t = play();
    secretsInZone++;
    log(`[chrono] secret ${secret.id} : ${formatDuration(t - lastSecret)} (partie ${formatDuration(t)}, ${totalFound} trouvés)`);
    lastSecret = t;
  });
  bus.on('ending', ({ totalFound }) => log(`[chrono] fin douce (${totalFound}e secret) : ${formatDuration(play())}`));
  log('[chrono] chrono de développement actif (temps de jeu, carnet exclu)');
}
