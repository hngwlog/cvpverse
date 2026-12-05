import { describe, expect, it } from 'vitest';
import { isPositionOpen, moveWithCollision, type Vector } from '@cvpverse/shared/movement';
import { isNearMultiplayerPortal, loadMultiplayerMaps } from '../src/multiplayerMaps.js';

describe('R1 authored multiplayer map coverage', () => {
  const expected = {
    'campus-cvp': ['portal-lobby', 'portal-corridor', 'portal-lab'],
    'room-lobby': ['exit-campus', 'lobby-to-library', 'to-corridor-west', 'to-corridor-east', 'lobby-stairs-west', 'lobby-stairs-east'],
    'room-corridor': [
      'corridor-stairs-center', 'corridor-stairs-n-lab1', 'corridor-stairs-n-lab2',
      'corridor-stairs-n-w1', 'corridor-stairs-n-w2', 'corridor-stairs-n-w3', 'corridor-stairs-n-w4',
      'corridor-spiral-12', 'corridor-spiral-34', 'corridor-stairs-west', 'corridor-stairs-east',
      'corridor-to-lobby', 'corridor-to-library', 'corridor-to-campus',
    ],
    'room-library': ['exit-lobby', 'exit-corridor'],
  };

  it('allows exactly the R1 doors and finds walkable approaches for each door and seat', () => {
    for (const [id, { grid, portals, seats, spawns }] of loadMultiplayerMaps()) {
      expect(portals.map(({ name }) => name).sort(), id).toEqual(expected[id].toSorted());
      expect(seats.size, id).toBe({ 'campus-cvp': 0, 'room-lobby': 4, 'room-corridor': 3, 'room-library': 18 }[id]);

      const step = grid.cellSize;
      const start = spawns.get('default');
      if (!start) throw new Error('Missing starting point');
      const queue: Vector[] = [start];
      const visited = new Set<string>([`${start.x}/${start.y}`]);
      for (const position of queue) {
        for (const [dx, dy] of [[-step, 0], [step, 0], [0, -step], [0, step]] as const) {
          const next = { x: position.x + dx, y: position.y + dy };
          const key = `${next.x}/${next.y}`;
          if (visited.has(key) || !isPositionOpen(next, grid)) continue;
          const moved = moveWithCollision(position, { x: dx, y: dy }, 1, grid);
          if (moved.x !== next.x || moved.y !== next.y) continue;
          visited.add(key);
          queue.push(next);
        }
      }
      for (const portal of portals) {
        expect(queue.some(position => isNearMultiplayerPortal(position, portal)), `${id}/${portal.name}`).toBe(true);
      }
      for (const [name, seat] of seats) {
        expect(queue.some(position => Math.hypot(position.x - seat.x, position.y - seat.y) <= 30), `${id}/${name}`).toBe(true);
      }
    }
  });
});
