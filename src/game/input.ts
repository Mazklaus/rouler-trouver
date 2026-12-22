/**
 * Entrées du joueur, indépendantes du périphérique (sans DOM, testables).
 * Le clavier, la souris et la manette produisent chacun une `InputFrame` ; on les fusionne.
 */

export interface Axis2 {
  x: number;
  y: number;
}

/** Ce que le jeu lit à chaque image. */
export interface InputFrame {
  /** Déplacement relatif à la caméra : x droite, y avant. Norme ≤ 1. */
  move: Axis2;
  /** Rotation de caméra demandée, en radians, déjà multipliée par le temps ou la souris. x = lacet, y = tangage. */
  look: Axis2;
  /** Zoom demandé (négatif = rapprocher), en mètres. */
  zoom: number;
  /** Vrai sur l'image où la touche est enfoncée (front montant). */
  jump: boolean;
  notebook: boolean;
  /** Navigation dans le carnet (fronts montants). */
  menuUp: boolean;
  menuDown: boolean;
  menuLeft: boolean;
  menuRight: boolean;
  menuConfirm: boolean;
}

export type Device = 'keyboard' | 'gamepad';

export function emptyFrame(): InputFrame {
  return {
    move: { x: 0, y: 0 },
    look: { x: 0, y: 0 },
    zoom: 0,
    jump: false,
    notebook: false,
    menuUp: false,
    menuDown: false,
    menuLeft: false,
    menuRight: false,
    menuConfirm: false,
  };
}

/** Zone morte radiale, puis remise à l'échelle pour garder une réponse progressive dès la sortie de la zone. */
export function deadzone(a: Axis2, dz: number): Axis2 {
  const len = Math.hypot(a.x, a.y);
  if (len <= dz) return { x: 0, y: 0 };
  const scaled = Math.min(1, (len - dz) / (1 - dz));
  return { x: (a.x / len) * scaled, y: (a.y / len) * scaled };
}

/** Limite un vecteur à une norme de 1 (diagonales clavier). */
export function clampUnit(a: Axis2): Axis2 {
  const len = Math.hypot(a.x, a.y);
  return len > 1 ? { x: a.x / len, y: a.y / len } : a;
}

/** Fusionne plusieurs sources : les axes s'additionnent (puis sont bornés), les boutons se combinent. */
export function mergeFrames(frames: InputFrame[]): InputFrame {
  const out = emptyFrame();
  for (const f of frames) {
    out.move.x += f.move.x;
    out.move.y += f.move.y;
    out.look.x += f.look.x;
    out.look.y += f.look.y;
    out.zoom += f.zoom;
    out.jump ||= f.jump;
    out.notebook ||= f.notebook;
    out.menuUp ||= f.menuUp;
    out.menuDown ||= f.menuDown;
    out.menuLeft ||= f.menuLeft;
    out.menuRight ||= f.menuRight;
    out.menuConfirm ||= f.menuConfirm;
  }
  out.move = clampUnit(out.move);
  return out;
}

/** Détecte les fronts montants d'un ensemble de boutons nommés. */
export class Edges<K extends string> {
  private prev = new Set<K>();

  /** Renvoie les boutons qui viennent d'être enfoncés. */
  update(down: Iterable<K>): Set<K> {
    const now = new Set(down);
    const pressed = new Set<K>();
    for (const k of now) if (!this.prev.has(k)) pressed.add(k);
    this.prev = now;
    return pressed;
  }

  reset(): void {
    this.prev.clear();
  }
}

// --- Clavier (codes physiques : ZQSD en AZERTY = WASD en QWERTY) ---

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  forward: ['ArrowUp', 'KeyW'],
  back: ['ArrowDown', 'KeyS'],
  jump: ['Space'],
  notebook: ['Tab', 'Escape'],
  confirm: ['Enter', 'Space'],
} as const;

