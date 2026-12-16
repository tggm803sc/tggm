import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const native = readFileSync(new URL('../desktop-engine/StudioWindowDiscovery.cs', import.meta.url),'utf8');
const source = native.match(/internal const string RoomProbeScript = """\s*([\s\S]*?)\s*""";/)?.[1];
assert.ok(source);
const check = ({path='/game-studio/index.html', marker=true, mounted=true, hidden=true}={}) =>
  runInNewContext(source,{location:{pathname:path},document:{getElementById: id => id === 'shared-test-room' && marker
    ? {matches: v => v === '[data-beta-room]',querySelector:selector => selector === '.beta-game' && mounted ? {hidden} : null}
    : null}});

test('the native room probe needs the exact Studio page and room marker', () => {
  assert.equal(check({path:'/world.html'}),'other-page');
  assert.equal(check({marker:false}),'room-missing');
  assert.equal(check({mounted:false}),'room-missing');
});
test('the actual native probe describes only the local panel state', () => {
  assert.equal(check(),'room-closed');
  assert.equal(check({hidden:false}),'room-open');
  assert.doesNotMatch(source,/postMessage|contentWindow|window\.parent|cookie|localStorage|fetch/i);
});
