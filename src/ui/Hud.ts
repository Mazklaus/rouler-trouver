/**
 * HUD d'exploration, presque invisible : compteur « n / ? », pop de découverte, icône du carnet,
 * annonces de zone et rappel des touches (au début, puis quand on change de périphérique).
 * N'écoute que le bus d'évènements.
 */
import type { Device } from '../game/input';
import type { EventBus } from '../game/events';
import type { Progress } from '../game/progress';
import { endingTexts, secretText, zoneName } from '../text/texts';
import { button, el } from './style';

const HELP_FIRST_MS = 20000;
const HELP_AGAIN_MS = 8000;
const POP_MS = 1500;

export class Hud {
  readonly root = el('div');
  private readonly count = el('span');
  private readonly pop = el('div', 'hud-pop');
  private readonly toast = el('div', 'hud-toast');
  private readonly help = el('div', 'hud-help hide');
  private readonly fade = el('div', 'hud-flash');
  private moveKeys = 'ZQSD / WASD';
  private device: Device = 'keyboard';
  private popTimer = 0;
  private toastTimer = 0;
  private helpTimer = 0;
  private helpShownOnce = false;

  constructor(
    private readonly progress: Progress,
    bus: EventBus,
    openNotebook: () => void,
  ) {
    const counter = el('div', 'hud-counter');
    counter.append(el('span', 'hud-gem'), this.count);
    counter.setAttribute('aria-label', 'Secrets trouvés');
    const book = button('hud-book', '📖', openNotebook);
    book.classList.remove('f'); // pas dans la navigation : on l'ouvre avec Tab / Échap / Start
    book.title = 'Carnet';
    this.root.append(this.fade, counter, this.pop, book, this.toast, this.help);

    // La scène annonce le périphérique utilisé et les vraies lettres du clavier.
    bus.on('input:device', ({ device, moveKeys }) => {
      const changed = device !== this.device;
      this.device = device;
      this.moveKeys = moveKeys;
      this.renderHelp();
      if (changed) this.showHelp(HELP_AGAIN_MS);
    });

    bus.on('secret:found', ({ secret }) => this.discovered(secretText(secret.id)?.name ?? ''));
    bus.on('ball:respawn', () => this.fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out' }));
    bus.on('zone:enter', ({ zone }) => {
      this.say(zoneName(zone.id, zone.name));
      if (!this.helpShownOnce) {
        this.helpShownOnce = true;
        this.showHelp(HELP_FIRST_MS);
      }
    });
    bus.on('zone:unlocked', ({ zone }) => this.say(`${zoneName(zone.id, zone.name)} s'éveille !`));
    bus.on('portal:locked', ({ zone }) => this.say(`${zoneName(zone.id, zone.name)} dort encore…`));
    // La séquence de fin est sans texte (Narrative Designer) ; seule l'étiquette de la trappe se lit, avant.
    // Pas de rappel des touches pendant la séquence de fin (retour de la QA).
    bus.on('ending', () => {
      clearTimeout(this.helpTimer);
      this.help.classList.add('hide');
    });
    bus.on('trapdoor:near', () => this.say(`« ${endingTexts().trapdoorLabel} »`, 4000));
    this.refresh();
  }

  setVisible(v: boolean): void {
    this.root.classList.toggle('hud-hidden', !v);
  }

  private refresh(): void {
    // Le total reste caché en exploration (base UI) ; le carnet le montre par région réveillée.
    this.count.textContent = `${this.progress.totalFound} / ?`;
  }

  private discovered(name: string): void {
    this.refresh();
    this.pop.replaceChildren('+1 secret !');
    if (name) this.pop.append(el('small', '', name));
    this.pop.classList.add('show');
    clearTimeout(this.popTimer);
    this.popTimer = window.setTimeout(() => this.pop.classList.remove('show'), POP_MS);
  }

  private say(text: string, ms = 2500): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), ms);
  }

  private showHelp(ms: number): void {
    if (!this.helpShownOnce) return;
    this.renderHelp();
    this.help.classList.remove('hide');
    clearTimeout(this.helpTimer);
    this.helpTimer = window.setTimeout(() => this.help.classList.add('hide'), ms);
  }

  private renderHelp(): void {
    this.help.replaceChildren(...helpParts(this.device, this.moveKeys));
  }
}

/** Rappel des touches : la caméra en fait partie (décision 3D), et le carnet s'ouvre aussi à Échap. */
export function helpParts(device: Device, moveKeys: string): (string | HTMLElement)[] {
  const k = (t: string) => el('kbd', '', t);
  return device === 'gamepad'
    ? [k('Stick G'), ' rouler · ', k('Stick D'), ' caméra · ', k('Ⓐ'), ' sauter · ', k('Start'), ' carnet']
    : [k(moveKeys), ' rouler · ', k('Souris'), ' caméra · ', k('Espace'), ' sauter · ', k('Tab'), ' / ', k('Échap'), ' carnet'];
}
