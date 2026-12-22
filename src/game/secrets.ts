/** Détection des secrets d'une zone, sans Three.js ni Rapier. */
import type { Progress } from './progress';
import type { SecretDef, Vec3, Zone } from './zone';

export const SECRET_RADIUS = 0.35;

/** Un secret « déclencheur » n'existe qu'une fois son interrupteur activé. */
export function isAvailable(secret: SecretDef, progress: Progress): boolean {
  return !secret.requires || progress.isSwitchOn(secret.requires);
}

/** Secrets disponibles et non trouvés que la boule touche. Ne les marque pas. */
export function touchedSecrets(zone: Zone, progress: Progress, center: Vec3, ballRadius: number): SecretDef[] {
  return zone.secrets.filter(
    (s) => !progress.isFound(s.id) && isAvailable(s, progress) && dist(s.position, center) <= ballRadius + SECRET_RADIUS,
  );
}

/** Secret disponible non trouvé le plus proche. */
export function nearestSecret(zone: Zone, progress: Progress, from: Vec3): { secret: SecretDef | null; distance: number } {
  let best: SecretDef | null = null;
  let distance = Infinity;
  for (const s of zone.secrets) {
    if (progress.isFound(s.id) || !isAvailable(s, progress)) continue;
    const d = dist(s.position, from);
    if (d < distance) {
      distance = d;
      best = s;
    }
  }
  return { secret: best, distance };
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
