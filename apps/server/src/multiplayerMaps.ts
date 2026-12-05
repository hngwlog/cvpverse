import { readFileSync } from 'node:fs';
import {
  MULTIPLAYER_MAPS, MULTIPLAYER_PORTAL_PADDING, isOpenMultiplayerPortal, isMultiplayerStair,
  isMultiplayerMapId, isMultiplayerRecord, type MultiplayerMapId,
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

export function loadMultiplayerMaps(): MultiplayerMaps {
  const maps = new Map(MULTIPLAYER_MAPS.map(id => [id, loadPlaytestMap(id)]));
  for (const [id, { grid, portals, spawns }] of maps) {
    for (const portal of portals) {
      const destination = maps.get(portal.destinationMap);
      const spawn = destination?.spawns.get(portal.destinationSpawn);
      if (!destination || !spawn || !isPositionOpen(spawn, destination.grid)) {
        throw new Error(`Invalid arrival point: ${id}/${portal.name}`);
      }
    }
    const initial = spawns.get('default');
    if (!initial || !isPositionOpen(initial, grid)) throw new Error(`Invalid M10 default spawn in ${id}`);
  }
  return maps;
}

export function isNearMultiplayerPortal(position: Vector, portal: Portal): boolean {
  const padding = MULTIPLAYER_PORTAL_PADDING;
  return position.x >= portal.x - padding && position.x <= portal.x + portal.width + padding
    && position.y >= portal.y - padding && position.y <= portal.y + portal.height + padding;
}
