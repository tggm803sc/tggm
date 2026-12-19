import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnvironmentTargetCache } from '../src/world/game/environment-target-cache.js';

const fixture = capacity => {
  const cache = createEnvironmentTargetCache(capacity);
  let active = null;
  const events = [];
  const select = (key, failBind = false) => cache.select(key, () => {
    events.push('allocate '+key);
    const texture = { key };
    return { texture, dispose() { assert.notEqual(active, texture); events.push('dispose '+key); } };
  }, texture => {
    if (failBind) throw Error('bind failed');
    active=texture;
    events.push('bind '+key);
  });
  return { cache, events, select, detach: () => { active=null; } };
};

test('Ultra filters each of two recent HDR probes once and disposes only the inactive LRU', () => {
  const { cache, events, select, detach } = fixture(2);
  select('dusk'); select('night'); select('dusk'); select('day');
  assert.deepEqual(events, ['allocate dusk','bind dusk','allocate night','bind night','bind dusk','allocate day','bind day','dispose night']);
  detach();
  cache.dispose(); cache.dispose();
  assert.equal(events.filter(k=>k==='dispose day').length,1);
  assert.equal(events.filter(k=>k==='dispose dusk').length,1);
  assert.equal(select('day'),false);
});

test('return to lower quality releases the inactive target and keeps the bound one', () => {
  const { cache, events, select, detach } = fixture(2);
  select('day'); select('dusk'); cache.setCapacity(1); select('dusk'); select('night');
  assert.deepEqual(events, ['allocate day','bind day','allocate dusk','bind dusk','dispose day','bind dusk','allocate night','bind night','dispose dusk']);
  detach(); cache.dispose();
  assert.equal(events.at(-1),'dispose night');
});

test('allocation or binding failure never replaces or disposes the previous bound target', () => {
  const { cache, events, select, detach } = fixture(2);
  select('day');
  assert.throws(()=>cache.select('broken',()=>{ throw Error('filter failed'); },()=>assert.fail('nothing to bind')),/filter failed/);
  assert.throws(()=>select('night',true),/bind failed/);
  assert.deepEqual(events,['allocate day','bind day','allocate night','dispose night']);
  select('day'); detach(); cache.dispose();
  assert.deepEqual(events.slice(-2),['bind day','dispose day']);
});
