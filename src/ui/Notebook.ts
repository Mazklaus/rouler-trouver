/**
 * Le carnet de la Bricoleuse : seul menu du jeu, il met le jeu en pause.
 * Une page par région (total visible une fois réveillée, jamais l'emplacement), une case par secret :
 * trouvé = nom + étiquette ; « ? » = indices progressifs sur demande (règles du Game Designer).
 * Dernière page : réglages du son et de la caméra.
 */
import { AUDIO_STEPS, loadAudioSettings, saveAudioSettings, type AudioSettings } from '../game/audioSettings';
import { loadSettings, saveSettings, SENSITIVITY_STEPS, type CameraSettings } from '../game/cameraSettings';
import type { EventBus } from '../game/events';
import type { Progress } from '../game/progress';
import type { Zone } from '../game/zone';
import { ENDING_AT } from '../zones';
import { nextWake } from './nextWake';
import { endingTexts, secretText, wakeLine, zoneName, zoneTheme } from '../text/texts';
import type { HintBook } from './hintBook';
import { button, el } from './style';
import type { UiInput } from './UiInput';

const SETTINGS = '__reglages';
/** Page ajoutée par la fin douce (sans ouvrir le carnet). */
const ENDING_PAGE = '__fin';

export class Notebook {
  readonly root = el('div', 'nb');
  private readonly tabs = el('div', 'nb-tabs');
  private readonly page = el('div', 'nb-page');
  private readonly foot = el('div', 'nb-foot');
  private open = false;
  private tab: string;
  private selected: string | null = null;
  private camera: CameraSettings;
  private audio: AudioSettings;

  constructor(
    private readonly progress: Progress,
    private readonly bus: EventBus,
    private readonly input: UiInput,
    private readonly hints: HintBook,
    /** Ferme le carnet en reprenant le jeu (GameScene.setPaused(false)). */
    private readonly close: () => void,
  ) {
    const store = safeLocalStorage();
    this.camera = loadSettings(store);
    this.audio = loadAudioSettings(store);
    this.tab = progress.zone;

    const book = el('div', 'nb-book');
    const head = el('div', 'nb-head');
    head.append(el('h2', '', 'Carnet de la Bricoleuse'), button('btn', 'Reprendre', () => this.close(), 'resume'));
    book.append(head, this.tabs, this.page, this.foot);
    this.root.append(book);
    this.root.addEventListener('pointerdown', (e) => e.target === this.root && this.close());

    bus.on('notebook:toggle', ({ open }) => this.toggle(open));
    input.onDevice(() => this.renderFoot());
  }

  /** À appeler une fois le jeu prêt, pour que la scène et le son prennent les réglages sauvegardés. */
  publishSettings(): void {
    this.bus.emit('settings:camera', { ...this.camera });
    this.bus.emit('settings:audio', { ...this.audio });
  }

  private toggle(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.root.classList.toggle('show', open);
    if (open) {
      // On ouvre sur la région où se trouve Bouli.
      this.tab = this.progress.zone;
      if (!this.regions().some((z) => z.id === this.tab)) this.tab = this.regions()[0]?.id ?? SETTINGS;
      this.selected = null;
      this.render();
      this.input.push({ root: this.root, onBack: () => this.close(), padBack: false }, `tab:${this.tab}`);
    } else {
      this.input.remove(this.root);
      (document.activeElement as HTMLElement | null)?.blur();
    }
  }

  private regions(): Zone[] {
    return this.progress.zones.filter((z) => z.secrets.length > 0);
  }

  private render(focusKey?: string): void {
    const focused = focusKey ?? (document.activeElement as HTMLElement | null)?.dataset.key;
    this.renderTabs();
    if (this.tab === SETTINGS) this.renderSettings();
    else if (this.tab === ENDING_PAGE) this.renderEnding();
    else this.renderRegion(this.progress.zoneById(this.tab)!);
    this.renderFoot();
    if (this.open) this.input.focus(focused);
  }

