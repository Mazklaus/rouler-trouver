import { describe, expect, it } from 'vitest';
import { checkLevels, EXPECTED_SECRETS } from './levelCheck';
import { parseZone, type Zone } from './zone';

function zone(id: string, secrets: number, opts: { draft?: boolean; unlockAt?: number; nooks?: number } = {}): Zone {
  const nooks = opts.nooks ?? (secrets === 15 ? 3 : 0);
  return parseZone({
    format: 1,
    id,
    name: id,
    draft: opts.draft ?? false,
    unlockAt: opts.unlockAt ?? 0,
    spawns: { default: [0, 0.5, 0] },
    blocks: [],
    secrets: Array.from({ length: secrets }, (_, i) => ({
      id: `${id}-${String(i + 1).padStart(2, '0')}`,
      type: 'hidden',
      position: [i, 0.6, 0],
      ...(nooks > 0 && { nook: (i % nooks) + 1 }),
    })),
    decors: [],
    props: [],
    portals: [],
    switches: [],
    nooks: Array.from({ length: nooks }, (_, i) => ({ id: i + 1, center: [0, 0, 0], radius: 10 })),
  });
}

const UNLOCK: Record<string, number> = { plancher: 0, malle: 3, jouets: 12, bureau: 22, etabli: 32, trappe: 45 };
const complete = (): Zone[] => Object.entries(EXPECTED_SECRETS).map(([id, n]) => zone(id, n, { unlockAt: UNLOCK[id] }));

describe('checkLevels', () => {
  it('le jeu complet conforme à la structure ne donne rien', () => {
    expect(checkLevels(complete(), 45)).toEqual([]);
  });

  it('un compte faux est une erreur sur une zone finale, un avertissement sur une zone provisoire', () => {
    const zones = complete();
    zones[1] = zone('malle', 14, { unlockAt: 3 });
    expect(checkLevels(zones, 45).find((i) => i.message.includes('14 secrets'))?.severity).toBe('error');
    zones[1] = zone('malle', 14, { unlockAt: 3, draft: true });
    expect(checkLevels(zones, 45).find((i) => i.message.includes('14 secrets'))?.severity).toBe('warning');
  });

  it('vérifie 3 recoins de 5 secrets par région', () => {
    const zones = complete();
    zones[2] = zone('jouets', 15, { unlockAt: 12, nooks: 2 });
    const msgs = checkLevels(zones, 45).map((i) => i.message);
    expect(msgs).toContain('2 recoins déclarés au lieu de 3');
    expect(msgs.some((m) => m.startsWith('recoin 1 :'))).toBe(true);
  });

  it('signale une zone manquante ou hors structure', () => {
    const zones = complete().filter((z) => z.id !== 'trappe');
    zones.push(zone('grenier', 0, { unlockAt: 50 }));
    const msgs = checkLevels(zones, 45).map((i) => `${i.zone}: ${i.message}`);
    expect(msgs.some((m) => m.startsWith('trappe:'))).toBe(true);
    expect(msgs.some((m) => m.startsWith('grenier:'))).toBe(true);
  });

  it('signale un seuil d’ouverture impossible à atteindre', () => {
    const zones = complete();
    zones[1] = zone('malle', 15, { unlockAt: 7 });
    expect(checkLevels(zones, 45).map((i) => i.message)).toContain("s'ouvre à 7 secrets mais les zones ouvertes avant n'en contiennent que 6");
  });
});
