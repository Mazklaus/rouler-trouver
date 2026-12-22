/**
 * Monde physique Rapier d'une zone (sans Three.js) : blocs statiques et boule dynamique.
 * Rapier doit être initialisé (`await RAPIER.init()`) avant de créer un ZoneWorld.
 * Appeler `free()` en quittant la zone.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BALL, inputToWorld, pushDelta, SafePoint, type MoveInput } from '../game/control';
import { quatFromEuler, type Surface, type Vec3, type Zone } from '../game/zone';

export const FIXED_DT = 1 / 60;

export interface StepInput {
  move: MoveInput;
  /** Vrai sur le pas où le saut est demandé. */
  jump: boolean;
  /** Angle de la caméra autour de Y (voir inputToWorld). */
  cameraYaw: number;
}

export type StepEvent = 'jump' | 'bounce' | 'land' | 'respawn';

interface GroundHit {
  normalY: number;
  bounce: boolean;
  surface: Surface;
}

export class ZoneWorld {
  readonly world: RAPIER.World;
  readonly ball: RAPIER.RigidBody;
  private readonly bounceColliders = new Set<number>();
  private readonly surfaces = new Map<number, Surface>();
  /** Colliders des blocs liés à un interrupteur (`requires` / `hiddenWhen`). */
  private readonly gated: { collider: RAPIER.Collider; requires?: string; hiddenWhen?: string }[] = [];
  /** Interrupteurs activés, vus par le monde physique. */
  private readonly switchesOn = new Set<string>();
  private wasGrounded = true;
  /** Matière sous la boule au dernier pas (null en l'air). */
  surface: Surface | null = null;
  /** Vitesse verticale juste avant le dernier atterrissage (m/s, positive). */
  lastImpact = 0;
  private readonly safe: SafePoint;
  /** Pas restants pendant lesquels on ignore le sol, juste après un saut ou un rebond. */
  private liftoff = 0;

  constructor(
    readonly level: Zone,
    spawn: Vec3 = level.spawns.default!,
    isSwitchOn: (id: string) => boolean = () => false,
  ) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_DT;

