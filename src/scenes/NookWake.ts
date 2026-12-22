/**
 * Réveil des couleurs par recoin (règles de production 3D) : chaque objet coloré de la zone est
 * rattaché au recoin qui le contient ; il se recolore d'un cran à chaque secret de ce recoin.
 * Ce qui n'est dans aucun recoin (sol, murs, liaisons) se réveille avec la région complète.
 */
import * as THREE from 'three';
import { applyWake, decor } from '../art/materials';
import type { PaletteKey } from '../art/palette';
import { NookAwakening, nookOf, regionWake } from '../game/awakening';
import type { Zone } from '../game/zone';

export class NookWake {
  private readonly nooks = new Map<number, NookAwakening>();
  private regionCompleteAt: number | null = null;

  constructor(
    private readonly zone: Zone,
    root: THREE.Object3D,
    foundIn: (nook: number) => number,
    regionComplete: boolean,
  ) {
    for (const n of zone.nooks) {
      const count = zone.secrets.filter((s) => s.nook === n.id).length;
      const a = new NookAwakening(count);
      a.setFound(foundIn(n.id));
      this.nooks.set(n.id, a);
    }
    if (regionComplete) this.regionCompleteAt = -Infinity;
    if (this.nooks.size) this.assign(root);
  }

  /** Un secret du recoin `nook` vient d'être trouvé. */
  secretFound(nook: number | undefined, foundInNook: number, regionComplete: boolean, now: number): void {
    if (nook !== undefined) this.nooks.get(nook)?.found(foundInNook, now);
    if (regionComplete && this.regionCompleteAt === null) this.regionCompleteAt = now;
  }

  /** Recolore les matières de chaque recoin et des liaisons. */
  update(now: number): void {
    if (this.nooks.size === 0) return;
    for (const [id, a] of this.nooks) applyWake(a.value(now), this.key(id));
    applyWake(this.regionCompleteAt === null ? 0 : regionWake(now - this.regionCompleteAt), 'current');
  }

  private key(nook: number): string {
    return `${this.zone.id}#recoin-${nook}`;
  }

  /** Remplace la matière de décor « current » de chaque objet par celle de son recoin. */
  private assign(root: THREE.Object3D): void {
    const box = new THREE.Box3();
    const sphere = new THREE.Sphere();
    root.updateMatrixWorld(true);
    // On rattache des objets entiers (enfants directs de la zone), pas des morceaux de modèle.
    for (const object of root.children) {
      box.setFromObject(object);
      if (box.isEmpty()) continue;
      box.getBoundingSphere(sphere);
      const nook = nookOf({ x: sphere.center.x, z: sphere.center.z }, sphere.radius, this.zone.nooks);
      if (nook === null) continue;
      object.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const swap = (m: THREE.Material): THREE.Material =>
          m.userData.zone === 'current' && m.userData.paletteKey ? decor(m.userData.paletteKey as PaletteKey, this.key(nook)) : m;
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
    }
  }
}
