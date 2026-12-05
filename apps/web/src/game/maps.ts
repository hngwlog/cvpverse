import { validateMap } from './mapValidator.mjs';

// Vite discovers new JSON maps and PNG tilesets without changes to the renderer.
const mapFiles = import.meta.env.DEV || import.meta.env.MODE === 'test'
  ? import.meta.glob('./maps/*.json', { eager: true, import: 'default' })
  : import.meta.glob(['./maps/campus-cvp.json', './maps/room-*.json', '!./maps/room-dorm-*.json', '!./maps/room-garage.json'],
    { eager: true, import: 'default' });
const imageFiles = import.meta.glob<string>(['./tilesets/*.png', '!./tilesets/garage-cvp.png'],
  { eager: true, query: '?url', import: 'default' });
if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
  imageFiles['./tilesets/garage-cvp.png'] = '/src/game/tilesets/garage-cvp.png';
}
export const mapSources: Record<string, unknown> = Object.fromEntries(Object.entries(mapFiles).map(([path, map]) => [path.slice('./maps/'.length, -'.json'.length), map]));
export const imageSources: Record<string, string> = Object.fromEntries(Object.entries(imageFiles).map(([path, url]) => [path.replace('./tilesets/', '../tilesets/'), url]));
function spawnNames(source: unknown): string[] {
  if (!source || typeof source !== 'object' || !('layers' in source) || !Array.isArray(source.layers)) return [];
  const layer: unknown = source.layers.find((item: unknown) => item && typeof item === 'object' && 'name' in item && item.name === 'Spawns');
  if (!layer || typeof layer !== 'object' || !('objects' in layer) || !Array.isArray(layer.objects)) return [];
  return layer.objects.flatMap((item: unknown) => item && typeof item === 'object' && 'name' in item && typeof item.name === 'string' ? [item.name] : []);
}
export const destinations: Record<string, string[]> = Object.fromEntries(Object.entries(mapSources).map(([id, source]) => [id, spawnNames(source)]));
export function loadMap(id: string) {
  if (!Object.hasOwn(mapSources, id)) throw new Error(`Unknown map: ${id}`);
  return validateMap(mapSources[id], Object.keys(imageSources), destinations, id);
}
