import { expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../playerProfile';
import { createCollisionGrid } from './movement';
import { onlineVisualTarget } from './multiplayerAvatars';

it('adds only a bounded visual lead, respecting walls, standing still and seating', () => {
  const bounds = { x: 0, y: 0, width: 320, height: 320 };
  const clear = createCollisionGrid(bounds, []);
  const wall = createCollisionGrid(bounds, [{ x: 112, y: 0, width: 16, height: 320 }]);
  const player = {
    id: 'self', alias: 'Khách', x: 100, y: 100, direction: 'right' as const,
    moving: false, appearance: DEFAULT_APPEARANCE,
  };
  const right = { x: 1, y: 0 };
  const predicted = onlineVisualTarget(player, right, clear);
  expect(predicted.x).toBeCloseTo(110);
  expect(predicted.y).toBe(100);
  expect(onlineVisualTarget(player, right, wall).x).toBeLessThan(109);
  expect(onlineVisualTarget(player, { x: 0, y: 0 }, clear)).toBe(player);
  expect(onlineVisualTarget({ ...player, seated: true }, right, clear)).toMatchObject({ x: 100, y: 100 });
  expect(player.x).toBe(100);
});
