import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, PLAYABLE } from '../src/world/life/world-atlas.js';
import { atlasPinLayout } from '../src/world/ui/atlas-pin-layout.js';
test('exact shared state and town locations have separate 24px display hit targets', () => {
  const rows = [...LOCATIONS, ...PLAYABLE], before = JSON.stringify(rows);
  const layout = atlasPinLayout(rows);
  for (const [state, city] of [['SC','chester'], ['NC','charlotte']]) {
    assert.deepEqual(layout.get(state), { shared:true, offset:-14 });
    assert.deepEqual(layout.get(city), { shared:true, offset:14 });
    const a=rows.find(p=>p.id===state), b=rows.find(p=>p.id===city);
    assert.deepEqual([a.x,a.y],[b.x,b.y]);
    assert.equal(a.status,'planned'); assert.equal(b.status,'playable');
  }
  assert.deepEqual(layout.get('GA'), {shared:false,offset:0});
  assert.equal(JSON.stringify(rows), before, 'geography and travel status unchanged');
  assert.deepEqual(atlasPinLayout([...rows].reverse()).get('SC'), layout.get('SC'));
});
