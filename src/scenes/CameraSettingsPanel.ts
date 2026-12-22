/**
 * Réglages de caméra du carnet : inverser l'horizontale, inverser la verticale, sensibilité.
 * Élément DOM autonome que le carnet insère ; se navigue au clavier ou à la manette
 * (haut/bas pour choisir, gauche/droite ou validation pour changer).
 */
import { saveSettings, SENSITIVITY_STEPS, type CameraSettings, type KeyValueStore } from '../game/cameraSettings';
import type { InputFrame } from '../game/input';

const STYLE = `
.cam-settings{margin-top:16px;border-top:1px solid rgba(255,244,226,.3);padding-top:12px}
.cam-settings h3{margin:0 0 8px;font-size:24px}
.cam-row{display:flex;justify-content:space-between;gap:24px;padding:6px 10px;border-radius:10px;font-size:24px;pointer-events:auto;cursor:pointer}
.cam-row.sel{background:rgba(255,244,226,.18);outline:2px solid #F6C177}
`;

type Row = 'invertX' | 'invertY' | 'sensitivity';
const ROWS: { key: Row; label: string }[] = [
  { key: 'invertX', label: 'Inverser gauche / droite' },
  { key: 'invertY', label: 'Inverser haut / bas' },
  { key: 'sensitivity', label: 'Sensibilité' },
];

export class CameraSettingsPanel {
  readonly element: HTMLElement;
  private selected = 0;
  private readonly rows: HTMLElement[] = [];

  constructor(
    private settings: CameraSettings,
    private readonly store: KeyValueStore | undefined,
    private readonly onChange: (s: CameraSettings) => void,
  ) {
    if (!document.getElementById('cam-settings-style')) {
      const style = document.createElement('style');
      style.id = 'cam-settings-style';
      style.textContent = STYLE;
      document.head.append(style);
    }
    this.element = document.createElement('div');
    this.element.className = 'cam-settings';
    const title = document.createElement('h3');
    title.textContent = '🎥 Caméra';
    this.element.append(title);
    ROWS.forEach((_row, i) => {
      const row = document.createElement('div');
      row.className = 'cam-row';
      row.addEventListener('click', () => {
        this.selected = i;
        this.change(1);
      });
      this.rows.push(row);
      this.element.append(row);
    });
    this.render();
  }

  /** Navigation au clavier ou à la manette pendant que le carnet est ouvert. */
  handle(input: InputFrame): void {
    if (input.menuUp) this.selected = (this.selected + ROWS.length - 1) % ROWS.length;
    if (input.menuDown) this.selected = (this.selected + 1) % ROWS.length;
    if (input.menuLeft) this.change(-1);
    if (input.menuRight || input.menuConfirm) this.change(1);
    this.render();
  }

  private change(dir: number): void {
    const key = ROWS[this.selected]!.key;
    const s = { ...this.settings };
    if (key === 'sensitivity') s.sensitivity = Math.min(SENSITIVITY_STEPS, Math.max(1, s.sensitivity + dir));
    else s[key] = !s[key];
    this.settings = s;
    saveSettings(this.store, s);
    this.onChange(s);
    this.render();
  }

  private render(): void {
    ROWS.forEach((r, i) => {
      const row = this.rows[i]!;
      const value =
        r.key === 'sensitivity'
          ? '●'.repeat(this.settings.sensitivity) + '○'.repeat(SENSITIVITY_STEPS - this.settings.sensitivity)
          : this.settings[r.key]
            ? 'Oui'
            : 'Non';
      row.replaceChildren(text(r.label), text(value));
      row.classList.toggle('sel', i === this.selected);
    });
  }
}

function text(t: string): HTMLElement {
  const s = document.createElement('span');
  s.textContent = t;
  return s;
}
