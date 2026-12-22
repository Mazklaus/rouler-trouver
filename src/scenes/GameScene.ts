/**
 * Scène de jeu : charge une zone (physique + rendu), fait rouler Bouli, gère secrets,
 * interrupteurs, portails et caméra, et publie tout sur le bus d'évènements.
 */
import * as THREE from 'three';
import { createLighting, applyAtticBackground, type AtticLighting } from '../art/lighting';
import { applyWake } from '../art/materials';
import { loadSettings } from '../game/cameraSettings';
import { BALL } from '../game/control';
import { emptyFrame, type InputFrame } from '../game/input';
import type { EventBus } from '../game/events';
import type { Progress } from '../game/progress';
import { isAvailable, nearestSecret, touchedSecrets } from '../game/secrets';
import { activates } from '../game/switches';
import { inBox, type Zone } from '../game/zone';
import { ENDING_AT } from '../zones';
import { Controls, movementKeysLabel } from '../input/Controls';
import { FIXED_DT, ZoneWorld } from '../world/ZoneWorld';
import { CameraRig } from './CameraRig';
import { CameraSettingsPanel } from './CameraSettingsPanel';
import { MecheAnimator } from './MecheAnimator';
import { NookWake } from './NookWake';
import { createModel, ZoneView } from './ZoneView';

