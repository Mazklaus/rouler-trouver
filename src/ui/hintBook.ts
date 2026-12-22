/**
 * Indices du carnet : niveau atteint (0 à 3) par secret, retenu entre les parties.
 * Règle du Game Designer : sur demande, progressif, sans pénalité ni marque « aidé ».
 */
import type { KeyValueStore } from '../game/cameraSettings';

export const MAX_HINT_LEVEL = 3;
const STORAGE_KEY = 'rouler-trouver.hints';

export class HintBook {
  private readonly levels = new Map<string, number>();

  constructor(private readonly store?: KeyValueStore & { removeItem?(key: string): void }) {
    try {
      const raw = store?.getItem(STORAGE_KEY);
      const data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      for (const [id, v] of Object.entries(data)) {
        if (typeof v === 'number' && v > 0) this.levels.set(id, Math.min(MAX_HINT_LEVEL, Math.floor(v)));
      }
    } catch {
      /* illisible : on repart sans indice */
    }
  }

  level(secretId: string): number {
    return this.levels.get(secretId) ?? 0;
  }

  /** Indices visibles pour ce secret, parmi ceux qui sont écrits. */
  visible(secretId: string, hints: readonly string[]): string[] {
    return hints.slice(0, Math.min(this.level(secretId), MAX_HINT_LEVEL));
  }

  /** Vrai s'il reste un indice plus précis à montrer. */
  canReveal(secretId: string, hints: readonly string[]): boolean {
    return this.level(secretId) < Math.min(MAX_HINT_LEVEL, hints.length);
  }

  /** Dévoile l'indice suivant. Renvoie le nouveau niveau. */
  reveal(secretId: string, hints: readonly string[]): number {
    if (this.canReveal(secretId, hints)) {
      this.levels.set(secretId, this.level(secretId) + 1);
      this.save();
    }
    return this.level(secretId);
  }

  reset(): void {
    this.levels.clear();
    try {
      if (this.store?.removeItem) this.store.removeItem(STORAGE_KEY);
      else this.save();
    } catch {
      /* idem */
    }
  }

  private save(): void {
    try {
      this.store?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.levels)));
    } catch {
      /* pas de stockage : indices valables pour la session */
    }
  }
}
