/** Validate the deliberately small, portable Tiled subset shared by browser and CLI. */
export function validateMap(map, availableImages, destinations, expectedId) {
  const errors = [];
  const fail = message => errors.push(message);
  const finite = n => typeof n === 'number' && Number.isFinite(n);
  const integer = n => Number.isInteger(n) && n > 0;
  const props = value => {
    if (value === undefined) return {};
    if (!Array.isArray(value)) { fail('Properties must be an array'); return {}; }
    const result = {};
    for (const p of value) {
      if (!p || typeof p.name !== 'string' || !p.name || Object.hasOwn(result, p.name) || !['string', 'int'].includes(p.type) || (p.type === 'string' ? typeof p.value !== 'string' : !Number.isInteger(p.value))) { fail('Invalid or duplicate property'); continue; }
      result[p.name] = p.value;
    }
    return result;
  };
  if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('Map must be a JSON object');
  if (map.type !== 'map' || map.orientation !== 'orthogonal' || map.infinite !== false) fail('Expected a finite orthogonal Tiled map');
  if (!integer(map.width) || !integer(map.height) || map.width > 512 || map.height > 512) fail('Map dimensions must be positive integers at most 512 tiles');
  if (map.tilewidth !== 32 || map.tileheight !== 32) fail('Map tiles must be 32×32 pixels');
  const properties = props(map.properties);
  if (typeof properties.mapId !== 'string' || !/^[a-z][a-z0-9-]*$/.test(properties.mapId)) fail('mapId must be a lowercase identifier');
  if (properties.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (expectedId && properties.mapId !== expectedId) fail('mapId must match filename');
  if (Object.keys(properties).some(key => !['mapId', 'schemaVersion'].includes(key))) fail('Unsupported map property');
  if (!Array.isArray(map.tilesets) || !map.tilesets.length) fail('At least one embedded tileset is required');
  const tilesets = Array.isArray(map.tilesets) ? map.tilesets : [];
  let lastEnd = 0;
  for (const t of tilesets) {
    if (!t || typeof t !== 'object') { fail('Invalid embedded tileset'); continue; }
    if (!integer(t.firstgid) || !integer(t.tilecount) || !integer(t.columns) || !integer(t.tilewidth) || !integer(t.tileheight) || t.firstgid <= lastEnd || t.source || t.margin !== 0 || t.spacing !== 0 || t.imagewidth !== t.columns * t.tilewidth || t.imageheight !== Math.ceil(t.tilecount / t.columns) * t.tileheight) fail('Invalid or overlapping embedded tileset');
    if (typeof t.image !== 'string' || !availableImages.includes(t.image)) fail(`Missing tileset asset: ${String(t.image)}`);
    lastEnd = t.firstgid + t.tilecount - 1;
  }
  const validGid = gid => gid === 0 || Number.isSafeInteger(gid) && gid > 0 && tilesets.some(t => t && gid >= t.firstgid && gid < t.firstgid + t.tilecount);
  const names = ['Ground', 'Paths', 'Objects', 'Collision', 'Spawns', 'Interactions', 'Portals', 'Foreground'];
  const layers = Array.isArray(map.layers) ? map.layers : [];
  const ids = new Set();
  const objectNames = new Set();
  const collisions = [];
  const spawns = [];
  for (const name of names) {
    const matches = layers.filter(l => l?.name === name);
    if (matches.length !== 1) { fail(`Required layer ${name} must appear exactly once`); continue; }
    const layer = matches[0];
    const tileLayer = ['Ground', 'Paths', 'Foreground'].includes(name);
    if (layer.type !== (tileLayer ? 'tilelayer' : 'objectgroup') || layer.x !== 0 || layer.y !== 0 || layer.visible !== true || layer.opacity !== 1 || layer.offsetx || layer.offsety) { fail(`Unsupported layer ${name}`); continue; }
    if (tileLayer) {
      if (layer.width !== map.width || layer.height !== map.height || !Array.isArray(layer.data) || layer.data.length !== map.width * map.height || !layer.data.every(validGid)) fail(`Invalid tile data in ${name}`);
      continue;
    }
    if (!Array.isArray(layer.objects)) { fail(`${name} requires objects`); continue; }
    for (const o of layer.objects) {
      if (!o || !integer(o.id) || ids.has(o.id)) fail(`Invalid or duplicate object id in ${name}`); else ids.add(o.id);
      if (typeof o?.name !== 'string' || !o.name.trim() || objectNames.has(`${name}:${o.name}`)) fail(`Invalid or duplicate object name in ${name}`); else objectNames.add(`${name}:${o.name}`);
      if (!finite(o?.x) || !finite(o?.y) || !finite(o?.width) || !finite(o?.height) || o.rotation !== 0 || o.visible !== true || o.ellipse || o.polygon || o.polyline || o.text) { fail(`Invalid geometry for ${name} object ${o?.id}`); continue; }
      const objectProperties = props(o.properties);
      if (Object.keys(objectProperties).some(key => name !== 'Portals' || !['destinationMap', 'destinationSpawn'].includes(key))) fail(`Unsupported property on ${name} object ${o.id}`);
      if (name === 'Objects' && (!validGid(o.gid) || !o.gid || o.width <= 0 || o.height <= 0)) fail(`Object ${o.id} needs a valid tile and size`);
      if (name === 'Collision') {
        if (o.gid || o.point || o.width <= 0 || o.height <= 0 || o.x < 0 || o.y < 0 || o.x + o.width > map.width * 32 || o.y + o.height > map.height * 32) fail(`Collision ${o.id} must be an in-bounds rectangle`);
        else collisions.push(o);
      }
      if (name === 'Spawns') { if (!o.point || o.gid || o.width !== 0 || o.height !== 0) fail(`Spawn ${o.id} must be a point`); else spawns.push(o); }
      if (name === 'Interactions' && (!o.point || o.gid || o.x < 0 || o.y < 0 || o.x >= map.width * 32 || o.y >= map.height * 32)) fail(`Interaction ${o.id} must be a point`);
      if (name === 'Portals') {
        const p = objectProperties;
        if (o.gid || o.point || o.width <= 0 || o.height <= 0 || o.x < 0 || o.y < 0 || o.x + o.width > map.width * 32 || o.y + o.height > map.height * 32 || typeof p.destinationMap !== 'string' || typeof p.destinationSpawn !== 'string' || !destinations[p.destinationMap]?.includes(p.destinationSpawn)) fail(`Portal ${o.id} has invalid destination or geometry`);
      }
    }
  }
  if (layers.length !== names.length || layers.some(l => !names.includes(l?.name))) fail('Unsupported or extra layers');
  if (!spawns.some(s => s.name === 'default')) fail('Missing default spawn');
  for (const s of spawns) {
    const body = { x: s.x - 8, y: s.y - 10, width: 16, height: 10 };
    if (body.x < 0 || body.y < 0 || body.x + body.width > map.width * 32 || body.y + body.height > map.height * 32) fail(`Spawn ${s.name} is outside map bounds`);
    // Match movement's conservative 8px collision grid.
    const cells = r => ({ x: Math.floor(r.x / 8), y: Math.floor(r.y / 8), right: Math.ceil((r.x + r.width) / 8), bottom: Math.ceil((r.y + r.height) / 8) });
    const a = cells(body);
    if (collisions.some(c => { const b = cells(c); return a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y; })) fail(`Spawn ${s.name} intersects collision`);
  }
  if (errors.length) throw new Error(`Invalid map:\n- ${errors.join('\n- ')}`);
  return map;
}
