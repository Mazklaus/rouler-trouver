/** Contrôle des données de jeu : toutes les zones se lisent, se tiennent entre elles et collent aux textes. */
import { describe, expect, it } from 'vitest';
import { checkWorld } from '../game/zone';
import { secretText } from '../text/texts';
import { ZONES } from '.';

describe('zones du jeu', () => {
  it('se chargent sans erreur et sont cohérentes entre elles', () => {
    expect(ZONES.length).toBeGreaterThan(0);
    expect(checkWorld(ZONES)).toEqual([]);
  });

  it('commencent par une zone ouverte dès le départ', () => {
    expect(ZONES[0]!.unlockAt).toBe(0);
  });

  it('chaque secret a ses textes (nom et étiquette) chez le Narrative Designer', () => {
    const missing = ZONES.flatMap((z) => z.secrets).filter((s) => !secretText(s.id)?.name);
    expect(missing.map((s) => s.id)).toEqual([]);
  });

  it('chaque zone est atteignable par un portail depuis une zone ouverte plus tôt', () => {
    for (const z of ZONES.slice(1)) {
      const from = ZONES.filter((o) => o.unlockAt <= z.unlockAt && o.portals.some((p) => p.to === z.id));
      expect(from.map((o) => o.id), z.id).not.toEqual([]);
    }
  });
});
