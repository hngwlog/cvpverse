import { describe, expect, it } from 'vitest';
import {
  createCollisionGrid,
  findNearestOpenPosition,
  findPath,
  isBodyOpen,
  isLineWalkable,
  moveOnBridgeDeck,
  moveWithCollision,
  normalize,
  resolveBridgeElevation,
  stepTowardTarget,
} from './movement';

const bounds = { x: 0, y: 0, width: 200, height: 200 };
describe('local movement', () => {
  it('normalizes diagonals and preserves analog input', () => {
    const diagonal = normalize({ x: 1, y: 1 });
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(normalize({ x: 0.3, y: 0.4 })).toEqual({ x: 0.3, y: 0.4 });
  });
  it('blocks long movements and allows sliding along grid obstacles', () => {
    const grid = createCollisionGrid(bounds, [{ x: 48, y: 0, width: 8, height: 100 }]);
    const result = moveWithCollision({ x: 20, y: 30 }, { x: 100, y: 30 }, 1, grid);
    expect(result.x).toBeLessThanOrEqual(40);
    expect(result.y).toBeCloseTo(60);
  });
  it('marks building, tree and bench obstacles solid and keeps world bounds', () => {
    const grid = createCollisionGrid(bounds, [{ x: 40, y: 40, width: 50, height: 30 }, { x: 120, y: 40, width: 16, height: 16 }, { x: 40, y: 120, width: 32, height: 8 }]);
    for (const body of [{ x: 48, y: 48, width: 8, height: 8 }, { x: 120, y: 40, width: 8, height: 8 }, { x: 48, y: 120, width: 8, height: 8 }]) expect(isBodyOpen(body, grid)).toBe(false);
    expect(isBodyOpen({ x: 0, y: 0, width: 8, height: 8 }, grid)).toBe(true);
    const result = moveWithCollision({ x: 12, y: 20 }, { x: -100, y: -100 }, 1, grid);
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(10);
  });
});

describe('demonstration world obstacles', () => {
  it('blocks the actual building, tree and bench cells', async () => {
    const { BUILDINGS, TREES, BENCHES, GRID } = await import('./world');
    const building = BUILDINGS[0];
    const tree = TREES[0];
    const bench = BENCHES[0];
    if (!building || !tree || !bench) throw new Error("Demonstration obstacles missing");
    for (const body of [
      { x: building.x + 16, y: building.y + 48, width: 8, height: 8 },
      { x: tree.x - 4, y: tree.y - 4, width: 8, height: 8 },
      { x: bench.x - 4, y: bench.y - 4, width: 8, height: 8 },
    ]) expect(isBodyOpen(body, GRID)).toBe(false);
  });
  it('blocks approach from all four sides even with a large frame', async () => {
    const { GRID } = await import('./world');
    const cases = [
      { start: { x: 130, y: 220 }, velocity: { x: 125, y: 0 } },
      { start: { x: 510, y: 220 }, velocity: { x: -125, y: 0 } },
      { start: { x: 300, y: 115 }, velocity: { x: 0, y: 125 } },
      { start: { x: 300, y: 340 }, velocity: { x: 0, y: -125 } },
    ];
    for (const { start, velocity } of cases) {
      const result = moveWithCollision(start, velocity, 1, GRID);
      expect(Math.hypot(result.x - start.x, result.y - start.y)).toBeGreaterThan(0);
      expect(Math.hypot(result.x - start.x, result.y - start.y)).toBeLessThan(125);
      expect(isBodyOpen({ x: result.x - 8, y: result.y - 10, width: 16, height: 10 }, GRID)).toBe(true);
    }
  });
});

