/** Réglages de caméra du carnet (inverser les axes, sensibilité), sans DOM. */

export interface CameraSettings {
  invertX: boolean;
  invertY: boolean;
  /** Cran de sensibilité, de 1 à SENSITIVITY_STEPS. */
  sensitivity: number;
}

export const SENSITIVITY_STEPS = 5;
export const DEFAULT_SETTINGS: CameraSettings = { invertX: false, invertY: false, sensitivity: 3 };
const STORAGE_KEY = 'rouler-trouver.camera';

/** Multiplicateur appliqué à la rotation : 0,5 à 1,8, cran 3 = 1. */
export function sensitivityFactor(step: number): number {
  const factors = [0.5, 0.75, 1, 1.35, 1.8];
  return factors[Math.min(SENSITIVITY_STEPS, Math.max(1, Math.round(step))) - 1]!;
}

export interface Orbit {
  yaw: number;
  pitch: number;
  distance: number;
}

export const ORBIT_LIMITS = { minPitch: 0.35, maxPitch: 1.25, minDistance: 9, maxDistance: 24 } as const;

/** Applique une demande de rotation et de zoom à l'orbite, réglages et limites compris. */
export function applyLook(o: Orbit, look: { x: number; y: number }, zoom: number, s: CameraSettings): Orbit {
  const k = sensitivityFactor(s.sensitivity);
  const dx = look.x * k * (s.invertX ? -1 : 1);
  const dy = look.y * k * (s.invertY ? -1 : 1);
  const L = ORBIT_LIMITS;
  return {
    yaw: o.yaw - dx,
    pitch: Math.min(L.maxPitch, Math.max(L.minPitch, o.pitch + dy)),
    distance: Math.min(L.maxDistance, Math.max(L.minDistance, o.distance + zoom)),
  };
}

/** Stockage minimal (localStorage ou faux stockage en test). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSettings(store: KeyValueStore | undefined): CameraSettings {
  try {
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<CameraSettings>;
    return {
      invertX: typeof p.invertX === 'boolean' ? p.invertX : DEFAULT_SETTINGS.invertX,
      invertY: typeof p.invertY === 'boolean' ? p.invertY : DEFAULT_SETTINGS.invertY,
      sensitivity:
        typeof p.sensitivity === 'number' && p.sensitivity >= 1 && p.sensitivity <= SENSITIVITY_STEPS
          ? Math.round(p.sensitivity)
          : DEFAULT_SETTINGS.sensitivity,
    };
  } catch {
    // Stockage bloqué (navigation privée) ou contenu illisible : on garde les valeurs par défaut.
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: KeyValueStore | undefined, s: CameraSettings): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Pas de stockage : les réglages valent pour la session seulement.
  }
}

/**
 * Poids du panoramique de caméra vers un effet hors champ (déclencheur), de 0 à 1.
 * Un tiers pour y aller, un tiers à le regarder, un tiers pour revenir, en douceur.
 */
export function panWeight(t: number, duration: number): number {
  if (t <= 0 || t >= duration) return 0;
  const third = duration / 3;
  const smooth = (x: number): number => x * x * (3 - 2 * x);
  if (t < third) return smooth(t / third);
  if (t < 2 * third) return 1;
  return smooth(1 - (t - 2 * third) / third);
}
