/**
 * Entrées des menus (écran titre, carnet, confirmations) : clavier, souris et manette.
 * Flèches / ZQSD-WASD / stick / croix pour se déplacer, Entrée / Espace / Ⓐ pour choisir, Ⓑ / Retour arrière pour revenir.
 * Ouvrir et fermer le carnet (Tab, Échap, Start, Select, Ⓑ) reste lu par la scène (src/input/Controls.ts).
 */
import { Edges, padButtonsDown, padIsActive, type Device, type PadButton } from '../game/input';
import { pickNeighbor, type Dir } from './spatialNav';

export interface Layer {
  root: HTMLElement;
  /** Ⓑ ou Retour arrière (et Échap si `escape`). */
  onBack?: () => void;
  /** Échap revient en arrière dans ce calque (écran titre, confirmations hors carnet). */
  escape?: boolean;
  /** Ⓑ / Start / Select reviennent en arrière. Faux pour le carnet : la scène lit déjà ces boutons. */
  padBack?: boolean;
}

const DIRS: Record<string, Dir> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

export class UiInput {
  device: Device = 'keyboard';
  private readonly deviceListeners = new Set<(d: Device) => void>();
  private readonly layers: Layer[] = [];
  private readonly edges = new Edges<PadButton>();

  constructor() {
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', () => this.setDevice('keyboard'));
    const loop = (): void => {
      this.pollPad();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  onDevice(fn: (d: Device) => void): void {
    this.deviceListeners.add(fn);
  }

  get active(): Layer | undefined {
    return this.layers[this.layers.length - 1];
  }

  push(layer: Layer, focusKey?: string): void {
    this.layers.push(layer);
    this.focus(focusKey);
  }

  remove(root: HTMLElement): void {
    const i = this.layers.findIndex((l) => l.root === root);
    if (i >= 0) this.layers.splice(i, 1);
    if (this.active) this.focus();
  }

  /** Met le focus sur l'élément `data-key`, sinon garde le focus actuel s'il est dans le calque, sinon le premier. */
  focus(key?: string): void {
    const root = this.active?.root;
    if (!root) return;
    const items = this.items(root);
    const byKey = key ? items.find((e) => e.dataset.key === key) : undefined;
    const current = items.find((e) => e === document.activeElement);
    (byKey ?? current ?? root.querySelector<HTMLElement>('[data-autofocus]') ?? items[0])?.focus({ preventScroll: false });
  }

  private items(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('.f')].filter((e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
  }

  private move(dir: Dir): void {
    const root = this.active?.root;
    if (!root) return;
    const items = this.items(root);
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !items.includes(cur)) return void items[0]?.focus();
    // Un réglage à crans se règle avec gauche/droite au lieu de quitter la ligne.
    if ((dir === 'left' || dir === 'right') && cur.dataset.stepper !== undefined) {
      cur.dispatchEvent(new CustomEvent('ui-step', { detail: dir === 'left' ? -1 : 1 }));
      return;
    }
    const rect = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const others = items.filter((e) => e !== cur);
    const i = pickNeighbor(rect(cur), others.map(rect), dir);
    if (i >= 0) others[i]!.focus();
  }

  private confirm(): void {
    const cur = document.activeElement as HTMLElement | null;
    if (cur && this.active?.root.contains(cur)) cur.click();
    else this.focus();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    this.setDevice('keyboard');
    const layer = this.active;
    if (!layer) return;
    const dir = DIRS[e.code];
    if (dir) {
      e.preventDefault();
      this.move(dir);
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
      // On clique nous-mêmes : sans preventDefault, le bouton serait activé deux fois.
      e.preventDefault();
      if (!e.repeat) this.confirm();
    } else if (e.code === 'Backspace' || (e.code === 'Escape' && layer.escape)) {
      e.preventDefault();
      layer.onBack?.();
    }
  };

  private pollPad(): void {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected && p.mapping === 'standard');
    if (!pad) return void this.edges.reset();
    const state = { axes: pad.axes, buttons: pad.buttons.map((b) => b.pressed) };
    if (padIsActive(state)) this.setDevice('gamepad');
    const pressed = this.edges.update(padButtonsDown(state));
    if (pressed.size === 0) return;
    const layer = this.active;
    if (!layer) return;
    if (pressed.has('up') || pressed.has('stickUp')) this.move('up');
    if (pressed.has('down') || pressed.has('stickDown')) this.move('down');
    if (pressed.has('left') || pressed.has('stickLeft')) this.move('left');
    if (pressed.has('right') || pressed.has('stickRight')) this.move('right');
    if (pressed.has('a')) this.confirm();
    if (layer.padBack !== false && (pressed.has('b') || pressed.has('start') || pressed.has('select'))) layer.onBack?.();
  }

  private setDevice(d: Device): void {
    if (this.device === d) return;
    this.device = d;
    for (const fn of this.deviceListeners) fn(d);
  }
}
