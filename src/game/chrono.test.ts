import { describe, expect, it } from 'vitest';
import { formatDuration, installChrono } from './chrono';
import { EventBus } from './events';
import type { SecretDef, Zone } from './zone';

const zone = (id: string) => ({ id }) as Zone;
const secret = (id: string) => ({ id }) as SecretDef;

describe('chrono de développement', () => {
  it('formate les durées', () => {
    expect(formatDuration(42)).toBe('42 s');
    expect(formatDuration(102)).toBe('1 min 42 s');
    expect(formatDuration(6300)).toBe('1 h 45 min');
  });

  it('compte le temps de jeu par secret et par zone, carnet exclu', () => {
    let t = 0;
    const lines: string[] = [];
    const bus = new EventBus();
    installChrono(bus, () => t, (l) => lines.push(l));
    bus.emit('zone:enter', { zone: zone('plancher'), spawn: 'default', wake: 0 });
    t = 60;
    bus.emit('notebook:toggle', { open: true });
    t = 600; // 9 min de carnet : ne comptent pas
    bus.emit('notebook:toggle', { open: false });
    t = 660;
    bus.emit('secret:found', { secret: secret('plancher-01'), zone: zone('plancher'), totalFound: 1, foundInZone: 1, wake: 0.2 });
    t = 720;
    bus.emit('zone:enter', { zone: zone('malle'), spawn: 'default', wake: 0 });
    bus.emit('ending', { totalFound: 45 });
    expect(lines).toContain('[chrono] secret plancher-01 : 2 min 00 s (partie 2 min 00 s, 1 trouvés)');
    expect(lines).toContain('[chrono] zone plancher : 3 min 00 s (1 secret(s))');
    expect(lines).toContain('[chrono] fin douce (45e secret) : 3 min 00 s');
  });
});
