import type { GameMap, MapObject } from './mapValidator.mjs';
import type { DormFloorNumber } from './rooms';

const TILE = 32;

export function dormSection(x: number): 'female' | 'c3' | 'c4' {
  if (x < 26 * TILE) return 'female';
  return x < 45 * TILE ? 'c3' : 'c4';
}

export function canMoveBetweenDormSpawns(
  fromX: number,
  fromFloor: DormFloorNumber,
  toX: number,
  toFloor: DormFloorNumber,
): boolean {
  return (fromFloor === 2 && toFloor === 2) || dormSection(fromX) === dormSection(toX);
}

export function dormFloorLabel(floor: DormFloorNumber): string {
  if (floor === 1) return 'Tầng 1 · KTX nữ C1–C2';
  if (floor === 2) return 'Tầng 2 · Sân chung C3–C4 và cầu nối nam–nữ';
  return `Tầng ${floor} · Hành lang riêng C3 và C4`;
}

/** The authored corridor is floor 2. Reuse its room doors and stairs on the other floors. */
export function dormCorridorForFloor(map: GameMap, floor: DormFloorNumber): GameMap {
  if (floor === 2) return map;
  // Hide the bridge, and either the entire men's wing or the open-air gap between its towers.
  const voids = floor === 1
    ? [{ left: 14, top: 4, right: 18, bottom: 7 }, { left: 18, top: 0, right: map.width, bottom: map.height }]
    : [
        { left: 14, top: 4, right: 38, bottom: 7 },
        { left: 41, top: 0, right: 49, bottom: map.height },
      ];
  const inVoid = (x: number, y: number) => voids.some(({ left, top, right, bottom }) =>
    x >= left && x < right && y >= top && y < bottom,
  );
  const barriers: MapObject[] = voids.map(({ left, top, right, bottom }, index) => ({
    id: -1 - index,
    name: 'dorm-floor-void',
    x: left * TILE,
    y: top * TILE,
    width: (right - left) * TILE,
    height: (bottom - top) * TILE,
  }));
  return {
    ...map,
    layers: map.layers.map(layer => {
      if (layer.data) {
        return {
          ...layer,
          data: layer.data.map((gid, index) =>
            inVoid(index % map.width, Math.floor(index / map.width)) ? 0 : gid,
          ),
        };
      }
      if (layer.name === 'Collision') return { ...layer, objects: [...(layer.objects ?? []), ...barriers] };
      return {
        ...layer,
        objects: layer.objects?.filter(object =>
          !inVoid((object.x + object.width / 2) / TILE, (object.y - (object.gid ? 1 : 0)) / TILE)
          && (floor === 1 || object.name !== 'dorm-to-campus'),
        ),
      };
    }),
  };
}
