import { readFileSync } from 'node:fs';
import {
  CORRIDOR_DOORS, MULTIPLAYER_MAPS, MULTIPLAYER_PORTAL_PADDING, MULTIPLAYER_ROOMS, corridorRoomId, isMultiplayerFloor, isOpenMultiplayerPortal, isMultiplayerStair,
  isMultiplayerMapId, isMultiplayerRecord, type MultiplayerMapId, type MultiplayerLocation,
} from '@cvpverse/shared';
import { createCollisionGrid, isPositionOpen, type CollisionGrid, type Rect, type Vector } from '@cvpverse/shared/movement';

type MapObject = Rect & { name: string; properties?: unknown };
export type Portal = Rect & { name: string } & { destinationMap: MultiplayerMapId; destinationSpawn: string };
type PlaytestMap = { grid: CollisionGrid; portals: Portal[]; seats: Map<string, Vector>; spawns: Map<string, Vector> };
export type MultiplayerMaps = Map<MultiplayerMapId, PlaytestMap>;

function isMapObject(value: unknown): value is MapObject {
  return isMultiplayerRecord(value)
    && typeof value.name === 'string'
    && [value.x, value.y, value.width, value.height].every(v => typeof v === 'number' && Number.isFinite(v));
}

function loadPlaytestMap(id: MultiplayerMapId): PlaytestMap {
  const source: unknown = JSON.parse(readFileSync(
    new URL(`../../web/src/game/maps/${id}.json`, import.meta.url), 'utf8',
  ));
  if (!isMultiplayerRecord(source) || !Array.isArray(source.layers)
    || typeof source.width !== 'number' || typeof source.height !== 'number'
    || typeof source.tilewidth !== 'number' || typeof source.tileheight !== 'number') {
    throw new Error(`Invalid M10 map: ${id}`);
  }
  const layers: unknown[] = source.layers;
  function objectsFor(name: string): MapObject[] {
    const layer = layers.find(value => isMultiplayerRecord(value) && value.name === name);
    if (!isMultiplayerRecord(layer) || !Array.isArray(layer.objects) || !layer.objects.every(isMapObject)) {
      throw new Error(`Invalid M10 layer: ${id}/${name}`);
    }
    return layer.objects;
  }

  const bounds = { x: 0, y: 0, width: source.width * source.tilewidth, height: source.height * source.tileheight };
  const grid = createCollisionGrid(bounds, objectsFor('Collision'));
  const spawns = new Map(objectsFor('Spawns').map(({ name, x, y }) => [name, { x, y }]));
  const seats = new Map(objectsFor('Interactions').filter(({ name }) => name.startsWith('seat-'))
    .map(({ name, x, y }) => [name, { x, y }]));
  const portals = objectsFor('Portals').filter(({ name }) => isOpenMultiplayerPortal(id, name)).map(portal => {
    if (!Array.isArray(portal.properties)) throw new Error(`Missing portal properties: ${id}/${portal.name}`);
    const properties: unknown[] = portal.properties;
    function getProperty(name: string): unknown {
      const property = properties.find(value => isMultiplayerRecord(value) && value.name === name);
      return isMultiplayerRecord(property) ? property.value : undefined;
    }

    const destinationMap = getProperty('destinationMap');
    const destinationSpawn = getProperty('destinationSpawn');
    if (!isMultiplayerMapId(destinationMap) || typeof destinationSpawn !== 'string'
      || (isMultiplayerStair(portal.name) && destinationMap !== 'room-corridor')) {
      throw new Error(`Invalid M10 portal destination in ${id}`);
    }
    return { ...portal, destinationMap, destinationSpawn };
  });
  return { grid, portals, seats, spawns };
}

export function resolveMultiplayerArrival(
  maps: MultiplayerMaps, source: MultiplayerLocation, portal: Portal, requestedFloor?: unknown,
) {
  const stairs = isMultiplayerStair(portal.name);
  if (stairs ? !isMultiplayerFloor(requestedFloor) : requestedFloor !== undefined) return;
  let roomId: string = portal.destinationMap;
  let spawn = portal.destinationSpawn;
  if (source.mapId === 'room-corridor' && CORRIDOR_DOORS.includes(portal.name)) {
    roomId = corridorRoomId(source.floor, portal.name);
  } else if (portal.destinationMap === 'room-corridor') {
    const floor = isMultiplayerFloor(requestedFloor) ? requestedFloor
      : source.doorId ? source.floor : source.mapId === 'room-library' ? 2 : 1;
    roomId = corridorRoomId(floor);
    if (source.doorId) spawn = 'return-' + source.doorId;
  }
  const location = MULTIPLAYER_ROOMS.get(roomId);
  const map = location && maps.get(location.mapId);
  const position = map?.spawns.get(spawn);
  if (!location || !map || !position || !isPositionOpen(position, map.grid)) return;
  return { location, position };
}

export function loadMultiplayerMaps(): MultiplayerMaps {
  const maps = new Map(MULTIPLAYER_MAPS.map(id => [id, loadPlaytestMap(id)]));
  for (const [id, { grid, spawns }] of maps) {
    const initial = spawns.get('default');
    if (!initial || !isPositionOpen(initial, grid)) throw new Error(`Invalid default spawn in ${id}`);
  }
  for (const source of MULTIPLAYER_ROOMS.values()) {
    const map = maps.get(source.mapId);
    if (!map) throw new Error(`Missing map: ${source.mapId}`);
    for (const portal of map.portals) {
      const floor = isMultiplayerStair(portal.name) ? source.floor : undefined;
      if (!resolveMultiplayerArrival(maps, source, portal, floor)) {
        throw new Error(`Invalid arrival point: ${source.id}/${portal.name}`);
      }
    }
  }
  const corridor = maps.get('room-corridor');
  for (const doorId of CORRIDOR_DOORS) {
    if (!corridor?.portals.some(portal => portal.name === doorId)) throw new Error('Missing door: ' + doorId);
  }
  return maps;
}

export function isNearMultiplayerPortal(position: Vector, portal: Portal): boolean {
  const padding = MULTIPLAYER_PORTAL_PADDING;
  return position.x >= portal.x - padding && position.x <= portal.x + portal.width + padding
    && position.y >= portal.y - padding && position.y <= portal.y + portal.height + padding;
}
