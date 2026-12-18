import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKY_PREVIEWS, skyHour, skyPreview, worldClock } from '../src/world/world-clock.js';
import { applyLiveSetting } from '../src/world/interface-live-state.js';

test('HUD clock handles midnight, dawn, noon, dusk, night and phase boundaries', () => {
  assert.equal(worldClock(24).label, '12:00 AM · NIGHT');
  assert.equal(worldClock(6 + 17 / 60).label, '6:17 AM · DAWN');
  assert.equal(worldClock(7.5).label, '7:30 AM · DAY');
  assert.equal(worldClock(12).label, '12:00 PM · DAY');
  assert.equal(worldClock(18.75).label, '6:45 PM · DUSK');
  assert.equal(worldClock(20.75).label, '8:45 PM · NIGHT');
  assert.equal(worldClock(-0.5).stamp, '23:30');
  assert.equal(worldClock(NaN).stamp, '00:00');
});

test('sky controls default to the live city clock without advancing it', () => {
  assert.deepEqual(SKY_PREVIEWS.map(({label}) => label), ['Live', 'Dawn', 'Noon', 'Sunset', 'Night']);
  const career = Object.freeze({ day: 3, hour: 23.25 });
  assert.equal(skyHour(career.hour, 'dawn'), 6.25);
  assert.equal(skyHour(career.hour, 'noon'), 12);
  assert.equal(skyHour(career.hour, 'sunset'), 18.5);
  assert.equal(skyHour(career.hour, 'night'), 22);
  assert.equal(skyHour(career.hour, 'live'), career.hour);
  assert.equal(skyPreview('__proto__').id, 'live');
  const observed = [];
  applyLiveSetting({session:{setSkyPreview: id=>observed.push(skyHour(career.hour,id))}},'skyPreview','dawn');
  assert.deepEqual(observed, [6.25]);
  assert.deepEqual(career, {day:3,hour:23.25});
});