/** Codes dont le navigateur ne doit pas faire l'action par défaut (défilement, perte du focus). */
export const CAPTURED_KEYS = new Set<string>(['Tab', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

const any = (held: ReadonlySet<string>, codes: readonly string[]): boolean => codes.some((c) => held.has(c));

export function keyboardFrame(held: ReadonlySet<string>, pressed: ReadonlySet<string>): InputFrame {
  const f = emptyFrame();
  f.move = clampUnit({
    x: (any(held, KEYS.right) ? 1 : 0) - (any(held, KEYS.left) ? 1 : 0),
    y: (any(held, KEYS.forward) ? 1 : 0) - (any(held, KEYS.back) ? 1 : 0),
  });
  f.jump = any(pressed, KEYS.jump);
  f.notebook = any(pressed, KEYS.notebook);
  f.menuUp = any(pressed, KEYS.forward);
  f.menuDown = any(pressed, KEYS.back);
  f.menuLeft = any(pressed, KEYS.left);
  f.menuRight = any(pressed, KEYS.right);
  f.menuConfirm = any(pressed, KEYS.confirm);
  return f;
}

// --- Manette (disposition « standard » de la Gamepad API) ---

export const PAD = {
  a: 0,
  b: 1,
  lb: 4,
  rb: 5,
  select: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

export const PAD_TUNING = {
  stickDeadzone: 0.18,
  /** Vitesse de rotation de la caméra au stick droit à fond (rad/s), avant sensibilité. */
  lookSpeed: 2.6,
  /** Vitesse de zoom aux gâchettes hautes (m/s). */
  zoomSpeed: 8,
  /** Seuil au-delà duquel un stick compte comme une direction dans le carnet. */
  menuThreshold: 0.6,
} as const;

/** État brut d'une manette, découplé de l'objet `Gamepad` du navigateur. */
export interface PadState {
  axes: readonly number[];
  /** Boutons enfoncés (indices de la disposition standard). */
  buttons: readonly boolean[];
}

export type PadButton = 'a' | 'b' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right' | 'stickUp' | 'stickDown' | 'stickLeft' | 'stickRight';

/** Boutons « logiques » enfoncés, pour la détection de fronts (le stick gauche compte pour le carnet). */
export function padButtonsDown(pad: PadState): PadButton[] {
  const b = (i: number): boolean => pad.buttons[i] ?? false;
  const down: PadButton[] = [];
  if (b(PAD.a)) down.push('a');
  if (b(PAD.b)) down.push('b');
  if (b(PAD.start)) down.push('start');
  if (b(PAD.select)) down.push('select');
  if (b(PAD.up)) down.push('up');
  if (b(PAD.down)) down.push('down');
  if (b(PAD.left)) down.push('left');
  if (b(PAD.right)) down.push('right');
  const t = PAD_TUNING.menuThreshold;
  const lx = pad.axes[0] ?? 0;
  const ly = pad.axes[1] ?? 0;
  if (ly < -t) down.push('stickUp');
  if (ly > t) down.push('stickDown');
  if (lx < -t) down.push('stickLeft');
  if (lx > t) down.push('stickRight');
  return down;
}

/**
 * Image d'entrée produite par une manette.
 * `dt` sert à convertir le stick droit et les gâchettes (des vitesses) en déplacements.
 */
export function padFrame(pad: PadState, pressed: ReadonlySet<PadButton>, dt: number): InputFrame {
  const f = emptyFrame();
  const b = (i: number): boolean => pad.buttons[i] ?? false;
  const dz = PAD_TUNING.stickDeadzone;
  // Les axes Y des sticks valent -1 en haut : on inverse pour que « avant » soit positif.
  const stick = deadzone({ x: pad.axes[0] ?? 0, y: -(pad.axes[1] ?? 0) }, dz);
  const dpad = { x: (b(PAD.right) ? 1 : 0) - (b(PAD.left) ? 1 : 0), y: (b(PAD.up) ? 1 : 0) - (b(PAD.down) ? 1 : 0) };
  f.move = clampUnit({ x: stick.x + dpad.x, y: stick.y + dpad.y });
  const look = deadzone({ x: pad.axes[2] ?? 0, y: pad.axes[3] ?? 0 }, dz);
  f.look = { x: look.x * PAD_TUNING.lookSpeed * dt, y: look.y * PAD_TUNING.lookSpeed * dt };
  f.zoom = ((b(PAD.lb) ? 1 : 0) - (b(PAD.rb) ? 1 : 0)) * PAD_TUNING.zoomSpeed * dt;
  f.jump = pressed.has('a');
  f.notebook = pressed.has('start') || pressed.has('select');
  f.menuUp = pressed.has('up') || pressed.has('stickUp');
  f.menuDown = pressed.has('down') || pressed.has('stickDown');
  f.menuLeft = pressed.has('left') || pressed.has('stickLeft');
  f.menuRight = pressed.has('right') || pressed.has('stickRight');
  f.menuConfirm = pressed.has('a');
  // B ferme le carnet comme Échap.
  if (pressed.has('b')) f.notebook = true;
  return f;
}

/** Vrai si la manette a été touchée de façon significative (pour savoir quel périphérique afficher). */
export function padIsActive(pad: PadState): boolean {
  return pad.buttons.some(Boolean) || pad.axes.some((a) => Math.abs(a) > 0.4);
}
