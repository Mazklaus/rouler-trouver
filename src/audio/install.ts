/**
 * Branche le son sur le bus d'évènements du jeu. Une seule ligne dans main.ts, avant la scène :
 *   installAudio(bus, () => scene.camera, progress);
 * Le son ne touche jamais à la scène : il écoute, et suit la caméra pour l'écoute 3D.
 */
import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { EventBus } from '../game/events';
import { stepGain } from '../game/audioSettings';
import { mecheMood } from '../game/meche';
import { furnitureId, hintTargets, lampId, sleepersFor, type ProgressView } from '../game/sound';
import type { Zone } from '../game/zone';
import { ENDING_AT } from '../zones';
import { AudioEngine } from './AudioEngine';
import { ambienceFor, THEMES, themeFor } from './themes';

export function installAudio(bus: EventBus, camera: () => Camera, progress: ProgressView, target: EventTarget = window): AudioEngine {
  const audio = new AudioEngine();
  audio.attachUnlock(target);

  let zone: Zone | null = null;
  let paused = false;
  let ended = progress.totalFound >= ENDING_AT;
  let sequencePending = false;
  const ear = { x: 0, y: 0, z: 0 };
  const forward = new Vector3();

  const refreshZone = (): void => {
    if (!zone) return;
    audio.setHints(hintTargets(zone, progress));
    audio.setSleepers(sleepersFor(zone, progress));
  };

  bus.on('zone:enter', ({ zone: z, wake }) => {
    zone = z;
    // Après la fin douce, le Plancher (où se trouve la trappe) joue la berceuse de la fin.
    const theme = ended && z.trapdoor ? THEMES.fin : themeFor(z.music);
    audio.setZone(theme, 0, z.secrets.length);
    audio.setWake(ended && z.trapdoor ? 1 : wake);
    audio.setAmbience(ambienceFor(ended && z.trapdoor ? 'fin' : z.id));
    refreshZone();
    // Fin atteinte ailleurs : la séquence se joue à l'arrivée au Plancher.
    if (sequencePending && z.trapdoor) {
      sequencePending = false;
      audio.endingSequence();
    }
  });

  bus.on('ball:roll', ({ speed, surface, position }) => {
    Object.assign(ear, position);
    audio.setRoll(speed, surface !== null, surface ?? zone?.surface ?? 'wood');
  });
  bus.on('ball:jump', () => audio.jump());
  bus.on('ball:land', ({ impact }) => audio.land(impact));
  bus.on('ball:bounce', () => audio.bounce());
  bus.on('ball:respawn', () => audio.respawn());

  bus.on('secret:found', ({ secret, wake }) => {
    audio.discover(secret.id);
    audio.setWake(wake);
    refreshZone(); // une lampe dont le recoin est complet se tait
  });
  bus.on('switch:pressed', () => {
    audio.switchPress();
    refreshZone(); // un secret « déclencheur » vient d'apparaître
  });
  bus.on('zone:unlocked', ({ zone: z }) => audio.wake(furnitureId(z.id)));
  bus.on('portal:locked', () => audio.knock());
  bus.on('trapdoor:near', () => audio.trapdoorNear());
  bus.on('ending', () => {
    ended = true;
    audio.ending();
    if (zone?.trapdoor) {
      audio.endingSequence();
      audio.setAmbience(ambienceFor('fin'));
    } else sequencePending = true;
  });
  // Volumes du carnet (crans 0 à 10).
  bus.on('settings:audio', (v) => audio.setVolumes({ master: stepGain(v.master), music: stepGain(v.music), sfx: stepGain(v.effects) }));
  bus.on('notebook:toggle', ({ open }) => {
    paused = open;
    audio.ui(open ? 'open' : 'close');
    if (open) audio.setRoll(0, false, zone?.surface ?? 'wood');
  });

  // Boucle propre au son : elle continue pendant le carnet (musique, ronflements).
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    camera().getWorldDirection(forward);
    audio.setListenerForward(ear, forward);
    if (zone && !paused) {
      for (const m of zone.meches) {
        const remaining = zone.secrets.filter((s) => s.nook === m.nook && !progress.isFound(s.id)).length;
        const d = Math.hypot(m.position.x - ear.x, m.position.y - ear.y, m.position.z - ear.z);
        audio.setLampBlink(lampId(m.nook), mecheMood(d, remaining) === 'blinking');
      }
    }
    audio.update(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return audio;
}
