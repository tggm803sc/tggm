import test from 'node:test';
import assert from 'node:assert/strict';
import { matchDayAndNight,pngBytes,selectMatchedDryDates } from '../scripts/browser/night-drive-match.mjs';
const entry={vehicle:'family-sedan',scene:'scene-corridor',profile:'mobile-balanced',camera:{mode:'chase',speed:0,van:{x:27.6,z:242}, camera:{x:27.6,y:2.15,z:250.4}, target:{x:27.6,y:0.86,z:236}, inside:null},
  viewport:{width:900,height:600},weather:{id:'clear',rain:0,wetness:0},light:380};
const day={...entry,sky:'#bfcddd'}, night={...entry,sky:'#08101a'};
test('review accepts same parked chase proof with different real light',()=>assert.doesNotThrow(()=>matchDayAndNight(day,night)));
test('review refuses mismatched lens, location, weather or an inactive lamp',()=>{
  assert.throws(()=>matchDayAndNight(day,{...night,camera:{...night.camera,mode:'hood'}}),/camera drift/);
  assert.throws(()=>matchDayAndNight(day,{...night,camera:{...night.camera,van:{x:27.6,z:241}}}),/camera drift/);
  assert.throws(()=>matchDayAndNight(day,{...night,weather:{id:'rain',rain:.7}}),/weather drift/);
  assert.throws(()=>matchDayAndNight(day,{...night,light:0}),/headlight/);
  assert.throws(()=>pngBytes('data:image/jpeg;base64,AAAA'));
});

test('finds separate dates with equal dry road conditions from the real schedule',()=>{
  for(const seed of [0,1,8,50,42000]){
    const pair=selectMatchedDryDates(seed);
    assert.ok(pair.day>=1&&pair.night>=1&&pair.day<=120&&pair.night<=120);
  }
});

test('allows one rounded centimetre on eye height alone; rejects two or horizontal/aim drift',()=>{
  const moved=(delta)=>({...night,camera:{...night.camera,camera:{...night.camera.camera,...delta}}});
  assert.deepEqual(matchDayAndNight(day,moved({y:2.16})),{reportedVerticalShiftCm:1});
  assert.throws(()=>matchDayAndNight(day,moved({y:2.17})),/vertical camera drift/);
  assert.throws(()=>matchDayAndNight(day,moved({x:27.61})),/horizontal camera drift/);
  assert.throws(()=>matchDayAndNight(day,{...night,camera:{...night.camera,target:{...night.camera.target,y:0.87}}}),/camera drift/);
});
