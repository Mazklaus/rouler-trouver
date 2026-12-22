/** Banc sonore (son.html) : écouter et régler chaque son hors du jeu. */
import type { SurfaceMaterial } from '../game/sound';
import { AudioEngine, type UiSound } from './AudioEngine';
import { PLANCHER_THEME } from './MusicPlayer';

const audio = new AudioEngine();
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const num = (id: string): number => Number($<HTMLInputElement>(id).value);

let secretAlive = true;

$('start').addEventListener('click', () => {
  audio.unlock();
  audio.setZone(PLANCHER_THEME, num('found'), 6);
  $('start').textContent = 'Son actif';
});

function placeSecret(): void {
  const d = num('dist');
  const a = (num('angle') * Math.PI) / 180;
  // Bouli à l'origine, caméra regardant vers -Z ; l'angle tourne autour de lui.
  if (secretAlive) audio.setHints([{ id: 'demo', position: { x: Math.sin(a) * d, y: 0, z: -Math.cos(a) * d } }]);
  $('distVal').textContent = `${d.toFixed(1)} m`;
  $('angleVal').textContent = `${num('angle')}°`;
}

$('found').addEventListener('input', () => {
  audio.setProgress(num('found'), 6);
  $('foundVal').textContent = `${num('found')} / 6`;
});
$('speed').addEventListener('input', () => ($('speedVal').textContent = `${num('speed').toFixed(1)} m/s`));
$('dist').addEventListener('input', placeSecret);
$('angle').addEventListener('input', placeSecret);

document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) =>
  b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'jump') audio.jump();
    else if (act === 'land') audio.land(6);
    else if (act === 'bounce') audio.bounce();
    else if (act === 'respawn') audio.respawn();
    else if (act === 'wake') {
      audio.wake('malle');
      setTimeout(placeSleepers, 8000); // elle se rendort, pour la démo
    }
    else if (act === 'discover' || act === 'discoverRare') {
      audio.discover('demo', act === 'discoverRare' ? 1 : 0);
      secretAlive = false;
      const f = Math.min(num('found') + 1, 6);
      $<HTMLInputElement>('found').value = String(f);
      $('foundVal').textContent = `${f} / 6`;
      audio.setProgress(f, 6);
      // Un nouveau secret réapparaît quelques secondes plus tard, pour réécouter l'indice.
      setTimeout(() => ((secretAlive = true), placeSecret()), 4000);
    }
  }),
);
document.querySelectorAll<HTMLButtonElement>('[data-lamp]').forEach((b) =>
  b.addEventListener('click', () => {
    audio.setLampBlink('meche', b.dataset.lamp === 'blink');
    document.querySelectorAll('[data-lamp]').forEach((x) => x.classList.toggle('on', x === b));
  }),
);
document.querySelectorAll<HTMLButtonElement>('[data-ui]').forEach((b) => b.addEventListener('click', () => audio.ui(b.dataset.ui as UiSound)));
document.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((r) =>
  r.addEventListener('input', () => audio.setVolumes({ [r.dataset.vol!]: Number(r.value) })),
);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  audio.setListener({ x: 0, y: 0, z: 0 }, 0);
  audio.setRoll(num('speed'), $<HTMLInputElement>('grounded').checked, $<HTMLSelectElement>('mat').value as SurfaceMaterial);
  audio.update(dt);
  requestAnimationFrame(frame);
}
function placeSleepers(): void {
  audio.setSleepers([
    { id: 'meche', kind: 'lamp', position: { x: 0, y: 0.3, z: -3 } },
    { id: 'malle', kind: 'furniture', position: { x: -7, y: 0.5, z: 0 } },
  ]);
}
placeSecret();
placeSleepers();
requestAnimationFrame(frame);
