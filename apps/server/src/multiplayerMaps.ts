import { readFileSync } from 'node:fs';
import {
  MULTIPLAYER_MAPS, MULTIPLAYER_PORTALS, MULTIPLAYER_PORTAL_PADDING,
  isMultiplayerMapId, isMultiplayerRecord, type MultiplayerMapId,
} from '@cvpverse/shared';
import { createCollisionGrid, isPositionOpen, type CollisionGrid, type Rect, type Vector } from '@cvpverse/shared/movement';

type MapObject = Rect & { name: string; properties?: unknown };
type Portal = Rect & { destinationMap: MultiplayerMapId; destinationSpawn: string };
type PlaytestMap = { grid: CollisionGrid; portal: Portal; spawns: Map<string, Vector> };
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
  const exit = objectsFor('Portals').find(object => object.name === MULTIPLAYER_PORTALS[id]);
  if (!exit || !Array.isArray(exit.properties)) throw new Error(`Missing M10 portal in ${id}`);
  const properties: unknown[] = exit.properties;
  function getProperty(name: string): unknown {
    const property = properties.find(value => isMultiplayerRecord(value) && value.name === name);
    return isMultiplayerRecord(property) ? property.value : undefined;
  }

  const destinationMap = getProperty('destinationMap');
  const destinationSpawn = getProperty('destinationSpawn');
  if (!isMultiplayerMapId(destinationMap) || destinationMap === id || typeof destinationSpawn !== 'string') {
    throw new Error(`Invalid M10 portal destination in ${id}`);
  }
  return { grid, portal: { ...exit, destinationMap, destinationSpawn }, spawns };
}

export function loadMultiplayerMaps(): MultiplayerMaps {
  const maps = new Map(MULTIPLAYER_MAPS.map(id => [id, loadPlaytestMap(id)]));
  for (const [id, { grid, portal, spawns }] of maps) {
    const destination = maps.get(portal.destinationMap);
    const spawn = destination?.spawns.get(portal.destinationSpawn);
    if (!destination || !spawn || !isPositionOpen(spawn, destination.grid)) {
      throw new Error(`Invalid M10 arrival point from ${id}`);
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
