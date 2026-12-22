import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { EventBus } from './game/events';
import { browserStorage, Progress } from './game/progress';
import { installAudio } from './audio/install';
import { GameScene } from './scenes/GameScene';
import { HintBook } from './ui/hintBook';
import { Hud } from './ui/Hud';
import { Notebook } from './ui/Notebook';
import { installChrono } from './game/chrono';
import { CSS } from './ui/style';
import { showTitle } from './ui/TitleScreen';
import { UiInput } from './ui/UiInput';
import { ZONES } from './zones';

/**
 * Paramètres d'URL utiles pour tester :
 *   ?reset         repart d'une partie neuve
 *   ?zone=malle    démarre dans une zone, même endormie (et ?spawn=… pour le point d'arrivée), sans écran titre
 */
async function start(): Promise<void> {
  await RAPIER.init();
  const params = new URLSearchParams(location.search);

  const storage = browserStorage();
  const progress = Progress.load(ZONES, storage);
  const hints = new HintBook(safeLocalStorage());
  if (params.has('reset')) {
    progress.reset();
    hints.reset();
  }

  // Interface : une couche HTML au-dessus du canvas (src/ui/).
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const ui = document.createElement('div');
  ui.className = 'ui';
  document.body.append(ui);
  const input = new UiInput();
  input.onDevice((d) => ui.classList.toggle('pad', d === 'gamepad'));

  // Écran de départ (sauté avec ?zone=… pour tester une zone directement).
  if (!params.has('zone')) {
    const choice = await showTitle(ui, input, progress.restored);
    if (choice === 'new') {
      progress.reset();
      hints.reset();
    }
  }

  const forced = params.get('zone');
  if (forced && progress.zoneById(forced)) {
    progress.zone = forced;
    progress.spawn = params.get('spawn') ?? 'default';
  }

  // Bus d'évènements : brancher ici le son et toute autre écoute (voir src/game/events.ts).
  const bus = new EventBus();

  const container = document.getElementById('game')!;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

  // L'UI écoute le bus avant que la scène n'émette sa première entrée de zone.
  let scene: GameScene | null = null;
  // Différé d'un tour : Espace qui valide « Reprendre » ne doit pas aussi faire sauter Bouli.
  const setPaused = (p: boolean): void => void setTimeout(() => scene?.setPaused(p), 0);
  const hud = new Hud(progress, bus, () => setPaused(true));
  const notebook = new Notebook(progress, bus, input, hints, () => setPaused(false));
  ui.append(hud.root, notebook.root);
  // Avant la scène, pour entendre le premier « zone:enter » ; la caméra est lue à chaque image.
  // ?chrono : temps de chaque secret et de chaque zone dans la console (mesure de la durée, invisible pour le joueur).
  if (params.has('chrono')) installChrono(bus);
  installAudio(bus, () => scene!.camera, progress);
  scene = new GameScene(renderer, progress, bus);
  notebook.publishSettings();
  // ?fin : rejoue la séquence de fin (test), sans toucher à la sauvegarde.
  if (params.has('fin')) setTimeout(() => scene?.playEnding(), 1500);
  const resize = (): void => {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    scene.resize(w, h);
  };
  window.addEventListener('resize', resize);
  resize();

  const clock = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    clock.update(time);
    scene.update(clock.getDelta());
  });
}

function safeLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

void start();
