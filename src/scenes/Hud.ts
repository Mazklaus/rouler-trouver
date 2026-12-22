/**
 * HUD provisoire en HTML par-dessus le canvas : compteur, pop de découverte, rappel des touches,
 * carnet, annonces de zone. Il n'écoute que le bus d'évènements : l'UI/UX peut le remplacer entièrement.
 */
import type { EventBus } from '../game/events';
import type { Progress } from '../game/progress';
import { secretText, zoneName } from '../text/texts';

const STYLE = `
.hud{position:fixed;inset:0;pointer-events:none;font:bold 28px system-ui,sans-serif;color:#3B2A24}
.hud-counter{position:absolute;top:20px;left:24px;font-size:34px;color:#36E0C8;-webkit-text-stroke:1.5px #3B2A24}
.hud-pop{position:absolute;top:24px;left:160px;color:#36E0C8;-webkit-text-stroke:1px #3B2A24;opacity:0;transition:opacity .3s}
.hud-pop.show{opacity:1}
.hud-toast{position:absolute;top:18%;left:50%;transform:translateX(-50%);font-size:26px;background:rgba(255,244,226,.9);padding:10px 22px;border-radius:14px;opacity:0;transition:opacity .4s}
.hud-toast.show{opacity:1}
.hud-help{position:absolute;bottom:20px;left:24px;font-size:18px;font-weight:600;transition:opacity .8s}
.hud-notebook{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(59,42,36,.92);color:#FFF4E2;padding:24px 40px;border-radius:18px;min-width:360px;max-height:80vh;overflow:auto;display:none;font-size:20px}
.hud-notebook.show{display:block}
.hud-notebook h2{margin:0 0 12px;font-size:28px}
.hud-notebook .zone{margin:10px 0}
.hud-notebook .found{font-weight:400;font-size:16px;margin-left:12px;opacity:.85}
.hud-flash{position:absolute;inset:0;background:#FFF4E2;opacity:0}
`;

export class Hud {
  private readonly counter: HTMLElement;
  private readonly pop: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly notebook: HTMLElement;
  private readonly fade: HTMLElement;
  private readonly help: HTMLElement;
  /** Sections ajoutées en bas du carnet (réglages de caméra…). */
  private readonly sections: HTMLElement[] = [];
  private popTimer = 0;
  private toastTimer = 0;

  constructor(
    private readonly progress: Progress,
    bus: EventBus,
  ) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.append(style);

    const root = el('div', 'hud');
    this.fade = el('div', 'hud-flash');
    this.counter = el('div', 'hud-counter');
    this.pop = el('div', 'hud-pop', '+1 secret !');
    this.toast = el('div', 'hud-toast');
    const help = (this.help = el('div', 'hud-help', helpText('keyboard', 'ZQSD / WASD')));
    this.notebook = el('div', 'hud-notebook');
    root.append(this.fade, this.counter, this.pop, this.toast, help, this.notebook);
    document.body.append(root);
    setTimeout(() => (help.style.opacity = '0'), 15000);

    bus.on('secret:found', () => this.discovered());
    bus.on('ball:respawn', () => this.flash());
    bus.on('notebook:toggle', ({ open }) => this.showNotebook(open));
    bus.on('input:device', ({ device, moveKeys }) => (this.help.textContent = helpText(device, moveKeys)));
    bus.on('zone:enter', ({ zone }) => this.say(zoneName(zone.id, zone.name)));
    bus.on('zone:unlocked', ({ zone }) => this.say(`${zoneName(zone.id, zone.name)} s'éveille !`));
    bus.on('portal:locked', ({ zone }) => this.say(`${zoneName(zone.id, zone.name)} dort encore…`));
    this.refresh();
  }

  private discovered(): void {
    this.refresh();
    this.pop.classList.add('show');
    clearTimeout(this.popTimer);
    this.popTimer = window.setTimeout(() => this.pop.classList.remove('show'), 1500);
  }

  private say(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 2500);
  }

  private showNotebook(open: boolean): void {
    this.notebook.replaceChildren(el('h2', '', '📖 Carnet'));
    for (const z of this.progress.zones) {
      if (z.secrets.length === 0) continue;
      const name = zoneName(z.id, z.name);
      // Le total d'une région n'est visible qu'une fois réveillée (principes UI).
      const line = this.progress.isUnlocked(z.id) ? `${name}   ${this.progress.foundIn(z.id)} / ${z.secrets.length}` : `${name}   (endormie)`;
      const block = el('div', 'zone', line);
      for (const s of z.secrets) {
        if (!this.progress.isFound(s.id)) continue;
        block.append(el('div', 'found', `✦ ${secretText(s.id)?.name || s.id}`));
      }
      this.notebook.append(block);
    }
    this.notebook.append(...this.sections);
    this.notebook.append(el('div', 'zone', 'Tab ou Échap pour reprendre'));
    this.notebook.classList.toggle('show', open);
  }

  /** Ajoute une section en bas du carnet (ex. réglages de caméra). */
  addNotebookSection(section: HTMLElement): void {
    this.sections.push(section);
  }

  private flash(): void {
    this.fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out' });
  }

  private refresh(): void {
    // Le compteur permanent ne révèle pas le total (maquette UI) ; le carnet, si.
    this.counter.textContent = `● ${this.progress.totalFound} / ?`;
  }
}

/** Rappel des touches, adapté au périphérique et aux lettres du clavier. */
function helpText(device: 'keyboard' | 'gamepad', moveKeys: string): string {
  return device === 'gamepad'
    ? 'Stick gauche rouler · A sauter · Stick droit caméra · LB/RB zoom · Menu carnet'
    : `⬅⬆⬇➡ / ${moveKeys} rouler · Espace sauter · Souris (glisser) caméra · Molette zoom · Tab ou Échap carnet`;
}

function el(tag: string, className: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.textContent = text;
  return e;
}