/** Stockage des réglages (null si le navigateur le bloque). */
function settingsStore(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
/** Délai après une arrivée pendant lequel les portails sont ignorés (évite l'aller-retour immédiat). */
const PORTAL_COOLDOWN = 0.75;

export class GameScene {
  private readonly scene = new THREE.Scene();
  private readonly lighting: AtticLighting;
  private readonly bouli: THREE.Object3D;
  private readonly controls: Controls;
  private readonly rig: CameraRig;
  /** Réglages de caméra à insérer dans le carnet. */
  readonly cameraSettingsPanel: CameraSettingsPanel;
  private input: InputFrame = emptyFrame();
  private world!: ZoneWorld;
  private view!: ZoneView;
  private zone!: Zone;
  private meches!: MecheAnimator;
  private nookWake!: NookWake;
  private jumpQueued = false;
  private paused = false;
  private accumulator = 0;
  private elapsed = 0;
  private portalCooldown = 0;
  private lockedPortalShown: string | null = null;
  private endingSent: boolean;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly progress: Progress,
    private readonly bus: EventBus,
  ) {
    applyAtticBackground(this.scene);
    this.lighting = createLighting();
    this.scene.add(this.lighting.group);
    this.bouli = createModel('bouli');
    this.scene.add(this.bouli);
    this.endingSent = progress.totalFound >= ENDING_AT;

    this.rig = new CameraRig(this.scene, BALL.radius);
    const store = settingsStore();
    this.rig.settings = loadSettings(store);
    this.cameraSettingsPanel = new CameraSettingsPanel(this.rig.settings, store, (s) => (this.rig.settings = s));
    this.controls = new Controls(renderer.domElement);
    const announce = async (): Promise<void> =>
      this.bus.emit('input:device', { device: this.controls.device, moveKeys: await movementKeysLabel() });
    this.controls.onDeviceChange = () => void announce();
    void announce();

    this.loadZone(progress.zone, progress.spawn);
  }

  get camera(): THREE.PerspectiveCamera {
    return this.rig.camera;
  }

  get currentZone(): Zone {
    return this.zone;
  }

  /** Quitte la zone courante (libère physique et rendu) et entre dans `zoneId`. */
  loadZone(zoneId: string, spawn = 'default'): void {
    const zone = this.progress.zoneById(zoneId) ?? this.progress.zones[0]!;
    const at = zone.spawns[spawn] ?? zone.spawns.default!;
    this.world?.free();
    this.rig.clearOccluders();
    this.view?.dispose();

    this.zone = zone;
    this.world = new ZoneWorld(zone, at, (id) => this.progress.isSwitchOn(id));
    this.view = new ZoneView(zone);
    this.scene.add(this.view.root);
    this.progress.enter(zone.id, zone.spawns[spawn] ? spawn : 'default');
    this.syncView();
    for (const o of this.view.occluders) this.rig.addOccluder(o.object, o.hideout);
    this.meches = new MecheAnimator(this.view.meches, (position) => this.bus.emit('meche:click', { position }));
    this.nookWake = new NookWake(zone, this.view.root, (n) => this.foundInNook(n), this.progress.wake(zone.id) >= 1);
    this.applyWakes();

    this.bouli.position.set(at.x, at.y, at.z);
    this.rig.snapTo(this.bouli.position);
    this.accumulator = 0;
    this.portalCooldown = PORTAL_COOLDOWN;
    this.bus.emit('zone:enter', { zone, spawn, wake: this.progress.wake(zone.id) });
  }

  resize(width: number, height: number): void {
    this.rig.resize(width, height);
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.controls.clear();
    this.jumpQueued = false;
    this.bus.emit('notebook:toggle', { open: paused });
  }

  /** Appelée à chaque image avec le temps écoulé en secondes. */
  update(dt: number): void {
    this.input = this.controls.poll(dt);
    if (this.input.notebook) this.setPaused(!this.paused);
    else if (this.paused) this.cameraSettingsPanel.handle(this.input);
    else if (this.input.jump) this.jumpQueued = true;

    if (!this.paused) {
      this.accumulator = Math.min(this.accumulator + dt, 0.25);
      while (this.accumulator >= FIXED_DT) {
        this.accumulator -= FIXED_DT;
        if (this.fixedStep()) return; // changement de zone : on reprend à l'image suivante
      }
      this.elapsed += dt;
      const p = this.world.position;
      const v = this.world.velocity;
      this.bus.emit('ball:roll', { speed: Math.hypot(v.x, v.y, v.z), surface: this.world.surface, position: p });
      this.bus.emit('secret:nearest', nearestSecret(this.zone, this.progress, p));
    }

    const p = this.world.position;
    const r = this.world.ball.rotation();
    this.bouli.position.set(p.x, p.y, p.z);
    this.bouli.quaternion.set(r.x, r.y, r.z, r.w);
    this.view.update(this.elapsed, this.camera);
    this.rig.update(this.paused ? emptyFrame() : this.input, this.bouli.position, dt);
    this.meches.update({ ball: p, remaining: (n) => this.remainingInNook(n), time: this.elapsed }, dt);
    this.nookWake.update(this.elapsed);
    this.lighting.update(this.bouli.position, this.elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  /** Un pas de simulation. Renvoie vrai si la zone a changé. */
  private fixedStep(): boolean {
    const events = this.world.step({ move: this.input.move, jump: this.jumpQueued, cameraYaw: this.rig.yaw });
    this.jumpQueued = false;
    const p = this.world.position;
    for (const e of events) {
      if (e === 'jump') this.bus.emit('ball:jump', { position: p });
      else if (e === 'bounce') this.bus.emit('ball:bounce', { position: p });
      else if (e === 'land') this.bus.emit('ball:land', { position: p, impact: this.world.lastImpact });
      else this.bus.emit('ball:respawn', { position: p });
    }

    for (const s of this.zone.switches) {
      if (this.progress.isSwitchOn(s.id)) continue;
      // Boîte de contact élargie du rayon de la boule.
      const r2 = 2 * BALL.radius;
      const touching = inBox(s.position, { x: s.size.x + r2, y: s.size.y + r2, z: s.size.z + r2 }, p);
      const onTop = touching && this.world.grounded && p.y > s.position.y + s.size.y / 2;
      const contact = { onTop, touching, velocity: this.world.velocity };
      if (activates({ id: s.id, kind: s.kind, position: s.position, ...(s.pushDir && { pushDir: s.pushDir }) }, contact) && this.progress.pressSwitch(s.id)) {
        this.world.enableSwitch(s.id);
        this.bus.emit('switch:pressed', { id: s.id, zone: this.zone });
        this.syncView();
        this.panToEffect(s.id);
      }
    }

    for (const s of touchedSecrets(this.zone, this.progress, p, BALL.radius)) {
      const unlocked = this.progress.markFound(s.id);
      const wake = this.progress.wake(this.zone.id);
      this.nookWake.secretFound(s.nook, s.nook === undefined ? 0 : this.foundInNook(s.nook), wake >= 1, this.elapsed);
      this.applyWakes();
      this.view.pop(s.id);
      this.bus.emit('secret:found', {
        secret: s,
        zone: this.zone,
        totalFound: this.progress.totalFound,
        foundInZone: this.progress.foundIn(this.zone.id),
        wake,
      });
      for (const z of unlocked) this.bus.emit('zone:unlocked', { zone: z });
      if (unlocked.length) this.syncView();
      if (!this.endingSent && this.progress.totalFound >= ENDING_AT) {
        this.endingSent = true;
        this.bus.emit('ending', { totalFound: this.progress.totalFound });
      }
    }

    this.portalCooldown -= FIXED_DT;
    const portal = this.zone.portals.find((q) => inBox(q.center, q.size, p));
    if (!portal) this.lockedPortalShown = null;
    if (portal && this.portalCooldown <= 0) {
      if (this.progress.isUnlocked(portal.to)) {
        this.loadZone(portal.to, portal.spawn);
        return true;
      }
      if (this.lockedPortalShown !== portal.to) {
        this.lockedPortalShown = portal.to;
        const target = this.progress.zoneById(portal.to)!;
        this.bus.emit('portal:locked', { zone: target, missing: target.unlockAt - this.progress.totalFound });
      }
    }
    return false;
  }

  /** Réveil des couleurs : la région chargée selon ses secrets, les portes des autres zones selon leur ouverture. */
  private applyWakes(): void {
    // Avec des recoins, le réveil de la région chargée est animé par NookWake (recoin par recoin).
    if (this.zone.nooks.length === 0) applyWake(this.progress.wake(this.zone.id), 'current');
    for (const z of this.progress.zones) if (z.id !== this.zone.id) applyWake(this.progress.isUnlocked(z.id) ? 1 : 0, z.id);
  }

  private syncView(): void {
    this.view.sync({
      isVisible: (id) => {
        const s = this.zone.secrets.find((x) => x.id === id);
        return !!s && !this.progress.isFound(id) && isAvailable(s, this.progress);
      },
      isPortalOpen: (id) => this.progress.isUnlocked(id),
      isSwitchOn: (id) => this.progress.isSwitchOn(id),
    });
  }

  private foundInNook(nook: number): number {
    return this.zone.secrets.filter((s) => s.nook === nook && this.progress.isFound(s.id)).length;
  }

  /** Secrets du recoin pas encore trouvés (même ceux qu'un interrupteur garde encore cachés). */
  private remainingInNook(nook: number): number {
    return this.zone.secrets.filter((s) => s.nook === nook && !this.progress.isFound(s.id)).length;
  }

  /** Si l'effet d'un interrupteur (pont, secret qui apparaît) est hors champ, la caméra va le montrer. */
  private panToEffect(switchId: string): void {
    const targets = [
      ...this.zone.blocks.filter((b) => b.requires === switchId).map((b) => b.center),
      ...this.zone.secrets.filter((s) => s.requires === switchId).map((s) => s.position),
    ];
    const at = targets[0];
    if (!at) return;
    const point = new THREE.Vector3(at.x, at.y, at.z);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse),
    );
    if (!frustum.containsPoint(point)) this.rig.panTo(point);
  }
}
