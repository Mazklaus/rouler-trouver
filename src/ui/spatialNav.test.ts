import { describe, expect, it } from 'vitest';
import { pickNeighbor, type Box } from './spatialNav';

const b = (x: number, y: number): Box => ({ x, y, w: 10, h: 10 });

describe('pickNeighbor', () => {
  // Grille 3x2 : 0 1 2 / 3 4 5
  const grid = [b(0, 0), b(20, 0), b(40, 0), b(0, 20), b(20, 20), b(40, 20)];
  it('va au voisin direct dans chaque direction', () => {
    expect(pickNeighbor(grid[1]!, grid, 'right')).toBe(2);
    expect(pickNeighbor(grid[1]!, grid, 'left')).toBe(0);
    expect(pickNeighbor(grid[1]!, grid, 'down')).toBe(4);
    expect(pickNeighbor(grid[4]!, grid, 'up')).toBe(1);
  });
  it('renvoie -1 au bord', () => {
    expect(pickNeighbor(grid[0]!, grid, 'left')).toBe(-1);
    expect(pickNeighbor(grid[0]!, grid, 'up')).toBe(-1);
  });
  it('préfère l’élément aligné à un élément plus proche mais décalé', () => {
    const list = [b(0, 0), b(30, 0), b(15, 40)];
    expect(pickNeighbor(list[0]!, list, 'right')).toBe(1);
  });
});
