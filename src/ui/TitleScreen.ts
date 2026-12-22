/** Écran de départ : Continuer (s'il y a une partie) ou Nouvelle partie, avec confirmation avant d'effacer. */
import { button, el } from './style';
import type { UiInput } from './UiInput';

export type TitleChoice = 'continue' | 'new';

export function showTitle(parent: HTMLElement, input: UiInput, hasSave: boolean): Promise<TitleChoice> {
  return new Promise((resolve) => {
    const root = el('div', 'title');
    const done = (c: TitleChoice): void => {
      input.remove(root);
      root.remove();
      resolve(c);
    };
    const confirmNew = (): void => {
      const box = el('div', 'confirm');
      const inner = el('div', 'box');
      const close = (): void => {
        box.remove();
        input.remove(box);
        input.focus('new');
      };
      const row = el('div', 'row');
      row.append(button('btn main', 'Non, garder', close, 'keep'), button('btn', 'Oui, recommencer', () => done('new')));
      inner.append(el('p', '', 'Recommencer efface la partie en cours. On recommence ?'), row);
      box.append(inner);
      root.append(box);
      input.push({ root: box, onBack: close, escape: true }, 'keep');
    };

    root.append(el('h1', '', 'Rouler-Trouver'), el('p', '', 'Le grenier dort. Bouli, lui, a envie de rouler.'));
    if (hasSave) root.append(button('btn main', 'Continuer', () => done('continue'), 'continue'));
    root.append(button(hasSave ? 'btn' : 'btn main', 'Nouvelle partie', () => (hasSave ? confirmNew() : done('new')), 'new'));
    const foot = el('div', 'foot');
    const renderFoot = (): void => {
      foot.textContent = input.device === 'gamepad' ? 'Ⓐ pour choisir' : 'Entrée ou clic pour choisir';
    };
    renderFoot();
    input.onDevice(renderFoot);
    root.append(foot);
    parent.append(root);
    input.push({ root }, hasSave ? 'continue' : 'new');
  });
}
