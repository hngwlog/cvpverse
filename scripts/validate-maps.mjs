import { readFile, access, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateMap } from '../apps/web/src/game/mapValidator.mjs';

const base = resolve('apps/web/src/game/maps');
try {
  const files = (await readdir(base)).filter(name => /^[a-z][a-z0-9-]*\.json$/.test(name)).sort();
  if (!files.length) throw new Error('No maps found');
  const maps = await Promise.all(files.map(async file => JSON.parse(await readFile(resolve(base, file), 'utf8'))));
  const destinations = Object.fromEntries(files.map((file, index) => {
    const layers = Array.isArray(maps[index]?.layers) ? maps[index].layers : [];
    const objects = layers.find(layer => layer?.name === 'Spawns')?.objects;
    return [file.slice(0, -5), Array.isArray(objects) ? objects.flatMap(o => typeof o?.name === 'string' ? [o.name] : []) : []];
  }));
  for (let i = 0; i < files.length; i++) {
    const map = maps[i];
    const images = [];
    for (const tileset of Array.isArray(map.tilesets) ? map.tilesets : []) {
      if (typeof tileset?.image !== 'string' || !/^\.\.\/tilesets\/[a-z0-9-]+\.png$/.test(tileset.image)) continue;
      try { await access(resolve(base, tileset.image)); images.push(tileset.image); } catch { /* validator reports missing asset */ }
    }
    validateMap(map, images, destinations, files[i].slice(0, -5));
    console.log(`${files[i]}: valid`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
