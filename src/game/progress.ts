/**
 * Progression du joueur : secrets trouvés (toutes zones), interrupteurs activés, zone courante.
 * Réveil des zones selon le nombre total de secrets. Sauvegarde en JSON. Sans Three.js ni Rapier.
 */
import type { Zone } from './zone';

export const SAVE_KEY = 'rouler-trouver/save';
export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  found: string[];
  switches: string[];
  zone: string;
  spawn: string;
}

/** Stockage minimal, pour brancher localStorage en jeu et une mémoire en test. */
export interface SaveStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export function memoryStorage(): SaveStorage {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
}

/** localStorage peut être absent ou refuser l'accès (navigation privée) : on ne plante jamais. */
export function browserStorage(): SaveStorage {
  return {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* sauvegarde indisponible : le jeu continue */
      }
    },
    remove: (k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        /* idem */
      }
    },
  };
}

export class Progress {
  private readonly found = new Set<string>();
  private readonly switches = new Set<string>();
  private readonly zoneOfSecret = new Map<string, string>();
  zone: string;
  spawn = 'default';
  /** Vrai si `load` a vraiment relu une partie (pas de sauvegarde, mauvaise version ou JSON illisible = faux). */
  restored = false;

  constructor(
    readonly zones: readonly Zone[],
    private readonly storage: SaveStorage = memoryStorage(),
  ) {
    if (zones.length === 0) throw new Error('Progress : aucune zone');
    for (const z of zones) for (const s of z.secrets) this.zoneOfSecret.set(s.id, z.id);
    this.zone = this.firstZone().id;
  }

  /** Zone de départ : la première qui est réveillée dès le début. */
  private firstZone(): Zone {
    return this.zones.find((z) => z.unlockAt <= 0) ?? this.zones[0]!;
  }

  get totalFound(): number {
    return this.found.size;
  }

  get totalSecrets(): number {
    return this.zoneOfSecret.size;
  }

  zoneById(id: string): Zone | undefined {
    return this.zones.find((z) => z.id === id);
  }

  isFound(secretId: string): boolean {
    return this.found.has(secretId);
  }

  foundIn(zoneId: string): number {
    let n = 0;
    for (const id of this.found) if (this.zoneOfSecret.get(id) === zoneId) n++;
    return n;
  }

  isUnlocked(zoneId: string): boolean {
    const z = this.zoneById(zoneId);
    return z !== undefined && this.totalFound >= z.unlockAt;
  }

  /** Réveil d'une zone, de 0 (endormie) à 1 (tous ses secrets trouvés). Une zone sans secret vaut 1. */
  wake(zoneId: string): number {
    const z = this.zoneById(zoneId);
    if (!z || z.secrets.length === 0) return 1;
    return this.foundIn(zoneId) / z.secrets.length;
  }

  isSwitchOn(id: string): boolean {
    return this.switches.has(id);
  }

  /** Active un interrupteur. Renvoie vrai s'il ne l'était pas encore. */
  pressSwitch(id: string): boolean {
    if (this.switches.has(id)) return false;
    this.switches.add(id);
    this.save();
    return true;
  }

  /** Marque un secret trouvé et renvoie les zones que cette découverte vient de réveiller. */
  markFound(secretId: string): Zone[] {
    if (this.found.has(secretId) || !this.zoneOfSecret.has(secretId)) return [];
    const before = this.zones.filter((z) => this.isUnlocked(z.id));
    this.found.add(secretId);
    this.save();
    return this.zones.filter((z) => this.isUnlocked(z.id) && !before.includes(z));
  }

  enter(zoneId: string, spawn = 'default'): void {
    this.zone = zoneId;
    this.spawn = spawn;
    this.save();
  }

  toJSON(): SaveData {
    return { version: SAVE_VERSION, found: [...this.found], switches: [...this.switches], zone: this.zone, spawn: this.spawn };
  }

  save(): void {
    this.storage.set(SAVE_KEY, JSON.stringify(this.toJSON()));
  }

  reset(): void {
    this.restored = false;
    this.found.clear();
    this.switches.clear();
    this.zone = this.firstZone().id;
    this.spawn = 'default';
    this.storage.remove(SAVE_KEY);
  }

  /**
   * Recharge la sauvegarde. Les secrets ou zones qui n'existent plus (niveaux modifiés) sont ignorés,
   * et une sauvegarde illisible repart de zéro au lieu de bloquer le jeu.
   */
  static load(zones: readonly Zone[], storage: SaveStorage): Progress {
    const p = new Progress(zones, storage);
    const raw = storage.get(SAVE_KEY);
    if (!raw) return p;
    try {
      const data = JSON.parse(raw) as Partial<SaveData>;
      if (data.version !== SAVE_VERSION) return p;
      for (const id of data.found ?? []) if (p.zoneOfSecret.has(id)) p.found.add(id);
      for (const id of data.switches ?? []) if (typeof id === 'string') p.switches.add(id);
      const zone = typeof data.zone === 'string' ? p.zoneById(data.zone) : undefined;
      if (zone && p.isUnlocked(zone.id)) {
        p.zone = zone.id;
        p.spawn = typeof data.spawn === 'string' && zone.spawns[data.spawn] ? data.spawn : 'default';
      }
      p.restored = true;
    } catch {
      /* sauvegarde corrompue : nouvelle partie */
    }
    return p;
  }
}
