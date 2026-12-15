import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_PLACES, chesterPoint, mountChesterMap } from '../game-studio/src/tgg-chester-map.js';

test('Chester landmark points preserve the north/east orientation', () => {
 const [district, opera] = CHESTER_PLACES.map(p => chesterPoint(p.lat,p.lon));
 assert.ok(district.north > opera.north);
 assert.ok(district.east < opera.east);
 assert.deepEqual(chesterPoint(34.7044,-81.214),{east:0,north:0});
});

test('missing map host does not mount or touch the game', () => {
 assert.doesNotThrow(() => mountChesterMap(null));
});
