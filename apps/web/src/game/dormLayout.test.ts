import { describe, expect, it } from 'vitest';
import { dormCorridorForFloor } from './dormLayout';
import { loadMap } from './maps';
import { createCollisionGrid, findPath, isPositionOpen } from './movement';

function corridor(floor: 1 | 2 | 3 | 4) {
  const map = dormCorridorForFloor(loadMap('room-dorm-corridor'), floor);
  const objects = (name: string) => map.layers.find(layer => layer.name === name)?.objects ?? [];
  const grid = createCollisionGrid({ x: 0, y: 0, width: map.width * 32, height: map.height * 32 }, objects('Collision'));
  function spawn(name: string) {
    const point = objects('Spawns').find(item => item.name === name);
    if (!point) throw new Error(`Missing spawn ${name}`);
    return point;
  }
  return { grid, spawn, objects };
}

describe('KTX floor geometry', () => {
  it('connects both wings through the bridge and C3–C4 across the courtyard on floor 2', () => {
    const { grid, spawn, objects } = corridor(2);
    const c2 = spawn('bldg-c2');
    const c3 = spawn('bldg-c3');
    const c4 = spawn('bldg-c4');
    expect(findPath(c2, c3, grid).at(-1)).toMatchObject({ x: c3.x, y: c3.y });
    expect(findPath(c3, c4, grid).at(-1)).toMatchObject({ x: c4.x, y: c4.y });
    expect(findPath(spawn('from-dining'), c4, grid)).not.toHaveLength(0);
    expect(objects('Portals').map(portal => portal.name)).toContain('dorm-to-dining');
  });

  it.each([3, 4] as const)('blocks all crossings between wings and between C3 and C4 on floor %i', floor => {
    const { grid, spawn, objects } = corridor(floor);
    const c2 = spawn('bldg-c2');
    const c3 = spawn('bldg-c3');
    const c4 = spawn('bldg-c4');
    // The pathfinder may stop at the closest reachable tile when a destination is blocked.
    expect(findPath(c2, c3, grid).every(point => point.x < 18 * 32)).toBe(true);
    expect(findPath(c3, c4, grid).every(point => point.x < 41 * 32)).toBe(true);
    expect(findPath(c4, c3, grid).every(point => point.x >= 49 * 32)).toBe(true);
    expect(findPath(spawn('bldg-c3'), spawn('from-stairs-c3'), grid)).not.toHaveLength(0);
    expect(findPath(spawn('bldg-c4'), spawn('from-stairs-c4'), grid)).not.toHaveLength(0);
    expect(objects('Portals').map(portal => portal.name)).not.toContain('dorm-to-dining');
    for (const point of objects('Spawns').filter(item => item.name.startsWith('return-door-'))) {
      expect(isPositionOpen(point, grid), point.name).toBe(true);
    }
  });

  it('keeps the female corridor open on floor 1 and removes the male rooms, stairs and bridge', () => {
    const { grid, spawn, objects } = corridor(1);
    expect(findPath(spawn('bldg-c1'), spawn('bldg-c2'), grid)).not.toHaveLength(0);
    expect(isPositionOpen({ x: 26 * 32, y: 5.5 * 32 }, grid)).toBe(false);
    expect(objects('Spawns').map(point => point.name)).not.toContain('bldg-c3');
    expect(objects('Portals').map(portal => portal.name)).not.toContain('dorm-stairs-c4');
    expect(objects('Portals').map(portal => portal.name)).not.toContain('door-c3-r1');
  });
});
