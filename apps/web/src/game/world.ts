// Compatibility helpers for movement regression tests; all geometry comes from the Tiled map.
import { createCollisionGrid } from './movement';
import { loadMap } from './maps';

const map = loadMap('demo');
const objects = map.layers.find(layer => layer.name === 'Objects')?.objects ?? [];
export const WORLD = { x: 0, y: 0, width: map.width * 32, height: map.height * 32 };
export const BUILDINGS = objects.filter(object => object.name.startsWith('building-')).map(object => ({ x: object.x, y: object.y - object.height, width: object.width, height: object.height }));
export const TREES = objects.filter(object => object.name.startsWith('tree-')).map(object => ({ x: object.x + object.width / 2, y: object.y }));
export const BENCHES = objects.filter(object => object.name.startsWith('bench-')).map(object => ({ x: object.x + object.width / 2, y: object.y }));
export const OBSTACLES = map.layers.find(layer => layer.name === 'Collision')?.objects ?? [];
export const GRID = createCollisionGrid(WORLD, OBSTACLES);
