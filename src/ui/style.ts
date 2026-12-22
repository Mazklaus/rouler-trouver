/**
 * Feuille de style de l'interface, d'après la base UI/UX et la palette de la DA.
 * Turquoise = secrets uniquement (toujours doublé d'une forme) ; jamais de rose dans l'UI.
 */
export const UI = {
  creme: '#FFF4E2',
  cacao: '#3B2A24',
  miel: '#F6C177',
  terre: '#E9875B',
  indice: '#36E0C8',
} as const;

const HAND = `'Segoe Print','Bradley Hand','Comic Sans MS','Chalkboard SE',cursive`;

export const CSS = `
.ui{position:fixed;inset:0;pointer-events:none;color:${UI.cacao};font:600 24px/1.3 system-ui,sans-serif;user-select:none}
.ui button{font:inherit;color:inherit;cursor:pointer}
.ui .f:focus{outline:5px solid ${UI.miel};outline-offset:3px}
.ui .f:focus:not(:focus-visible){outline-color:transparent}
.ui.pad .f:focus{outline-color:${UI.miel}}

/* HUD */
.hud-counter{position:absolute;top:20px;left:24px;display:flex;align-items:center;gap:10px;background:${UI.creme}E6;border:3px solid ${UI.cacao};border-radius:999px;padding:6px 18px 6px 10px;font-size:28px;font-weight:800}
.hud-gem{width:26px;height:26px;border-radius:50%;background:${UI.indice};border:3px solid ${UI.cacao};box-sizing:border-box}
.hud-pop{position:absolute;top:84px;left:24px;background:${UI.indice};border:3px solid ${UI.cacao};border-radius:999px;padding:6px 20px;font-size:24px;font-weight:800;opacity:0;transform:scale(.6);transition:opacity .25s,transform .35s cubic-bezier(.3,1.6,.5,1)}
.hud-pop small{display:block;font:500 18px ${HAND}}
.hud-pop.show{opacity:1;transform:scale(1)}
.hud-book{position:absolute;top:20px;right:24px;pointer-events:auto;width:64px;height:52px;border-radius:16px;border:3px solid ${UI.cacao};background:${UI.miel};font-size:28px;opacity:.75}
.hud-book:hover{opacity:1}
.hud-toast{position:absolute;top:16%;left:50%;transform:translateX(-50%);font:700 28px ${HAND};background:${UI.creme}EE;border:3px solid ${UI.cacao};padding:10px 26px;border-radius:20px;opacity:0;transition:opacity .4s;white-space:nowrap}
.hud-toast.show{opacity:1}
.hud-help{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);background:${UI.creme}E6;border:3px solid ${UI.cacao};border-radius:999px;padding:8px 24px;font-size:20px;white-space:nowrap;transition:opacity .8s}
.hud-help.hide{opacity:0}
.hud-help kbd{font:800 18px system-ui;border:2px solid ${UI.cacao};border-radius:8px;padding:0 6px;margin:0 2px;background:#fff}
.hud-flash{position:absolute;inset:0;background:${UI.creme};opacity:0}
.hud-hidden{display:none}

/* Écran titre */
.title{position:absolute;inset:0;pointer-events:auto;background:radial-gradient(circle at 50% 40%,${UI.creme},#E8D6B8);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}
.title h1{font:800 84px/1 ${HAND};margin:0 0 6px;text-shadow:4px 4px 0 ${UI.miel}}
.title p{margin:0 0 18px;font:500 24px ${HAND};opacity:.8}
.title > .btn{min-width:340px}
.title .foot{position:absolute;bottom:22px;font-size:18px;opacity:.7}
.btn{background:${UI.creme};border:3px solid ${UI.cacao};border-radius:999px;padding:12px 30px;font-weight:800;font-size:26px}
.btn.main{background:${UI.miel}}
.btn:hover{background:${UI.miel}}

/* Carnet */
.nb{position:absolute;inset:0;pointer-events:auto;background:${UI.cacao}66;display:none;align-items:center;justify-content:center}
.nb.show{display:flex}
.nb-book{width:min(1100px,94vw);height:min(680px,90vh);background:${UI.creme};border:4px solid ${UI.cacao};border-radius:28px;display:grid;grid-template-columns:300px 1fr;grid-template-rows:auto 1fr auto;overflow:hidden;
  background-image:repeating-linear-gradient(transparent 0 38px,#3B2A2414 38px 40px)}
.nb-head{grid-column:1/3;display:flex;justify-content:space-between;align-items:center;padding:14px 24px;border-bottom:3px dashed ${UI.cacao}55}
.nb-head h2{margin:0;font:800 32px ${HAND}}
.nb-tabs{display:flex;flex-direction:column;gap:10px;padding:18px;border-right:3px dashed ${UI.cacao}55;overflow:auto}
.tab{display:flex;justify-content:space-between;align-items:center;text-align:left;background:transparent;border:3px solid ${UI.cacao};border-radius:999px;padding:8px 16px;font-size:22px}
.tab.on{background:${UI.miel}}
.tab.asleep{border-style:dashed;opacity:.65}
.tab .n{display:flex;align-items:center;gap:6px;font-size:20px}
.dot{display:inline-block;width:16px;height:16px;border-radius:50%;background:${UI.indice};border:2px solid ${UI.cacao}}
.nb-page{padding:18px 28px;overflow:auto}
.nb-page h3{margin:0;font:800 30px ${HAND}}
.nb-page .theme{margin:0 0 14px;font:500 20px ${HAND};opacity:.75}
.nook{margin:8px 0 6px;font-size:18px;opacity:.7}
.cases{display:flex;flex-wrap:wrap;gap:10px}
.case{width:150px;min-height:58px;border:3px solid ${UI.cacao};border-radius:16px;background:#fff;font-size:18px;padding:6px 8px;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center}
.case.q{font-size:30px;border-style:dashed;background:transparent}
.case.sel{background:${UI.miel}}
.detail{margin-top:16px;border:3px solid ${UI.cacao};border-radius:18px;padding:14px 18px;background:#fff8}
.detail h4{margin:0 0 6px;font-size:22px;display:flex;align-items:center;gap:8px}
.label{font:500 22px ${HAND};margin:4px 0}
.hint{display:flex;gap:10px;font:500 21px ${HAND};margin:6px 0}
.hint b{font:800 18px system-ui;opacity:.6;min-width:22px}
.detail .btn{font-size:20px;padding:8px 22px;margin-top:8px}
.muted{opacity:.7;font-weight:500}
.nb-foot{grid-column:1/3;padding:8px 24px;font-size:17px;opacity:.7;border-top:3px dashed ${UI.cacao}55}
.set{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px 24px;max-width:620px}
.set h4{grid-column:1/3;margin:6px 0 0;font:800 24px ${HAND}}
.stepper{display:flex;align-items:center;gap:8px;border:3px solid ${UI.cacao};border-radius:999px;padding:4px 8px;background:#fff}
.stepper button{width:38px;height:38px;border-radius:50%;border:2px solid ${UI.cacao};background:${UI.creme};font-weight:800}
.pips{display:flex;gap:4px}
.pip{width:14px;height:22px;border-radius:6px;border:2px solid ${UI.cacao}}
.pip.on{background:${UI.cacao}}
.toggle{min-width:120px;border:3px solid ${UI.cacao};border-radius:999px;padding:6px 18px;background:#fff}
.toggle.on{background:${UI.miel}}
.confirm{position:absolute;inset:0;background:${UI.cacao}88;display:flex;align-items:center;justify-content:center;pointer-events:auto}
.confirm .box{background:${UI.creme};border:4px solid ${UI.cacao};border-radius:24px;padding:26px 34px;text-align:center;max-width:520px}
.confirm .row{display:flex;gap:16px;justify-content:center;margin-top:18px}
`;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

/** Bouton qui se navigue au clavier et à la manette (classe `f`). */
export function button(className: string, text: string, onClick: () => void, key?: string): HTMLButtonElement {
  const b = el('button', `f ${className}`, text);
  b.type = 'button';
  if (key) b.dataset.key = key;
  b.addEventListener('click', onClick);
  return b;
}
