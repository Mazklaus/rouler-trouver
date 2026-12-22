/**
 * Réunit clavier, souris et manette (Gamepad API) derrière une seule interface.
 * À appeler une fois par image : `poll(dt)` renvoie une InputFrame (voir src/game/input.ts).
 */
import {
  CAPTURED_KEYS,
  Edges,
  keyboardFrame,
  mergeFrames,
  padButtonsDown,
  padFrame,
  padIsActive,
  type Device,
  type InputFrame,
  type PadButton,
  type PadState,
} from '../game/input';

/** Radians de caméra par pixel de souris, avant sensibilité. */
const MOUSE_LOOK = 0.005;
/** Mètres de zoom par cran de molette. */
const WHEEL_ZOOM = 0.012;

export class Controls {
  /** Dernier périphérique utilisé, pour adapter le rappel des touches. */
  device: Device = 'keyboard';
  /** Prévenu quand le joueur change de périphérique. */
  onDeviceChange?: (device: Device) => void;

  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly padEdges = new Edges<PadButton>();
  private mouse = { x: 0, y: 0 };
  private wheel = 0;
  private dragging = false;

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    // Le pavé tactile ou l'écran tactile peut perdre la capture sans pointerup : on lâche la caméra.
    canvas.addEventListener('lostpointercapture', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  /** Lit toutes les sources et vide les accumulateurs (souris, molette, fronts clavier). */
  poll(dt: number): InputFrame {
    const frames: InputFrame[] = [];

    const kb = keyboardFrame(this.held, this.pressed);
    kb.look = { x: this.mouse.x * MOUSE_LOOK, y: this.mouse.y * MOUSE_LOOK };
    kb.zoom = this.wheel * WHEEL_ZOOM;
    frames.push(kb);
    this.pressed.clear();
    this.mouse = { x: 0, y: 0 };
    this.wheel = 0;

    const pad = this.readPad();
    if (pad) {
      const pressed = this.padEdges.update(padButtonsDown(pad));
      frames.push(padFrame(pad, pressed, dt));
      if (padIsActive(pad)) this.setDevice('gamepad');
    } else {
      this.padEdges.reset();
    }
    return mergeFrames(frames);
  }

  /** Oublie les touches tenues (ouverture du carnet, perte du focus). */
  clear(): void {
    this.held.clear();
    this.pressed.clear();
  }

  private readPad(): PadState | null {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    for (const p of pads) {
      // La disposition « standard » garantit l'ordre des boutons et des axes.
      if (p && p.connected && p.mapping === 'standard') {
        return { axes: p.axes, buttons: p.buttons.map((b) => b.pressed) };
      }
    }
    return null;
  }

  private setDevice(d: Device): void {
    if (this.device === d) return;
    this.device = d;
    this.onDeviceChange?.(d);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (CAPTURED_KEYS.has(e.code)) e.preventDefault();
    this.setDevice('keyboard');
    if (!e.repeat) this.pressed.add(e.code);
    this.held.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private readonly onBlur = (): void => this.clear();

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.dragging = true;
    this.canvas.setPointerCapture(e.pointerId);
    this.setDevice('keyboard');
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.mouse.x += e.movementX;
    this.mouse.y += e.movementY;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.wheel += e.deltaY;
  };
}

/**
 * Lettres réellement imprimées sur le clavier pour les touches de déplacement,
 * par exemple « ZQSD » en AZERTY. Repli : « ZQSD / WASD » si le navigateur ne sait pas.
 */
export async function movementKeysLabel(): Promise<string> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  try {
    const map = await kb?.getLayoutMap?.();
    if (map) {
      const letters = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((c) => map.get(c) ?? '').join('').toUpperCase();
      if (letters.length === 4) return letters;
    }
  } catch {
    // API absente ou refusée (iframe, Firefox, Safari).
  }
  return 'ZQSD / WASD';
}