describe('real scenery approach and frame rate', () => {
  it('travels 125 world units horizontally, vertically and diagonally in one second', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 1000, height: 1000 }, []);
    for (const direction of [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]) {
      const unit = normalize(direction);
      let position = { x: 300, y: 300 };
      for (let frame = 0; frame < 60; frame += 1) {
        position = moveWithCollision(position, { x: unit.x * 125, y: unit.y * 125 }, 1 / 60, grid);
      }
      expect(Math.hypot(position.x - 300, position.y - 300)).toBeCloseTo(125, 6);
    }
  });
  it('blocks every actual obstacle from each side', async () => {
    const { GRID, OBSTACLES } = await import('./world');
    for (const [index, obstacle] of OBSTACLES.entries()) {
      // Start immediately outside the expanded grid cells, leaving room for the foot body.
      const left = Math.floor(obstacle.x / 8) * 8;
      const right = Math.ceil((obstacle.x + obstacle.width) / 8) * 8;
      const top = Math.floor(obstacle.y / 8) * 8;
      const bottom = Math.ceil((obstacle.y + obstacle.height) / 8) * 8;
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      const cases = [
        { start: { x: left - 24, y: cy + 5 }, velocity: { x: 125, y: 0 } },
        { start: { x: right + 24, y: cy + 5 }, velocity: { x: -125, y: 0 } },
        { start: { x: cx, y: top - 16 }, velocity: { x: 0, y: 125 } },
        { start: { x: cx, y: bottom + 26 }, velocity: { x: 0, y: -125 } },
      ];
      for (const { start, velocity } of cases) {
        const body = (p: { x: number; y: number }) => ({ x: p.x - 8, y: p.y - 10, width: 16, height: 10 });
        expect(isBodyOpen(body(start), GRID), `obstacle ${index} start`).toBe(true);
        const end = moveWithCollision(start, velocity, 1, GRID);
        const distance = Math.hypot(end.x - start.x, end.y - start.y);
        expect(distance, `obstacle ${index} progress`).toBeGreaterThan(0);
        expect(distance, `obstacle ${index} blocked`).toBeLessThan(125);
        expect(isBodyOpen(body(end), GRID), `obstacle ${index} end`).toBe(true);
        expect(isBodyOpen(body({ x: end.x + Math.sign(velocity.x) * 4, y: end.y + Math.sign(velocity.y) * 4 }), GRID), `obstacle ${index} barrier`).toBe(false);
      }
    }
  });
  it('keeps the complete foot body within every world edge', async () => {
    const { GRID, WORLD } = await import('./world');
    const cases = [
      { start: { x: 20, y: 600 }, velocity: { x: -125, y: 0 }, axis: 'x' as const, limit: 8 },
      { start: { x: 1260, y: 600 }, velocity: { x: 125, y: 0 }, axis: 'x' as const, limit: WORLD.width - 8 },
      { start: { x: 620, y: 20 }, velocity: { x: 0, y: -125 }, axis: 'y' as const, limit: 10 },
      { start: { x: 620, y: 940 }, velocity: { x: 0, y: 125 }, axis: 'y' as const, limit: WORLD.height },
    ];
    for (const { start, velocity, axis, limit } of cases) {
      const end = moveWithCollision(start, velocity, 1, GRID);
      expect(Math.abs(end[axis] - limit)).toBeLessThanOrEqual(4);
      expect(isBodyOpen({ x: end.x - 8, y: end.y - 10, width: 16, height: 10 }, GRID)).toBe(true);
    }
  });
  it('moves toward and stops at each type of obstacle', async () => {
    const { GRID } = await import('./world');
    const starts = [
      { name: 'building', x: 130, y: 220 },
      { name: 'tree', x: 45, y: 410 },
      { name: 'bench', x: 430, y: 395 },
    ];
    for (const start of starts) {
      const body = (x: number) => ({ x: x - 8, y: start.y - 10, width: 16, height: 10 });
      expect(isBodyOpen(body(start.x), GRID), `${start.name} start`).toBe(true);
      const end = moveWithCollision(start, { x: 125, y: 0 }, 1, GRID);
      expect(end.x - start.x, `${start.name} progress`).toBeGreaterThan(0);
      expect(end.x - start.x, `${start.name} stopped`).toBeLessThan(125);
      expect(isBodyOpen(body(end.x), GRID), `${start.name} body`).toBe(true);
      expect(isBodyOpen(body(end.x + 4), GRID), `${start.name} barrier`).toBe(false);
    }
  });
  it('travels the same distance across common frame rates', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 1000, height: 1000 }, []);
    const direction = normalize({ x: 1, y: 1 });
    const velocity = { x: direction.x * 125, y: direction.y * 125 };
    const distances = [30, 60, 144].map((frames) => {
      let position = { x: 300, y: 300 };
      for (let frame = 0; frame < frames; frame += 1) position = moveWithCollision(position, velocity, 1 / frames, grid);
      return Math.hypot(position.x - 300, position.y - 300);
    });
    for (const distance of distances) expect(distance).toBeCloseTo(125, 6);
  });
});

