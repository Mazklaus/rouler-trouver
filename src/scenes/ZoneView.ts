/**
 * Rendu Three.js d'une zone à partir de ses données : blocs, décors, props, portails,
 * interrupteurs, secrets. Les objets nommés (`model`) viennent du registre d'art (src/art/models.ts) ;
 * une clé inconnue est remplacée par un cube gris pour que l'oubli se voie sans planter.
 */
import * as THREE from 'three';
import { updateHint } from '../art/hint';
import { hintMaterial, mesh, toon } from '../art/materials';
import { MODELS } from '../art/models';
import { AWAKE, COCOA } from '../art/palette';
import { createParcel, createSurfaceBlock } from '../art/surfaces';
import { setSwitchOn } from '../art/switches';
import { SECRET_RADIUS } from '../game/secrets';
import { inBox, type Vec3, type Zone } from '../game/zone';

/** Distance (m) sous laquelle l'indice d'une cachette apparaît (décision du Game Director). */
export const HINT_NEAR = 6;
/** Durée du fondu d'apparition ou de disparition d'un indice (s). */
const HINT_FADE = 0.6;

const missingWarned = new Set<string>();

/** Crée un modèle du registre, ou un cube gris de secours (avec un avertissement unique en console). */
export function createModel(key: string): THREE.Object3D {
  const factory = MODELS[key];
  if (factory) return factory();
  if (!missingWarned.has(key)) {
    missingWarned.add(key);
    console.warn(`[art] modèle « ${key} » absent de src/art/models.ts : cube de secours`);
  }
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x9a9a9a }));
  m.name = `manquant:${key}`;
  return m;
}

const set = (o: THREE.Object3D, p: Vec3): void => void o.position.set(p.x, p.y, p.z);
const rot = (o: THREE.Object3D, r: Vec3): void => void o.rotation.set(r.x, r.y, r.z);

export class ZoneView {
  readonly root = new THREE.Group();
  private readonly secretObjects = new Map<string, THREE.Object3D>();
  private readonly switchObjects = new Map<string, THREE.Object3D>();
  /** Indices posés sur les cachettes : visibles seulement près de Bouli, tant qu'il reste un secret dedans. */
  private readonly hints: { object: THREE.Object3D; center: Vec3; size: Vec3; active: boolean; fade: number }[] = [];
  private readonly portalObjects: { to: string; mesh: THREE.Mesh }[] = [];
  /** Trappe de la fin douce, si la zone en a une. */
  readonly trapdoor: THREE.Object3D | null = null;
  private readonly gated: { requires?: string; hiddenWhen?: string; object: THREE.Object3D }[] = [];
  /** Instances de Monsieur Mèche, avec leur recoin (animées par le Gameplay Programmer). */
  readonly meches: { nook: number; object: THREE.Object3D }[] = [];
  /** Décors et props qui peuvent cacher Bouli (pour la transparence de la caméra). */
  readonly occluders: { object: THREE.Object3D; hideout: boolean }[] = [];

  constructor(readonly zone: Zone) {
    this.root.name = `zone:${zone.id}`;
    for (const b of zone.blocks) {
      if (!b.visible) continue;
      let o: THREE.Object3D;
      if (b.model) {
        o = createModel(b.model);
      } else {
        o = createSurfaceBlock(b.surface, b.kind, b.size);
      }
      set(o, b.center);
      rot(o, b.rotation);
      this.gate(b, o);
      this.root.add(o);
      // Murs, parois et plateaux visibles : transparents quand ils passent devant Bouli (règle du GD,
      // pas seulement pour les petits objets). Un sol sous Bouli n'est jamais sur le rayon caméra → Bouli.
      this.occluders.push({ object: o, hideout: false });
    }

    for (const d of zone.decors) {
      const o = d.model ? createModel(d.model) : createParcel(d.size);
      o.userData.decor = true;
      set(o, d.center);
      // Les modèles d'art ont leur bas à y = 0 : on les pose au bas de la boîte du décor.
      if (d.model) o.position.y -= d.size.y / 2;
      rot(o, d.rotation);
      this.root.add(o);
      this.gate(d, o);
      this.occluders.push({ object: o, hideout: d.hideout });
      if (!d.hideout) continue;
      // Indice lisible posé sur la cachette.
      const hint = createModel('indice');
      hint.position.set(d.center.x + d.size.x * 0.3, d.center.y + d.size.y / 2 + 0.15, d.center.z);
      hint.visible = false;
      this.hints.push({ object: hint, center: d.center, size: d.size, active: true, fade: 0 });
      this.root.add(hint);
    }

    for (const p of zone.props) {
      const o = createModel(p.model);
      set(o, p.position);
      rot(o, p.rotation);
      o.scale.setScalar(p.scale);
      this.root.add(o);
      this.gate(p, o);
      // Un meuble peut passer devant Bouli : transparent, sauf s'il est marqué cachette.
      this.occluders.push({ object: o, hideout: p.hideout });
    }

    if (zone.trapdoor) {
      // Trappe de la fin douce (src/art/fin.ts) : fermée tant que la fin n'est pas atteinte.
      const t = createModel('trappe-fin');
      set(t, zone.trapdoor.position);
      rot(t, zone.trapdoor.rotation);
      this.root.add(t);
      this.trapdoor = t;
    }

    for (const p of zone.portals) {
      if (p.model) {
        // Modèle d'art (porte-malle…) : son réveil suit la zone cible (applyWake(…, p.to)).
        const o = createModel(p.model);
        o.position.set(p.center.x, p.center.y - p.size.y / 2, p.center.z);
        rot(o, p.rotation);
        this.root.add(o);
        continue;
      }
      // Provisoire : une arche simple, miel si la zone est ouverte, cacao sinon.
      const arch = new THREE.Mesh(new THREE.BoxGeometry(p.size.x, p.size.y, p.size.z * 0.3), toon(AWAKE.honey));
      set(arch, p.center);
      rot(arch, p.rotation);
      this.portalObjects.push({ to: p.to, mesh: arch });
      this.root.add(arch);
    }

    for (const m of zone.meches) {
      const o = createModel('meche');
      set(o, m.position);
      rot(o, m.rotation);
      this.meches.push({ nook: m.nook, object: o });
      this.root.add(o);
    }

    for (const s of zone.switches) {
      const o = MODELS[s.kind] ? createModel(s.kind) : mesh(new THREE.BoxGeometry(s.size.x, s.size.y, s.size.z), toon(AWAKE.terracotta));
      set(o, s.position);
      // Le levier se modélise poussé le long de +X : on l'oriente selon pushDir.
      if (s.kind === 'lever' && s.pushDir) o.rotation.y = Math.atan2(-s.pushDir.z, s.pushDir.x);
      this.switchObjects.set(s.id, o);
      this.root.add(o);
    }

    const secretGeo = new THREE.OctahedronGeometry(SECRET_RADIUS);
    for (const s of zone.secrets) {
      const o = new THREE.Mesh(secretGeo, hintMaterial);
      set(o, s.position);
      o.name = `secret:${s.id}`;
      this.secretObjects.set(s.id, o);
      this.root.add(o);
    }
  }

