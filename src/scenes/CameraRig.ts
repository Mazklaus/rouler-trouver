/**
 * Caméra 3/4 plongeante en orbite autour de Bouli : rotation, zoom, réglages du carnet,
 * décor transparent quand il cache Bouli, silhouette de Bouli derrière une cachette,
 * et panoramique interruptible vers un effet hors champ.
 */
import * as THREE from 'three';
import { applyLook, DEFAULT_SETTINGS, panWeight, type CameraSettings, type Orbit } from '../game/cameraSettings';
import type { InputFrame } from '../game/input';

export const RIG = {
  startPitch: 0.85,
  startDistance: 16,
  /** Raideur du suivi de Bouli (1/s). */
  follow: 6,
  /** Opacité d'un décor qui cache Bouli. */
  fadedOpacity: 0.25,
  /** Vitesse du fondu (1/s). */
  fadeSpeed: 8,
  /** Durée du panoramique vers un effet hors champ (s). */
  panDuration: 1.5,
} as const;

interface FadedMesh {
  mesh: THREE.Mesh;
  /** Matières d'origine (souvent partagées et recolorées par le réveil). */
  originals: THREE.Material[];
  /** Copies transparentes, créées seulement pendant le fondu. */
  copies: THREE.Material[] | null;
}

interface Occluder {
  root: THREE.Object3D;
  /** Une cachette ne devient jamais transparente : elle révélerait le secret. */
  hideout: boolean;
  meshes: FadedMesh[];
  /** Contours (coque inversée cacao) : masqués pendant le fondu, sinon un grand mur reste une plaque sombre. */
  outlines: THREE.Object3D[];
  opacity: number;
}

interface Pan {
  target: THREE.Vector3;
  t: number;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  settings: CameraSettings = { ...DEFAULT_SETTINGS };
  /** Vrai sur l'image où un décor marqué cachette passe devant Bouli. */
  hiddenBehindHideout = false;

  private orbit: Orbit = { yaw: 0, pitch: RIG.startPitch, distance: RIG.startDistance };
  private readonly target = new THREE.Vector3();
  private readonly occluders = new Map<THREE.Object3D, Occluder>();
  /** Mesh touché par un rayon → décor auquel il appartient. */
  private readonly meshOwner = new Map<THREE.Object3D, Occluder>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly silhouette: THREE.Mesh;
  private pan: Pan | null = null;

