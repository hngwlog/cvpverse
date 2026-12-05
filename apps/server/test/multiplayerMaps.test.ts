import { MULTIPLAYER_ROOMS, corridorRoomId } from '@cvpverse/shared';
import { describe, expect, it } from 'vitest';
import { isPositionOpen, moveWithCollision, type Vector } from '@cvpverse/shared/movement';
import { isNearMultiplayerPortal, loadMultiplayerMaps, resolveMultiplayerArrival } from '../src/multiplayerMaps.js';

describe('R1–R3 authored multiplayer map coverage', () => {
  const expected = {
    'campus-cvp': ['portal-lobby', 'portal-corridor', 'portal-lab', 'portal-community', 'portal-sports', 'portal-pool'],
    'room-lobby': ['exit-campus', 'lobby-to-library', 'to-corridor-west', 'to-corridor-east', 'lobby-stairs-west', 'lobby-stairs-east'],
    'room-corridor': [
      'corridor-stairs-center', 'corridor-stairs-n-lab1', 'corridor-stairs-n-lab2',
      'corridor-stairs-n-w1', 'corridor-stairs-n-w2', 'corridor-stairs-n-w3', 'corridor-stairs-n-w4',
      'corridor-spiral-12', 'corridor-spiral-34', 'corridor-stairs-west', 'corridor-stairs-east',
      'corridor-to-lobby', 'corridor-to-library', 'corridor-to-campus',
      ...Array.from({ length: 15 }, (_, index) => 'door-a' + (index + 1)), 'door-empty', 'door-w3-s1', 'door-w3-s2', 'door-bridge-it',
      'door-lab-ly1', 'door-lab-ly2', 'door-lab-stem', 'door-lab-hoa1', 'door-lab-hoa2', 'door-lab-sinh1',
      'door-lab-sinh2', 'door-lab-th', 'door-lab-nn', 'door-lab-tb',
    ],
    'room-library': ['exit-lobby', 'exit-corridor'],
    'room-classroom': ['exit-corridor-front', 'exit-corridor-rear'],
    'room-computer-lab': ['exit-corridor-front', 'exit-corridor-rear'],
    'room-science-lab': ['exit-corridor-front', 'exit-corridor-rear'],
    'room-lounge': ['exit-corridor-front'],
    'room-community': ['exit-campus'],
    'room-sports-hall': ['exit-campus', 'sports-to-pool'],
    'room-pool': ['exit-campus', 'pool-to-sports'],
  };

  it('allows exactly the released doors and finds walkable approaches for each door and seat', () => {
    for (const [id, { grid, portals, seats, spawns }] of loadMultiplayerMaps()) {
      expect(portals.map(({ name }) => name).sort(), id).toEqual(expected[id].toSorted());
      expect(seats.size, id).toBe({ 'campus-cvp': 0, 'room-lobby': 4, 'room-corridor': 3, 'room-library': 18,
        'room-classroom': 12, 'room-computer-lab': 12, 'room-science-lab': 8, 'room-lounge': 3,
        'room-community': 9, 'room-sports-hall': 6, 'room-pool': 3 }[id]);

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

  it.each([
    ['campus-cvp', 'portal-community', 'room-community', 'from-campus'],
    ['campus-cvp', 'portal-sports', 'room-sports-hall', 'from-campus'],
    ['campus-cvp', 'portal-pool', 'room-pool', 'from-campus'],
    ['room-community', 'exit-campus', 'campus-cvp', 'return-community'],
    ['room-sports-hall', 'exit-campus', 'campus-cvp', 'return-sports'],
    ['room-sports-hall', 'sports-to-pool', 'room-pool', 'from-sports'],
    ['room-pool', 'exit-campus', 'campus-cvp', 'return-pool'],
    ['room-pool', 'pool-to-sports', 'room-sports-hall', 'from-pool'],
  ] as const)('routes %s/%s to %s at %s', (id, name, destination, spawn) => {
    const maps = loadMultiplayerMaps();
    const source = MULTIPLAYER_ROOMS.get(id);
    const portal = maps.get(id)?.portals.find(candidate => candidate.name === name);
    if (!source || !portal) throw new Error('Missing R3 route');
    expect(resolveMultiplayerArrival(maps, source, portal)).toEqual({
      location: MULTIPLAYER_ROOMS.get(destination),
      position: maps.get(destination)?.spawns.get(spawn),
    });
    expect(resolveMultiplayerArrival(maps, source, portal, 3)).toBeUndefined();
    for (const restricted of ['room-dorm-corridor', 'room-dorm-room', 'room-garage']) {
      expect(MULTIPLAYER_ROOMS.has(restricted)).toBe(false);
    }
  });
  it('routes every corridor door on all three floors and returns through every authored exit', () => {
    const maps = loadMultiplayerMaps();
    const corridor = maps.get('room-corridor');
    if (!corridor) throw new Error('Missing corridor map');
    const roomIds = new Set<string>();
    for (const floor of [1, 2, 3] as const) {
      const source = MULTIPLAYER_ROOMS.get(corridorRoomId(floor));
      if (!source) throw new Error('Missing corridor room');
      for (const portal of corridor.portals.filter(({ name }) => name.startsWith('door-'))) {
        const doorId = portal.name;
        const expectedMap = doorId.startsWith('door-lab-') ? 'room-science-lab'
          : doorId === 'door-w3-s2' && floor === 3 ? 'room-lounge'
          : doorId === 'door-bridge-it' || (doorId.startsWith('door-w3-') && floor !== 1) ? 'room-computer-lab'
          : 'room-classroom';
        const arrival = resolveMultiplayerArrival(maps, source, portal);
        if (!arrival) throw new Error('Missing door route: ' + doorId);
        expect(arrival.location).toMatchObject({ mapId: expectedMap, doorId, floor });
        expect(roomIds.has(arrival.location.id)).toBe(false);
        roomIds.add(arrival.location.id);
        const map = maps.get(expectedMap);
        expect(arrival.position).toEqual(map?.spawns.get('from-corridor'));
        expect(resolveMultiplayerArrival(maps, source, portal, floor)).toBeUndefined();
        for (const exit of map?.portals ?? []) {
          expect(resolveMultiplayerArrival(maps, arrival.location, exit)).toEqual({
            location: source, position: corridor.spawns.get('return-' + doorId),
          });
        }
      }
    }
    expect(roomIds.size).toBe(87);
  });
});