    for (const b of level.blocks) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(b.center.x, b.center.y, b.center.z)
          .setRotation(quatFromEuler(b.rotation)),
      );
      const desc = RAPIER.ColliderDesc.cuboid(b.size.x / 2, b.size.y / 2, b.size.z / 2).setFriction(1);
      if (b.kind === 'bounce') desc.setRestitution(0.8);
      const collider = this.world.createCollider(desc, body);
      if (b.kind === 'bounce') this.bounceColliders.add(collider.handle);
      this.surfaces.set(collider.handle, b.surface);
      if (b.requires || b.hiddenWhen) {
        for (const id of [b.requires, b.hiddenWhen]) if (id && isSwitchOn(id)) this.switchesOn.add(id);
        const g = { collider, ...(b.requires && { requires: b.requires }), ...(b.hiddenWhen && { hiddenWhen: b.hiddenWhen }) };
        this.gated.push(g);
        this.applyGate(g);
      }
    }

    const s = spawn;
    this.ball = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(s.x, s.y, s.z).setCcdEnabled(true).setCanSleep(false),
    );
    this.world.createCollider(RAPIER.ColliderDesc.ball(BALL.radius).setFriction(1).setDensity(1), this.ball);
    this.safe = new SafePoint(s);
  }

  get position(): Vec3 {
    const t = this.ball.translation();
    return { x: t.x, y: t.y, z: t.z };
  }

  get velocity(): Vec3 {
    const v = this.ball.linvel();
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Avance la simulation d'un pas fixe et renvoie les évènements survenus. */
  step(input: StepInput): StepEvent[] {
    const events: StepEvent[] = [];
    const ground = this.liftoff > 0 ? null : this.groundBelow();
    if (this.liftoff > 0) this.liftoff--;
    const grounded = ground !== null;
    const v = this.velocity;
    if (grounded && !this.wasGrounded) {
      this.lastImpact = Math.max(0, -v.y);
      events.push('land');
    }
    this.wasGrounded = grounded;
    this.surface = ground?.surface ?? null;

    const dir = inputToWorld(input.move, input.cameraYaw);
    const pushing = dir.x !== 0 || dir.z !== 0;
    const dv = pushDelta(dir, v, grounded, FIXED_DT);
    let vy = v.y;
    if (ground?.bounce) {
      vy = BALL.bounceSpeed;
      this.liftoff = 10;
      events.push('bounce');
    } else if (input.jump && grounded) {
      vy = BALL.jumpSpeed;
      this.liftoff = 10;
      events.push('jump');
    }
    this.ball.setLinvel({ x: v.x + dv.x, y: vy, z: v.z + dv.z }, true);

    const damping = grounded && !pushing ? BALL.releaseDamping : BALL.rollingDamping;
    this.ball.setLinearDamping(damping);
    this.ball.setAngularDamping(damping);

    this.world.step();

    const p = this.position;
    if (p.y < this.level.killY) {
      const back = this.safe.value;
      this.ball.setTranslation({ x: back.x, y: back.y + 0.05, z: back.z }, true);
      this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
      events.push('respawn');
    } else if (ground) {
      this.safe.update(p, true, ground.normalY, ground.bounce, this.surroundedByGround(p));
    }
    return events;
  }

  private castDown(from: Vec3, maxDist: number): RAPIER.RayColliderIntersection | null {
    const ray = new RAPIER.Ray(from, { x: 0, y: -1, z: 0 });
    return this.world.castRayAndGetNormal(ray, maxDist, true, undefined, undefined, undefined, this.ball);
  }

  private groundBelow(): GroundHit | null {
    const hit = this.castDown(this.position, BALL.radius + 0.15);
    if (!hit) return null;
    const h = hit.collider.handle;
    return { normalY: hit.normal.y, bounce: this.bounceColliders.has(h), surface: this.surfaces.get(h) ?? this.level.surface };
  }

  private surroundedByGround(p: Vec3): boolean {
    const m = 1.5;
    const probes = [
      { x: p.x + m, y: p.y, z: p.z },
      { x: p.x - m, y: p.y, z: p.z },
      { x: p.x, y: p.y, z: p.z + m },
      { x: p.x, y: p.y, z: p.z - m },
    ];
    return probes.every((q) => {
      const hit = this.castDown(q, BALL.radius + 0.3);
      return hit !== null && !this.bounceColliders.has(hit.collider.handle);
    });
  }

  /** Active les blocs qui attendaient cet interrupteur. */
  /** Pose Bouli immobile à `at` (séquence de fin). */
  placeAt(at: Vec3): void {
    this.ball.setTranslation({ x: at.x, y: at.y, z: at.z }, true);
    this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** Fait tourner Bouli sur lui-même autour de la verticale (séquence de fin), à appeler avant step. */
  spin(rate: number): void {
    this.ball.setAngvel({ x: 0, y: rate, z: 0 }, true);
  }

  enableSwitch(id: string): void {
    this.switchesOn.add(id);
    for (const g of this.gated) if (g.requires === id || g.hiddenWhen === id) this.applyGate(g);
  }

  private applyGate(g: { collider: RAPIER.Collider; requires?: string; hiddenWhen?: string }): void {
    const shown = (!g.requires || this.switchesOn.has(g.requires)) && (!g.hiddenWhen || !this.switchesOn.has(g.hiddenWhen));
    g.collider.setEnabled(shown);
  }

  /** Bouli est-il posé au sol (au dernier pas) ? */
  get grounded(): boolean {
    return this.wasGrounded;
  }

  /** Libère la mémoire WASM du monde. Le ZoneWorld est inutilisable ensuite. */
  free(): void {
    this.world.free();
  }
}
