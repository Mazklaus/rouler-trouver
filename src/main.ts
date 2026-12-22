import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { EventBus } from './game/events';
import { browserStorage, Progress } from './game/progress';
import { installAudio } from './audio/install';
import { GameScene } from './scenes/GameScene';
import { Hud } from './scenes/Hud';
import { ZONES } from './zones';

/**
 * Paramètres d'URL utiles pour tester :
 *   ?reset         repart d'une partie neuve
 *   ?zone=malle    démarre dans une zone, même endormie (et ?spawn=… pour le point d'arrivée)
 */
async function start(): Promise<void> {
  await RAPIER.init();
  const params = new URLSearchParams(location.search);

  const progress = Progress.load(ZONES, browserStorage());
  if (params.has('reset')) progress.reset();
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

  // Avant la scène, pour entendre le premier « zone:enter » ; la caméra est lue à chaque image.
  installAudio(bus, () => scene.camera, progress);
  const hud = new Hud(progress, bus);
  const scene = new GameScene(renderer, progress, bus);
  hud.addNotebookSection(scene.cameraSettingsPanel.element);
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

void start();