  private renderTabs(): void {
    this.tabs.replaceChildren();
    for (const z of this.regions()) {
      const awake = this.progress.isUnlocked(z.id);
      const t = button(`tab${z.id === this.tab ? ' on' : ''}${awake ? '' : ' asleep'}`, '', () => this.select(z.id), `tab:${z.id}`);
      const n = el('span', 'n');
      if (awake) n.append(el('span', 'dot'), `${this.progress.foundIn(z.id)} / ${z.secrets.length}`);
      else n.append('endormie');
      t.append(el('span', '', zoneName(z.id, z.name)), n);
      this.tabs.append(t);
    }
    // La trappe a un onglet dès qu'elle est le prochain réveil (endormie), puis après la fin douce.
    const open = this.progress.totalFound >= ENDING_AT;
    if (open || nextWake(this.progress.zones, this.progress, ENDING_AT)?.zoneId === 'trappe') {
      const t = button(`tab${this.tab === ENDING_PAGE ? ' on' : ''}${open ? '' : ' asleep'}`, '', () => this.select(ENDING_PAGE), `tab:${ENDING_PAGE}`);
      t.append(el('span', '', 'La trappe'));
      if (!open) t.append(el('span', 'n', 'endormie'));
      this.tabs.append(t);
    }
    this.tabs.append(button(`tab${this.tab === SETTINGS ? ' on' : ''}`, '⚙ Réglages', () => this.select(SETTINGS), `tab:${SETTINGS}`));
  }

  private select(tab: string): void {
    this.tab = tab;
    this.selected = null;
    this.render(`tab:${tab}`);
  }

  private renderRegion(z: Zone): void {
    const p = this.page;
    p.replaceChildren(el('h3', '', zoneName(z.id, z.name)));
    if (!this.progress.isUnlocked(z.id)) {
      p.append(el('p', 'theme', 'Cette région dort encore. Chaque secret trouvé réveille un peu plus le grenier…'));
      this.appendWakeLine(z.id);
      return;
    }
    const theme = zoneTheme(z.id);
    if (theme) p.append(el('p', 'theme', theme));

    // Une rangée par recoin, pour garder des sessions courtes (structure : 3 recoins de 5 secrets).
    const nooks = new Map<number, typeof z.secrets>();
    for (const s of z.secrets) {
      const k = s.nook ?? 0;
      nooks.set(k, [...(nooks.get(k) ?? []), s]);
    }
    for (const [nook, secrets] of [...nooks].sort((a, b) => a[0] - b[0])) {
      if (nooks.size > 1 && nook > 0) p.append(el('div', 'nook', `Recoin ${nook}`));
      const row = el('div', 'cases');
      for (const s of secrets) {
        const found = this.progress.isFound(s.id);
        const sel = this.selected === s.id ? ' sel' : '';
        const c = button(`case${found ? '' : ' q'}${sel}`, '', () => this.pick(s.id), `case:${s.id}`);
        if (found) c.append(el('span', 'dot'), secretText(s.id)?.name || 'Souvenir');
        else c.append('?');
        c.setAttribute('aria-label', found ? `Secret trouvé : ${secretText(s.id)?.name ?? ''}` : 'Secret à trouver');
        row.append(c);
      }
      p.append(row);
    }
    if (this.selected) p.append(this.detail(this.selected));
  }

  /** Sur la prochaine région endormie seulement : les secrets qui manquent avant son réveil (jamais le total). */
  private appendWakeLine(zoneId: string): void {
    const next = nextWake(this.progress.zones, this.progress, ENDING_AT);
    if (next?.zoneId !== zoneId) return;
    const line = wakeLine(zoneId, next.missing);
    if (line) this.page.append(el('p', 'label', line));
  }

  /** Page de la fin douce : le mot de la Bricoleuse, puis ce qui reste à trouver (ou que tout est retrouvé). */
  private renderEnding(): void {
    const t = endingTexts();
    const all = this.regions().reduce((n, z) => n + z.secrets.length, 0);
    const p = this.page;
    if (this.progress.totalFound < ENDING_AT) {
      p.replaceChildren(el('h3', '', 'La trappe'), el('p', 'theme', 'Cette région dort encore. Chaque secret trouvé réveille un peu plus le grenier…'));
      this.appendWakeLine('trappe');
      return;
    }
    p.replaceChildren(el('h3', '', 'La trappe'), el('p', 'label', t.page));
    p.append(el('p', 'theme', this.progress.totalFound >= all ? t.complete : t.after));
  }

  private pick(id: string): void {
    this.selected = this.selected === id ? null : id;
    this.render(`case:${id}`);
  }

  private detail(id: string): HTMLElement {
    const d = el('div', 'detail');
    const text = secretText(id);
    if (this.progress.isFound(id)) {
      const h = el('h4');
      h.append(el('span', 'dot'), text?.name || 'Souvenir');
      d.append(h);
      if (text?.label) d.append(el('p', 'label', `« ${text.label} »`));
      return d;
    }
    d.append(el('h4', '', 'Un secret à trouver'));
    const all = text?.hints ?? [];
    const shown = this.hints.visible(id, all);
    shown.forEach((h, i) => {
      const line = el('div', 'hint');
      line.append(el('b', '', `${i + 1}.`), el('span', '', h));
      d.append(line);
    });
    if (all.length === 0) d.append(el('p', 'muted', 'La Bricoleuse n’a encore rien noté ici.'));
    else if (this.hints.canReveal(id, all)) {
      d.append(
        button('btn', shown.length === 0 ? 'Un indice ?' : 'Plus précis ?', () => {
          this.hints.reveal(id, all);
          // Plus d'indice à montrer : le bouton disparaît, le focus revient sur la case.
          this.render(this.hints.canReveal(id, all) ? `hint:${id}` : `case:${id}`);
        }, `hint:${id}`),
      );
    } else d.append(el('p', 'muted', 'C’est tout ce que dit le carnet. À toi de jouer !'));
    return d;
  }

