import assert from 'node:assert/strict';
import { weatherAt } from '../../src/world/weather.js';

// World weather is scheduled in time blocks. Match separate disposable dates
// rather than pretending a daytime and nighttime block always share weather.
export function selectMatchedDryDates(seed) {
  const seen = {day:new Map(),night:new Map()};
  for (let date=1;date<=120;date++) {
    for (const [period,hour] of [['day',13],['night',22]]) {
      const v=weatherAt({day:date,hour,seed});
      if (v.rain!==0) continue;
      const key=JSON.stringify({id:v.id,rain:v.rain,wetness:v.wetness});
      const other=period==='day'?'night':'day';
      if (seen[other].has(key)) return {[period]: date,[other]:seen[other].get(key)};
      if (!seen[period].has(key)) seen[period].set(key,date);
    }
  }
  throw new Error('No comparable dry day and night dates in the disposable weather seed');
}

export function matchDayAndNight(day, night) {
  for (const field of ['vehicle','scene','profile','camera','viewport','weather']) assert.deepEqual(day[field],night[field],field+' drift');
  assert.equal(day.camera.mode,'chase','expected the gameplay chase camera');
  assert.notEqual(day.sky,night.sky,'scene lighting did not change');
  assert.equal(day.camera.speed,0,'day car must be stationary');
  assert.equal(night.camera.speed,0,'night car must be stationary');
  assert.ok(night.light>0,'night headlight must be active');
  assert.ok(!day.camera.inside && !night.camera.inside,'camera is inside a collider');
}

export function pngBytes(dataUrl) {
  assert.match(dataUrl ?? '',/^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  const data=Buffer.from(dataUrl.slice('data:image/png;base64,'.length),'base64');
  assert.ok(data.length>10000 && data.length<=4194304,'empty or oversized rendered frame');
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  return data;
}