  /** Visibilité des secrets (trouvés, ou en attente d'un interrupteur) et état des portails/interrupteurs. */
  /** Ouverture de la trappe de fin, de 0 (fermée) à 1 (entrouverte, lumière pleine). */
  setTrapdoorOpen(k: number): void {
    const setOpen = this.trapdoor?.userData.setOpen as ((k: number) => void) | undefined;
    setOpen?.(k);
  }

  /** Force de la lumière de la trappe : 1 pendant la séquence de fin, 0 = lueur douce qui reste ensuite. */
  setTrapdoorGlow(g: number): void {
    const setGlow = this.trapdoor?.userData.setGlow as ((g: number) => void) | undefined;
    setGlow?.(g);
  }

  /** Objet lié à un interrupteur : `requires` l'affiche, `hiddenWhen` le cache (voir sync). */
  private gate(g: { requires?: string; hiddenWhen?: string }, object: THREE.Object3D): void {
    if (!g.requires && !g.hiddenWhen) return;
    this.gated.push({ object, ...(g.requires && { requires: g.requires }), ...(g.hiddenWhen && { hiddenWhen: g.hiddenWhen }) });
  }

  sync(state: { isVisible: (secretId: string) => boolean; isPortalOpen: (zoneId: string) => boolean; isSwitchOn: (id: string) => boolean }): void {
    for (const [id, o] of this.secretObjects) o.visible = state.isVisible(id);
    // Une cachette n'a d'indice que si elle contient encore un secret disponible (boîte élargie d'1 m).
    for (const h of this.hints) {
      const box = { x: h.size.x + 2, y: h.size.y + 2, z: h.size.z + 2 };
      h.active = this.zone.secrets.some((sec) => state.isVisible(sec.id) && inBox(h.center, box, sec.position));
    }
    for (const p of this.portalObjects) (p.mesh.material as THREE.MeshToonMaterial).color.setHex(state.isPortalOpen(p.to) ? AWAKE.honey : COCOA);
    for (const [id, o] of this.switchObjects) {
      const on = state.isSwitchOn(id);
      if (!setSwitchOn(o, on)) o.scale.y = on ? 0.3 : 1;
    }
    for (const g of this.gated) {
      g.object.visible = (!g.requires || state.isSwitchOn(g.requires)) && (!g.hiddenWhen || !state.isSwitchOn(g.hiddenWhen));
    }
  }

  /** Petite animation de découverte, puis le secret disparaît. */
  pop(secretId: string): void {
    const o = this.secretObjects.get(secretId);
    if (!o) return;
    o.userData.popStart = -1;
  }

  /**
   * @param ball centre de Bouli : les indices n'apparaissent qu'à moins de HINT_NEAR mètres, avec un fondu.
   * @param dt temps écoulé depuis l'image précédente (s)
   */
  update(time: number, camera: THREE.Camera, ball: Vec3, dt: number): void {
    for (const o of this.secretObjects.values()) {
      if (!o.visible) continue;
      o.rotation.y = time * 1.5;
      if (o.userData.popStart !== undefined) {
        if (o.userData.popStart < 0) o.userData.popStart = time;
        const k = (time - (o.userData.popStart as number)) / 0.4;
        o.scale.setScalar(1 + 2 * k);
        if (k >= 1) {
          o.visible = false;
          delete o.userData.popStart;
          o.scale.setScalar(1);
        }
      } else {
        o.scale.setScalar(1 + 0.1 * Math.sin(time * 4));
      }
    }
    for (const h of this.hints) {
      const d = Math.hypot(h.center.x - ball.x, h.center.z - ball.z);
      const target = h.active && d < HINT_NEAR ? 1 : 0;
      const step = dt / HINT_FADE;
      h.fade = target > h.fade ? Math.min(target, h.fade + step) : Math.max(target, h.fade - step);
      h.object.visible = h.fade > 0.01;
      if (!h.object.visible) continue;
      updateHint(h.object, time, camera);
      h.object.scale.setScalar(h.fade);
    }
  }

  /** Libère géométries et matières propres à la zone (les matières partagées de l'art sont gardées). */
  dispose(): void {
    this.root.removeFromParent();
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      geos.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m !== hintMaterial && !m.userData.paletteKey) mats.add(m);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  }
}