  private renderSettings(): void {
    const p = this.page;
    p.replaceChildren(el('h3', '', 'Réglages'));
    const grid = el('div', 'set');
    const a = this.audio;
    const c = this.camera;
    const setAudio = (patch: Partial<AudioSettings>) => {
      this.audio = { ...this.audio, ...patch };
      saveAudioSettings(safeLocalStorage(), this.audio);
      this.bus.emit('settings:audio', { ...this.audio });
    };
    const setCamera = (patch: Partial<CameraSettings>, key: string) => {
      this.camera = { ...this.camera, ...patch };
      saveSettings(safeLocalStorage(), this.camera);
      this.bus.emit('settings:camera', { ...this.camera });
      this.render(key);
    };
    grid.append(el('h4', '', 'Son'));
    grid.append(el('span', '', 'Volume général'), this.stepper('master', a.master, 0, AUDIO_STEPS, (v) => setAudio({ master: v })));
    grid.append(el('span', '', 'Musique'), this.stepper('music', a.music, 0, AUDIO_STEPS, (v) => setAudio({ music: v })));
    grid.append(el('span', '', 'Bruitages'), this.stepper('effects', a.effects, 0, AUDIO_STEPS, (v) => setAudio({ effects: v })));
    grid.append(el('h4', '', 'Caméra'));
    grid.append(el('span', '', 'Inverser gauche / droite'), this.toggleBtn('invertX', c.invertX, () => setCamera({ invertX: !c.invertX }, 'invertX')));
    grid.append(el('span', '', 'Inverser haut / bas'), this.toggleBtn('invertY', c.invertY, () => setCamera({ invertY: !c.invertY }, 'invertY')));
    grid.append(el('span', '', 'Sensibilité'), this.stepper('sensitivity', c.sensitivity, 1, SENSITIVITY_STEPS, (v) => setCamera({ sensitivity: v }, 'sensitivity')));
    p.append(grid);
  }

  private toggleBtn(key: string, on: boolean, flip: () => void): HTMLButtonElement {
    const b = button(`toggle${on ? ' on' : ''}`, on ? 'Oui' : 'Non', flip, key);
    b.setAttribute('aria-pressed', String(on));
    return b;
  }

  /** Réglage à crans : gauche/droite (clavier, croix, stick) ou boutons − / + à la souris. */
  private stepper(key: string, value: number, min: number, max: number, set: (v: number) => void): HTMLElement {
    const box = el('div', 'stepper f');
    box.tabIndex = 0;
    box.dataset.key = key;
    box.dataset.stepper = '';
    box.setAttribute('role', 'slider');
    box.setAttribute('aria-valuemin', String(min));
    box.setAttribute('aria-valuemax', String(max));
    const pips = el('div', 'pips');
    let v = value;
    const draw = (): void => {
      // Une barre par cran (0 = aucune barre allumée = muet).
      pips.replaceChildren(...Array.from({ length: max }, (_, i) => el('span', `pip${i < v ? ' on' : ''}`)));
      box.setAttribute('aria-valuenow', String(v));
    };
    const change = (d: number): void => {
      const nv = Math.min(max, Math.max(min, v + d));
      if (nv === v) return;
      v = nv;
      draw();
      set(v);
    };
    const minus = el('button', '', '−');
    const plus = el('button', '', '+');
    minus.type = plus.type = 'button';
    minus.tabIndex = plus.tabIndex = -1;
    minus.addEventListener('click', () => change(-1));
    plus.addEventListener('click', () => change(1));
    box.addEventListener('ui-step', (e) => change((e as CustomEvent<number>).detail));
    box.append(minus, pips, plus);
    draw();
    return box;
  }

  private renderFoot(): void {
    this.foot.textContent =
      this.input.device === 'gamepad'
        ? 'Croix ou stick : choisir · Ⓐ : valider · Ⓑ ou Start : reprendre'
        : 'Flèches : choisir · Entrée : valider · Tab ou Échap : reprendre';
  }
}

function safeLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