  /**
   * @param scene scène où ajouter la silhouette de Bouli
   * @param ballRadius rayon de Bouli (m)
   */
  constructor(scene: THREE.Scene, ballRadius: number, fov = 50) {
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 300);
    // Silhouette dessinée par-dessus tout, seulement quand une cachette masque Bouli.
    this.silhouette = new THREE.Mesh(
      new THREE.SphereGeometry(ballRadius, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xff5c8a, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false }),
    );
    this.silhouette.renderOrder = 1000;
    this.silhouette.visible = false;
    scene.add(this.silhouette);
  }

  /** Angle de la caméra autour de Y, pour rendre les déplacements relatifs à la vue. */
  get yaw(): number {
    return this.orbit.yaw;
  }

  get state(): Readonly<Orbit> {
    return this.orbit;
  }

  /** Remet la caméra derrière Bouli, sans transition (début de zone, téléportation). */
  snapTo(position: THREE.Vector3, yaw = 0): void {
    this.target.copy(position);
    this.orbit = { ...this.orbit, yaw };
    this.place(position);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Déclare un décor (mesh ou groupe) susceptible de passer devant Bouli.
   * Ses matières ne sont copiées que pendant le fondu, puis rendues : le décor continue
   * de suivre le réveil des couleurs, qui recolore les matières partagées.
   */
  addOccluder(root: THREE.Object3D, hideout = false): void {
    const o: Occluder = { root, hideout, meshes: [], outlines: [], opacity: 1 };
    root.traverse((child) => {
      // Les contours (coque inversée) ne bloquent pas la vue ; on les masque pendant le fondu.
      if (child instanceof THREE.Mesh && child.name === 'outline') o.outlines.push(child);
      if (!(child instanceof THREE.Mesh) || child.name === 'outline') return;
      const originals = Array.isArray(child.material) ? [...child.material] : [child.material];
      o.meshes.push({ mesh: child, originals, copies: null });
      this.meshOwner.set(child, o);
    });
    this.occluders.set(root, o);
  }

  /** Oublie tous les décors (changement de zone) en leur rendant leurs matières d'origine. */
  clearOccluders(): void {
    for (const o of this.occluders.values()) this.setOpacity(o, 1);
    this.occluders.clear();
    this.meshOwner.clear();
  }

  /** Regarde brièvement un point (effet d'un déclencheur), puis revient. Bouger la caméra l'interrompt. */
  panTo(point: THREE.Vector3): void {
    this.pan = { target: point.clone(), t: 0 };
  }

  get panning(): boolean {
    return this.pan !== null;
  }

  /** À appeler une fois par image, après la physique. */
  update(input: Pick<InputFrame, 'look' | 'zoom'>, ball: THREE.Vector3, dt: number): void {
    const looking = input.look.x !== 0 || input.look.y !== 0 || input.zoom !== 0;
    if (looking) this.pan = null;
    this.orbit = applyLook(this.orbit, input.look, input.zoom, this.settings);

    this.target.lerp(ball, 1 - Math.exp(-RIG.follow * dt));
    let focus = this.target;
    if (this.pan) {
      this.pan.t += dt;
      const w = panWeight(this.pan.t, RIG.panDuration);
      if (this.pan.t >= RIG.panDuration) this.pan = null;
      else focus = this.target.clone().lerp(this.pan.target, w);
    }
    this.place(focus);
    this.updateOcclusion(ball, dt);
  }

  private place(focus: THREE.Vector3): void {
    const { yaw, pitch, distance } = this.orbit;
    const horizontal = distance * Math.cos(pitch);
    this.camera.position.set(
      focus.x + horizontal * Math.sin(yaw),
      focus.y + distance * Math.sin(pitch),
      focus.z + horizontal * Math.cos(yaw),
    );
    this.camera.lookAt(focus);
    this.camera.updateMatrixWorld();
  }

  private updateOcclusion(ball: THREE.Vector3, dt: number): void {
    const blocking = this.blockingOccluders(ball);
    this.hiddenBehindHideout = false;
    const k = 1 - Math.exp(-RIG.fadeSpeed * dt);
    for (const o of this.occluders.values()) {
      const inFront = blocking.has(o);
      if (inFront && o.hideout) this.hiddenBehindHideout = true;
      const goal = inFront && !o.hideout ? RIG.fadedOpacity : 1;
      let opacity = o.opacity + (goal - o.opacity) * k;
      if (Math.abs(goal - opacity) < 0.01) opacity = goal;
      this.setOpacity(o, opacity);
    }
    this.silhouette.visible = this.hiddenBehindHideout;
    this.silhouette.position.copy(ball);
  }

  private setOpacity(o: Occluder, opacity: number): void {
    o.opacity = opacity;
    for (const line of o.outlines) line.visible = opacity > 0.9;
    for (const f of o.meshes) {
      if (opacity >= 1) {
        if (f.copies) {
          f.mesh.material = Array.isArray(f.mesh.material) ? f.originals : f.originals[0]!;
          for (const c of f.copies) c.dispose();
          f.copies = null;
        }
        continue;
      }
      if (!f.copies) {
        f.copies = f.originals.map((m) => {
          const c = m.clone();
          c.transparent = true;
          c.depthWrite = false;
          return c;
        });
        f.mesh.material = Array.isArray(f.mesh.material) ? f.copies : f.copies[0]!;
      }
      f.copies.forEach((c, i) => {
        c.opacity = opacity;
        // Le réveil peut recolorer l'original pendant le fondu.
        const src = f.originals[i] as THREE.Material & { color?: THREE.Color };
        const dst = c as THREE.Material & { color?: THREE.Color };
        if (src.color && dst.color) dst.color.copy(src.color);
      });
    }
  }

  /** Décors traversés par les rayons caméra → Bouli (centre, haut et côtés, pour ne pas rater un bord). */
  private blockingOccluders(ball: THREE.Vector3): Set<Occluder> {
    const found = new Set<Occluder>();
    if (this.occluders.size === 0) return found;
    // Un objet caché par un interrupteur (hiddenWhen / requires) ne bloque pas la vue.
    const meshes = [...this.meshOwner].filter(([, o]) => o.root.visible).map(([m]) => m);
    const from = this.camera.position;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(0.3);
    const probes = [ball, ball.clone().add(new THREE.Vector3(0, 0.3, 0)), ball.clone().add(right), ball.clone().sub(right)];
    for (const p of probes) {
      const dir = p.clone().sub(from);
      const dist = dir.length();
      this.raycaster.set(from, dir.normalize());
      this.raycaster.far = dist - 0.05;
      for (const hit of this.raycaster.intersectObjects(meshes, false)) {
        const o = this.meshOwner.get(hit.object);
        if (o) found.add(o);
      }
    }
    return found;
  }
}
