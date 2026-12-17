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
  for (const field of ['vehicle','scene','profile','viewport','weather']) assert.deepEqual(day[field],night[field],field+' drift');
  const {camera:dayEye,...dayLens}=day.camera;
  const {camera:nightEye,...nightLens}=night.camera;
  assert.deepEqual(dayLens,nightLens,'camera drift (car, aim, mode, lens or collider)');
  const {y:dayY,...dayXZ}=dayEye;
  const {y:nightY,...nightXZ}=nightEye;
  assert.deepEqual(dayXZ,nightXZ,'horizontal camera drift');
  // The existing observation hook quantizes position to centimetres.
  // A one-tick vertical difference is sub-degree at the parked chase boom.
  // Keep aim, horizontal eye, FOV, clipping, parked pose and speed exact.
  const cm=(y)=>{
    assert.ok(Number.isFinite(y)&&Math.abs(y*100-Math.round(y*100))<1e-7,'invalid camera height receipt');
    return Math.round(y*100);
  };
  const reportedVerticalShiftCm=Math.abs(cm(dayY)-cm(nightY));
  assert.ok(reportedVerticalShiftCm<=1,'vertical camera drift exceeds one reported centimetre');

  assert.equal(day.camera.mode,'chase','expected the gameplay chase camera');
  assert.notEqual(day.sky,night.sky,'scene lighting did not change');
  assert.equal(day.camera.speed,0,'day car must be stationary');
  assert.equal(night.camera.speed,0,'night car must be stationary');
  assert.ok(night.light>0,'night headlight must be active');
  assert.ok(!day.camera.inside && !night.camera.inside,'camera is inside a collider');
  return {reportedVerticalShiftCm};
}

export function pngBytes(dataUrl) {
  assert.match(dataUrl ?? '',/^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  const data=Buffer.from(dataUrl.slice('data:image/png;base64,'.length),'base64');
  assert.ok(data.length>10000 && data.length<=4194304,'empty or oversized rendered frame');
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  return data;
}
