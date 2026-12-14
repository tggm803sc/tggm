import assert from 'node:assert/strict';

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
