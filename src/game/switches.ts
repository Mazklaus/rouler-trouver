/** Déclencheurs : plaque, bouton, levier (règles de production 3D, partie 4). Sans Three.js ni Rapier. */
import type { Vec3 } from './level';

export const SWITCHES = {
  /** Vitesse minimale de poussée latérale d'un levier (m/s). */
  leverMinSpeed: 2,
} as const;

export type SwitchKind = 'plate' | 'button' | 'lever';

export interface SwitchDef {
  id: string;
  kind: SwitchKind;
  position: Vec3;
  /** Pour un levier : direction horizontale de poussée qui l'active (normalisée en interne). */
  pushDir?: { x: number; z: number };
}

/** Contact de Bouli avec un déclencheur, tel que le voit la physique. */
export interface SwitchContact {
  /** Bouli est posé dessus (plaque). */
  onTop: boolean;
  /** Bouli le touche, d'où qu'il vienne (bouton). */
  touching: boolean;
  velocity: Vec3;
}

/** Ce contact active-t-il le déclencheur ? */
export function activates(def: SwitchDef, c: SwitchContact): boolean {
  switch (def.kind) {
    case 'plate':
      return c.onTop;
    case 'button':
      // Même à l'arrêt, ou en tombant dessus.
      return c.touching;
    case 'lever': {
      if (!c.touching) return false;
      const d = def.pushDir ?? { x: 1, z: 0 };
      const len = Math.hypot(d.x, d.z) || 1;
      const along = (c.velocity.x * d.x + c.velocity.z * d.z) / len;
      return along >= SWITCHES.leverMinSpeed;
    }
  }
}

/** Mémoire des déclencheurs activés : permanents, sans minuterie ni retour en arrière. */
export class SwitchBoard {
  private readonly on = new Set<string>();

  constructor(private readonly defs: readonly SwitchDef[]) {}

  isOn(id: string): boolean {
    return this.on.has(id);
  }

  /** Enregistre un contact ; renvoie vrai si le déclencheur vient de s'activer. */
  contact(id: string, c: SwitchContact): boolean {
    if (this.on.has(id)) return false;
    const def = this.defs.find((d) => d.id === id);
    if (!def || !activates(def, c)) return false;
    this.on.add(id);
    return true;
  }

  /** Un effet (ou un secret) qui demande ces déclencheurs est-il ouvert ? Tous, dans n'importe quel ordre. */
  allOn(requires: readonly string[]): boolean {
    return requires.every((id) => this.on.has(id));
  }

  /** Pour la sauvegarde. */
  get activeIds(): string[] {
    return [...this.on];
  }

  restore(ids: readonly string[]): void {
    for (const id of ids) this.on.add(id);
  }
}
