/**
 * Rendu Three.js d'une zone à partir de ses données : blocs, décors, props, portails,
 * interrupteurs, secrets. Les objets nommés (`model`) viennent du registre d'art (src/art/models.ts) ;
 * une clé inconnue est remplacée par un cube gris pour que l'oubli se voie sans planter.
 */
import * as THREE from 'three';
import { updateHint } from '../art/hint';
import { decor, hintMaterial, mesh, toon, withOutline } from '../art/materials';
import { MODELS } from '../art/models';
import { AWAKE, COCOA } from '../art/palette';
import { KIND_PALETTE, SURFACE_PALETTE } from '../art/surfaces';
import { setSwitchOn } from '../art/switches';
import { SECRET_RADIUS } from '../game/secrets';
import type { Vec3, Zone } from '../game/zone';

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
  private readonly hints: THREE.Object3D[] = [];
  private readonly portalObjects: { to: string; mesh: THREE.Mesh }[] = [];
  private readonly gatedBlocks: { requires: string; object: THREE.Object3D }[] = [];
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
        const key = KIND_PALETTE[b.kind] ?? SURFACE_PALETTE[b.surface];
        o = withOutline(mesh(new THREE.BoxGeometry(b.size.x, b.size.y, b.size.z), decor(key)), 0.02);
      }
      set(o, b.center);
      rot(o, b.rotation);
      if (b.requires) this.gatedBlocks.push({ requires: b.requires, object: o });
      this.root.add(o);
    }

    for (const d of zone.decors) {
      const o = d.model ? createModel(d.model) : mesh(new THREE.BoxGeometry(d.size.x, d.size.y, d.size.z), decor('fir'));
      o.userData.decor = true;
      set(o, d.center);
      // Les modèles d'art ont leur bas à y = 0 : on les pose au bas de la boîte du décor.
      if (d.model) o.position.y -= d.size.y / 2;
      rot(o, d.rotation);
      this.root.add(o);
      this.occluders.push({ object: o, hideout: d.hideout });
      if (!d.hideout) continue;
      // Indice lisible posé sur la cachette.
      const hint = createModel('indice');
      hint.position.set(d.center.x + d.size.x * 0.3, d.center.y + d.size.y / 2 + 0.15, d.center.z);
      this.hints.push(hint);
      this.root.add(hint);
    }

    for (const p of zone.props) {
      const o = createModel(p.model);
      set(o, p.position);
      rot(o, p.rotation);
      o.scale.setScalar(p.scale);
      this.root.add(o);
      // Un meuble peut passer devant Bouli : transparent, sauf s'il est marqué cachette.
      this.occluders.push({ object: o, hideout: p.hideout });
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
  sync(state: { isVisible: (secretId: string) => boolean; isPortalOpen: (zoneId: string) => boolean; isSwitchOn: (id: string) => boolean }): void {
    for (const [id, o] of this.secretObjects) o.visible = state.isVisible(id);
    for (const p of this.portalObjects) (p.mesh.material as THREE.MeshToonMaterial).color.setHex(state.isPortalOpen(p.to) ? AWAKE.honey : COCOA);
    for (const [id, o] of this.switchObjects) {
      const on = state.isSwitchOn(id);
      if (!setSwitchOn(o, on)) o.scale.y = on ? 0.3 : 1;
    }
    for (const g of this.gatedBlocks) g.object.visible = state.isSwitchOn(g.requires);
  }

  /** Petite animation de découverte, puis le secret disparaît. */
  pop(secretId: string): void {
    const o = this.secretObjects.get(secretId);
    if (!o) return;
    o.userData.popStart = -1;
  }

  update(time: number, camera: THREE.Camera): void {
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
    for (const h of this.hints) updateHint(h, time, camera);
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