describe('click-to-move pathfinding and steering', () => {
  it('returns direct goal when line of sight is clear', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 320, height: 320 }, []);
    const path = findPath({ x: 40, y: 40 }, { x: 240, y: 200 }, grid);
    expect(path).toEqual([{ x: 240, y: 200 }]);
  });

  it('routes around an obstacle wall through an opening with walkable segments', () => {
    // Wall across x=128..144 from y=0..220; doorway gap below y=220..320
    const grid = createCollisionGrid({ x: 0, y: 0, width: 320, height: 320 }, [{ x: 128, y: 0, width: 16, height: 220 }]);
    const start = { x: 64, y: 80 };
    const goal = { x: 224, y: 80 };
    expect(isLineWalkable(start, goal, grid)).toBe(false);
    const path = findPath(start, goal, grid);
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[path.length - 1]).toEqual(goal);
    let prev = start;
    for (const wp of path) {
      expect(isLineWalkable(prev, wp, grid)).toBe(true);
      prev = wp;
    }
  });

  it('snaps clicks on solid obstacles to the nearest open walkable point', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 320, height: 320 }, [{ x: 100, y: 100, width: 32, height: 32 }]);
    const snapped = findNearestOpenPosition({ x: 116, y: 116 }, grid);
    expect(snapped).not.toBeNull();
    if (snapped) {
      expect(isBodyOpen({ x: snapped.x - 8, y: snapped.y - 10, width: 16, height: 10 }, grid)).toBe(true);
      expect(Math.hypot(snapped.x - 116, snapped.y - 116)).toBeLessThanOrEqual(40);
    }
  });

  it('steps smoothly toward a target without overshooting and signals arrival', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 320, height: 320 }, []);
    let pos = { x: 40, y: 40 };
    const target = { x: 100, y: 40 };
    let arrived = false;
    for (let i = 0; i < 40 && !arrived; i += 1) {
      const step = stepTowardTarget(pos, target, 125, 1 / 60, grid);
      pos = step.position;
      arrived = step.arrived;
    }
    expect(arrived).toBe(true);
    expect(Math.hypot(target.x - pos.x, target.y - pos.y)).toBeLessThanOrEqual(3);
  });

  it('switches to bridge elevation when entering from bridge ends and stays ground when walking sideways underneath', () => {
    // Entering from the South entrance of Cầu Thư viện -> switches onto bridge deck!
    const onSouthEnd = resolveBridgeElevation({ x: 1154, y: 1560 }, 'ground', 'campus-cvp');
    expect(onSouthEnd.elevation).toBe('bridge');
    expect(onSouthEnd.bridge?.id).toBe('library-bridge');

    // Walking sideways into middle of bridge at ground level -> stays UNDERNEATH on ground!
    const underMiddle = resolveBridgeElevation({ x: 1136, y: 1240 }, 'ground', 'campus-cvp');
    expect(underMiddle.elevation).toBe('ground');

    // While on the bridge deck, moving sideways is safely clamped by glass railings
    if (onSouthEnd.bridge) {
      const clamped = moveOnBridgeDeck({ x: 1140, y: 1240 }, { x: 200, y: 0 }, 1, onSouthEnd.bridge);
      expect(clamped.x).toBeLessThanOrEqual(1180);
      // Walking off the North end cleanly returns to ground elevation
      const offNorth = resolveBridgeElevation({ x: 1118, y: 880 }, 'bridge', 'campus-cvp');
      expect(offNorth.elevation).toBe('ground');
    }
  });
});
