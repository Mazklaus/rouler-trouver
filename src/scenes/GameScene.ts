/**
 * Scène de jeu : charge une zone (physique + rendu), fait rouler Bouli, gère secrets,
 * interrupteurs, portails et caméra, et publie tout sur le bus d'évènements.
 */
import * as THREE from 'three';
import { createLighting, applyAtticBackground, type AtticLighting } from '../art/lighting';
import { applyWake } from '../art/materials';
import { BALL, type MoveInput } from '../game/control';
import type { EventBus } from '../game/events';
import type { Progress } from '../game/progress';
import { isAvailable, nearestSecret, touchedSecrets } from '../game/secrets';
import { activates } from '../game/switches';
import { inBox, type Zone } from '../game/zone';
import { ENDING_AT } from '../zones';
import { FIXED_DT, ZoneWorld } from '../world/ZoneWorld';
import { createModel, ZoneView } from './ZoneView';

/** Caméra 3/4 plongeante en orbite autour de la boule. */
const CAMERA = { distance: 16, minPitch: 0.35, maxPitch: 1.25, startPitch: 0.85, follow: 6, mouseSensitivity: 0.005 };
/** Délai après une arrivée pendant lequel les portails sont ignorés (évite l'aller-retour immédiat). */
const PORTAL_COOLDOWN = 0.75;

export class GameScene {
  private readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  private readonly lighting: AtticLighting;
  private readonly bouli: THREE.Object3D;
  private readonly keys = new Set<string>();
  private readonly cameraTarget = new THREE.Vector3();
  private world!: ZoneWorld;
  private view!: ZoneView;
  private zone!: Zone;
  private yaw = 0;
  private pitch = CAMERA.startPitch;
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
    this.bindInput();
    this.loadZone(progress.zone, progress.spawn);
  }

  get currentZone(): Zone {
    return this.zone;
  }

  /** Quitte la zone courante (libère physique et rendu) et entre dans `zoneId`. */
  loadZone(zoneId: string, spawn = 'default'): void {
    const zone = this.progress.zoneById(zoneId) ?? this.progress.zones[0]!;
    const at = zone.spawns[spawn] ?? zone.spawns.default!;
    this.world?.free();
    this.view?.dispose();

    this.zone = zone;
    this.world = new ZoneWorld(zone, at, (id) => this.progress.isSwitchOn(id));
    this.view = new ZoneView(zone);
    this.scene.add(this.view.root);
    this.progress.enter(zone.id, zone.spawns[spawn] ? spawn : 'default');
    this.syncView();
    this.applyWakes();

    this.bouli.position.set(at.x, at.y, at.z);
    this.cameraTarget.copy(this.bouli.position);
    this.accumulator = 0;
    this.portalCooldown = PORTAL_COOLDOWN;
    this.bus.emit('zone:enter', { zone, spawn, wake: this.progress.wake(zone.id) });
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.keys.clear();
    this.bus.emit('notebook:toggle', { open: paused });
  }

  /** Appelée à chaque image avec le temps écoulé en secondes. */
  update(dt: number): void {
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
    this.updateCamera(dt);
    this.lighting.update(this.bouli.position, this.elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  /** Un pas de simulation. Renvoie vrai si la zone a changé. */
  private fixedStep(): boolean {
    const events = this.world.step({ move: this.moveInput(), jump: this.jumpQueued, cameraYaw: this.yaw });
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
      }
    }

    for (const s of touchedSecrets(this.zone, this.progress, p, BALL.radius)) {
      const unlocked = this.progress.markFound(s.id);
      const wake = this.progress.wake(this.zone.id);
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
    applyWake(this.progress.wake(this.zone.id), 'current');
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

  private updateCamera(dt: number): void {
    const p = this.bouli.position;
    this.cameraTarget.lerp(p, 1 - Math.exp(-CAMERA.follow * dt));
    const d = CAMERA.distance;
    const horizontal = d * Math.cos(this.pitch);
    this.camera.position.set(
      this.cameraTarget.x + horizontal * Math.sin(this.yaw),
      this.cameraTarget.y + d * Math.sin(this.pitch),
      this.cameraTarget.z + horizontal * Math.cos(this.yaw),
    );
    this.camera.lookAt(this.cameraTarget);
  }

  private moveInput(): MoveInput {
    // Touches lues par position physique (e.code) : ZQSD en AZERTY = WASD en QWERTY.
    const k = this.keys;
    const right = k.has('ArrowRight') || k.has('KeyD');
    const left = k.has('ArrowLeft') || k.has('KeyA');
    const up = k.has('ArrowUp') || k.has('KeyW');
    const down = k.has('ArrowDown') || k.has('KeyS');
    return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (up ? 1 : 0) - (down ? 1 : 0) };
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) this.setPaused(!this.paused);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && !this.paused) this.jumpQueued = true;
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // Caméra : glisser avec la souris pour tourner autour de la boule.
    const canvas = this.renderer.domElement;
    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointerup', () => (dragging = false));
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging || this.paused) return;
      this.yaw -= e.movementX * CAMERA.mouseSensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * CAMERA.mouseSensitivity, CAMERA.minPitch, CAMERA.maxPitch);
    });
  }
}
