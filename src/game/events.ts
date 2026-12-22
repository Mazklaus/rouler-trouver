/**
 * Bus d'évènements du jeu : le point d'accroche pour le son, l'UI et l'art.
 * Le jeu émet, les autres modules écoutent (`bus.on('secret:found', …)`) sans toucher à la scène.
 */
import type { AudioSettings } from './audioSettings';
import type { CameraSettings } from './cameraSettings';
import type { SecretDef, Surface, Vec3, Zone } from './zone';

export interface GameEvents {
  /** Arrivée dans une zone (début de partie compris). `wake` = réveil de 0 à 1. */
  'zone:enter': { zone: Zone; spawn: string; wake: number };
  /** Une zone vient d'atteindre son seuil de secrets. */
  'zone:unlocked': { zone: Zone };
  /** Portail touché alors que sa zone dort encore. */
  'portal:locked': { zone: Zone; missing: number };
  'secret:found': { secret: SecretDef; zone: Zone; totalFound: number; foundInZone: number; wake: number };
  /** Secret non trouvé le plus proche, à chaque image (pour le scintillement et Monsieur Mèche). */
  'secret:nearest': { secret: SecretDef | null; distance: number };
  'switch:pressed': { id: string; zone: Zone };
  'ball:jump': { position: Vec3 };
  'ball:bounce': { position: Vec3 };
  'ball:land': { position: Vec3; impact: number };
  'ball:respawn': { position: Vec3 };
  /** À chaque image : vitesse (m/s) et matière sous la boule (null en l'air). */
  'ball:roll': { speed: number; surface: Surface | null; position: Vec3 };
  'notebook:toggle': { open: boolean };
  /** Déclic de Monsieur Mèche (après ses deux clignements turquoise, toutes les 8 s). */
  'meche:click': { position: Vec3 };
  /** Le joueur change de périphérique ; `moveKeys` = lettres de déplacement du clavier (« ZQSD », « WASD »…). */
  'input:device': { device: 'keyboard' | 'gamepad'; moveKeys: string };
  /** Seuil de la fin douce atteint (la trappe s'entrouvre). */
  ending: { totalFound: number };
  /** Bouli arrive sur la trappe encore fermée (avant la fin) : le HUD montre son étiquette. */
  'trapdoor:near': Record<string, never>;
  /** Réglages changés dans le carnet (et une fois au démarrage). Déjà sauvegardés. */
  'settings:camera': CameraSettings;
  'settings:audio': AudioSettings;
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object = GameEvents> {
  private readonly handlers = new Map<keyof E, Set<Handler<never>>>();

  /** Abonne un écouteur ; renvoie la fonction de désabonnement. */
  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const h of [...set]) {
      try {
        (h as Handler<E[K]>)(payload);
      } catch (err) {
        // Un écouteur fautif (son, UI) ne doit jamais casser la boucle de jeu.
        console.error(`[events] ${String(type)}`, err);
      }
    }
  }
}
