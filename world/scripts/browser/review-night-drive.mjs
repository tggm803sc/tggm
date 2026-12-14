// Night Drive Camera: review the existing chase camera in disposable World.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { matchDayAndNight,pngBytes,selectMatchedDryDates } from './night-drive-match.mjs';

const [address,out,vehicle='cargo-van']=process.argv.slice(2);
assert.ok(['cargo-van','family-sedan'].includes(vehicle),'Use the original van or Horizon');
const url=new URL(address);
assert.match(url.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(out,'Choose an evidence directory');
await mkdir(out,{recursive:true});
const viewport={width:900,height:600}, profile='mobile-balanced';
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport,reducedMotion:'reduce',serviceWorkers:'block'});
  await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(60000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Night Camera QA');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next(); await page.locator('.w-card-choice').first().click();
  await next(); await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next(); await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',null,{timeout:90000});
  const weatherSeed=await page.evaluate(()=>window.__TGG_WORLD__.save?.world?.weatherSeed??0);
  const dates=selectMatchedDryDates(weatherSeed);
  const active=await page.evaluate(({profile,vehicle})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile(profile);
    s.enterScene('scene-corridor');
    if (s.debugState.vehicle!==vehicle && !s.setActiveVehicle(vehicle)?.ok) throw Error('Could not stage the requested original vehicle');
    s.debugEnterVehicle('driver');
    return s.debugState.vehicle;
  },{profile,vehicle});
  assert.equal(active,vehicle);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive,null,{timeout:60000});

  // Both positions are already used as fixed southbound Richburg review starts.
  // We stage only screenshots. The final movement uses the live input path.
  const approaches=[['southbound-entry',465],['southbound-rejoin',242]];
  const records=[], encoded=new Map();
  for(const [name,z] of approaches){
    const pair={name};
    await page.evaluate(({z,date})=>{
      const s=window.__TGG_WORLD__.session;
      s.debugSetDay(date);
      s.debugDrive({x:27.6,z,heading:Math.PI});
      s.debugSetHour(13);
      s.debugSetVehicleCamera('chase');
    },{z,date:dates.day});
    await page.evaluate(()=>new Promise(resolve=>{
      let count=0;const next=()=>++count===3?resolve():requestAnimationFrame(next);
      requestAnimationFrame(next);
    }));
    // Idle heave is intentional on the original car and follows the render
    // clock. Change the World time and capture each frame synchronously in
    // one browser task, so no physics / idle camera tick separates them.
    const both=await page.evaluate(({viewport,dates})=>{
      const s=window.__TGG_WORLD__.session;
      return [['day',13],['night',22]].map(([period,hour])=>{
        s.debugSetDay(dates[period]);
        s.debugSetHour(hour);
        s.debugSetVehicleCamera('chase');
        const state=s.debugState, weather=state.weather;
        return {period,hour,receipt:{scene:state.sceneId,vehicle:state.vehicle,profile:state.profile,hour:state.hour,date:state.day,
          sky:state.sky,light:state.van.headlight,camera:s.debugVehicleCameraFrame(),viewport,
          weather:{id:weather.id,rain:weather.rain,wetness:weather.wetness},png:s.captureFrame()}};
      });
    },{viewport,dates});
    for(const {period,hour,receipt} of both){
      assert.equal(receipt.scene,'scene-corridor');
      assert.equal(receipt.vehicle,vehicle);
      assert.equal(receipt.profile,profile);
      assert.ok(Math.abs(receipt.hour-hour)<0.35,'environment clock drifted before capture');
      assert.equal(receipt.camera.van.z,z);
      assert.equal(receipt.camera.van.x,27.6);
      const data=pngBytes(receipt.png);
      const file=name+'-'+period+'.png';
      await writeFile(join(out,file),data,{flag:'wx'});
      encoded.set(file,receipt.png);
      const {png,...fields}=receipt;
      pair[period]={...fields,file,sha256:createHash('sha256').update(data).digest('hex'),
        actualWidth:data.readUInt32BE(16),actualHeight:data.readUInt32BE(20)};
    }
    pair.match=matchDayAndNight(pair.day,pair.night);
    assert.equal(pair.match.reportedVerticalShiftCm,0,'the synchronous pair advanced the reported idle camera');
    assert.equal(pair.day.actualWidth,pair.night.actualWidth);
    assert.equal(pair.day.actualHeight,pair.night.actualHeight);
    assert.notEqual(pair.day.sha256,pair.night.sha256);
    records.push(pair);
  }
  const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  const start=await pose();
  await page.keyboard.down('w');
  let finish;
  try {
    await page.waitForFunction(z=>{
      const d=window.__TGG_WORLD__.session.debugDriveState();
      return d.canDrive && d.speed>0.5 && d.z<z-6;
    },start.z,{timeout:45000});
    finish=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session,state=s.debugState;
      return {drive:s.debugDriveState(),camera:s.debugVehicleCameraFrame(),light:state.van.headlight,hour:state.hour};
    });
  }finally{await page.keyboard.up('w');}
  assert.ok(finish.drive.x>=24&&finish.drive.x<=31.6,'normal drive left the southbound pavement');
  assert.ok(finish.light>0&&finish.hour>=22&&finish.hour<23,'moving view lost night lighting');
  assert.equal(finish.camera.mode,'chase');
  assert.equal(finish.camera.inside,null);
  assert.deepEqual(errors,[]);
  const json={tested:process.env.GITHUB_SHA??null,scope:'staged matched frames then normal night driving',vehicle,
    browser:'Chromium software WebGL (not a physical device)',dates,records,normalKeyboardSample:{start,finish}};
  await writeFile(join(out,'night-drive.json'),JSON.stringify(json,null,2)+'\n',{flag:'wx'});
  const images=records.map(r=>'<h2>'+r.name+'</h2><p>Reported vertical camera difference: '+r.match.reportedVerticalShiftCm+' cm.</p><div class="pair">'+['day','night'].map(p=>{
    const f=r[p];
    return '<figure><img src="'+encoded.get(f.file)+'" alt="Original chase view: '+p+'"><figcaption>'+p+' · '+f.hour+'h · headlight '+f.light+' cd</figcaption></figure>';
  }).join('')+'</div>').join('');
  await writeFile(join(out,'night-drive-review.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TGG Night Drive Camera</title><style>body{background:#101720;color:#ecf2fc;margin:1.3rem;font:16px system-ui}figure{margin:0}img{width:100%;display:block}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}figcaption{padding:.5rem}@media(max-width:600px){.pair{grid-template-columns:1fr}}</style><h1>TGG Night Drive Camera</h1><p>Staged software-rendered World frames at matched road positions. Camera aim and lens match; vertical eye height must be within one reported centimetre. Compare lane visibility and beam falloff visually; candela is emitter intensity, not road illuminance.</p>'+images+'</html>',{flag:'wx'});
  console.log('NIGHT DRIVE CAMERA',JSON.stringify({pairs:records.length,profile,match:'chase + exact aim/horizontal/pose + weather + viewport',reportedVerticalShiftCm:records.map(r=>r.match.reportedVerticalShiftCm),nightHeadlights:records.map(r=>r.night.light),motionMetres:Math.round((start.z-finish.drive.z)*10)/10}));
}finally{await browser.close();}
