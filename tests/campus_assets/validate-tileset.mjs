import { readFileSync } from 'node:fs';
import { validateMap } from '../../apps/web/src/game/mapValidator.mjs';
const fragment = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const map = JSON.parse(readFileSync('apps/web/src/game/maps/fixture.json', 'utf8'));
const end = Math.max(...map.tilesets.map(t => t.firstgid + t.tilecount));
fragment.firstgid = end;
map.tilesets.push(fragment);
validateMap(map, map.tilesets.map(t => t.image), { fixture: ['default'] }, 'fixture');
console.log('Generated embedded tileset accepted by M04 validator');
