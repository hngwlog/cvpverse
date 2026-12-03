import { describe, expect, it } from 'vitest';
import demo from './maps/demo.json';
import fixture from './maps/fixture.json';
import { loadMap, destinations, imageSources } from './maps';
import { validateMap } from './mapValidator.mjs';

const validate = (map: unknown, images = Object.keys(imageSources)) => validateMap(map, images, destinations);
const copy = () => structuredClone(demo);
describe('Tiled map validation', () => {
  it('loads both maps through the same runtime loader', () => {
    expect(loadMap('demo').width).toBe(40);
    expect(loadMap('fixture').width).toBe(16);
    expect(() => validate(fixture)).not.toThrow();
    expect(() => loadMap('missing')).toThrow('Unknown map');
  });
  it('uses data for spawn and object positions', () => {
    const map = copy();
    const spawn = map.layers.find(layer => layer.name === 'Spawns')?.objects?.[0];
    const object = map.layers.find(layer => layer.name === 'Objects')?.objects?.[0];
    if (!spawn || !object) throw new Error('Fixture missing objects');
    spawn.x = 600; object.x = 200;
    const result = validate(map);
    expect(result.layers.find(layer => layer.name === 'Spawns')?.objects?.[0]?.x).toBe(600);
    expect(result.layers.find(layer => layer.name === 'Objects')?.objects?.[0]?.x).toBe(200);
  });
  it('rejects missing assets, layers, unsupported formats and malformed data', () => {
    expect(() => validate(demo, [])).toThrow('Missing tileset asset');
    const missing = copy(); missing.layers = missing.layers.filter(layer => layer.name !== 'Ground');
    expect(() => validate(missing)).toThrow('Ground');
    expect(() => validate({ ...demo, orientation: 'isometric' })).toThrow('orthogonal');
    expect(() => validate({ ...demo, tilewidth: 16 })).toThrow('32×32');
    expect(() => validate({ ...demo, tilesets: [null] })).toThrow('Invalid embedded tileset');
    expect(() => validate({ ...demo, properties: [null] })).toThrow('Invalid or duplicate property');
  });
  it('rejects duplicate IDs, missing, blocked and out-of-bounds spawns', () => {
    const duplicate = copy();
    const spawn = duplicate.layers.find(layer => layer.name === 'Spawns')?.objects?.[0];
    if (!spawn) throw new Error('Fixture missing spawn');
    spawn.id = 1;
    expect(() => validate(duplicate)).toThrow('duplicate object id');
    spawn.id = 50; spawn.x = 200; spawn.y = 200;
    expect(() => validate(duplicate)).toThrow('intersects collision');
    spawn.x = -2;
    expect(() => validate(duplicate)).toThrow('outside map bounds');
    spawn.name = 'other';
    expect(() => validate(duplicate)).toThrow('Missing default spawn');
  });
  it('rejects unsupported portal destinations', () => {
    const map = copy();
    const portalLayer = map.layers.find(layer => layer.name === 'Portals');
    if (!portalLayer?.objects) throw new Error('Fixture missing portal layer');
    // The shape mirrors Tiled's rectangle object and typed properties.
    const portal = { id: 70, name: 'door', type: '', x: 10, y: 10, width: 20, height: 20, rotation: 0, visible: true, properties: [{ name: 'destinationMap', type: 'string', value: 'missing' }, { name: 'destinationSpawn', type: 'string', value: 'default' }] };
    const withPortal = { ...map, layers: map.layers.map(layer => layer.name === 'Portals' ? { ...layer, objects: [portal] } : layer) };
    expect(() => validate(withPortal)).toThrow('invalid destination');
  });
});
