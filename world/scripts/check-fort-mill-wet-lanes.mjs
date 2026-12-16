import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { PerspectiveCamera, Vector3 } from 'three';
import { corridorMarkings } from '../src/world/game/corridor-scene.js';

const [url,out]=process.argv.slice(2),u=new URL(url);
assert.ok(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/world.html'&&out&&!u.search&&!u.hash&&!u.username&&!u.password);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:820},serviceWorkers:'block',reducedMotion:'reduce'});
  await page.context().route('**/*',r=>new URL(r.request().url()).origin===u.origin?r.continue():r.abort());
  page.setDefaultTimeout(70000);
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  const click=name=>page.getByRole('button',{name}).first().click();
  const next=()=>click(/^continue$/i);
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Fort Mill Weather QA');
  await next();await page.locator('.w-card-choice').first().click();await next();await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();await next();await click(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Cargo Van'}).first().click();
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session);
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) await skip.click();
  const fixture=await page.evaluate(()=>{
    const {save,session}=window.__TGG_WORLD__;
    delete save.world.entry.starterGaragePending;
    session.syncSave(save);
    session.applyProfile('pc');
    session.setJourney('charlotte');
    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
    // Northbound Fort Mill, away from Richburg/Exit 78; no driving or live data.
    session.debugDrive({x:10.6,z:806,speed:0,heading:0});
    session.debugSetVehicleCamera('hood');
    const hour=15;
    let clear,storm;
    for(let day=1;day<=45&&(!clear||!storm);day++){
      session.debugSetDay(day);session.debugSetHour(hour);
      const w=session.debugState.weather;
      if(!clear&&w.rain===0&&w.wetness<=.16)clear=day;
      if(!storm&&w.rain>=.8&&w.wetness>=.65)storm=day;
    }
    return {hour,clear,storm};
  });
  assert.ok(fixture.clear&&fixture.storm,JSON.stringify(fixture));
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const hood=await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    session.debugSetVehicleCamera('hood');
    const f=session.debugVehicleCameraFrame();
    return {x:f.camera.x,y:f.camera.y,z:f.camera.z,tx:f.target.x,ty:f.target.y,tz:f.target.z};
  });
  const shots=[];
  const capture=async ({label,day,effects,count,stockRain})=>{
    await page.evaluate(({day,hour,effects,pose})=>{
      const s=window.__TGG_WORLD__.session;
      s.debugSetDay(day);s.debugSetHour(hour);s.setWeatherFx(effects);s.debugObserve(pose);
    },{day,effects,hour:fixture.hour,pose:hood});
    await page.waitForFunction(on=>{
      const w=window.__TGG_WORLD__.session.debugState.weather;
      return on?w.visible&&w.drops>0:!w.visible&&w.drops===0;
    },stockRain,{timeout:18000});
    for(let i=0;i<count;i++){
      await page.evaluate(()=>new Promise(resolve=>{
        let frames=0;const next=()=>++frames===5?resolve():requestAnimationFrame(next);requestAnimationFrame(next);
      }));
      // Re-check the settled weather state after the render frames. Do not
      // advance the hour during capture: doing so can record a transient clear
      // frame before the stock rain particles become visible.
      await page.waitForFunction(on=>{
        const w=window.__TGG_WORLD__.session.debugState.weather;
        return on?w.visible&&w.drops>0:!w.visible&&w.drops===0;
      },stockRain,{timeout:18000});
      const f=await page.evaluate(({pose})=>{
        const s=window.__TGG_WORLD__.session;
        const observed=s.debugObserve(pose);
        const t=s.debugState,d=s.debugVehicleCameraFrame();
        return {png:s.captureFrame(),scene:t.sceneId,driver:s.debugDriveState(),camera:d,day:t.day,hour:t.hour,
          weather:t.weather,lighting:t.timeOfDay,headlight:t.van.headlight,observed,profile:s.graphics().profile,ms:Math.round(performance.now())};
      },{pose:hood});
      const {png,...record}=f;
      assert.match(png??'',/^data:image\/png;base64,/u);
      const bytes=Buffer.from(png.split(',')[1],'base64');
      const name=label+(count>1?'-'+(i+1):'');
      await writeFile(join(out,name+'.png'),bytes);
      const shot={name,...record,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
      shots.push(shot);
      console.log('Q017 frame',JSON.stringify(shot));
    }
  };
  await capture({label:'01-clear-effects-on',day:fixture.clear,effects:true,count:1,stockRain:false});
  await capture({label:'02-storm-effects-off',day:fixture.storm,effects:false,count:1,stockRain:false});
  await capture({label:'03-storm-wet-with-rain',day:fixture.storm,effects:true,count:5,stockRain:true});
  const [dry,control,...rain]=shots;
  for(const f of shots){
    assert.equal(f.scene,'scene-corridor');
    assert.equal(f.hour,fixture.hour);
    assert.equal(f.camera.mode,'hood');
    assert.equal(f.profile,'pc');
    assert.equal(f.driver.speed,0);
    assert.deepEqual(f.camera.van,dry.camera.van);
    assert.deepEqual(f.observed,dry.observed);
    assert.deepEqual(f.camera.camera,dry.camera.camera);
    assert.equal(f.camera.fov,dry.camera.fov);
    assert.equal(f.camera.near,dry.camera.near);
    assert.equal(f.headlight,dry.headlight);
    assert.equal(f.width,dry.width);
    assert.equal(f.height,dry.height);
  }
  assert.equal(dry.weather.rain,0);
  assert.ok(control.weather.roadRoughness > .80 && control.weather.drops===0);
  assert.ok(rain.every(x=>x.day===control.day && x.weather.rain===control.weather.rain && x.weather.wetness===control.weather.wetness
    && x.weather.rain>=.8 && x.weather.wetness>=.65 && x.weather.visible && x.weather.drops>0
    && x.weather.roadRoughness<control.weather.roadRoughness-.25));
  // Derive diagnostic transects from live marking geometry. These coordinates
  // are review aids only. Paint contrast and motion require the native pixels.
  const proj=new PerspectiveCamera(dry.camera.fov,dry.width/dry.height,dry.camera.near,500);
  proj.position.set(hood.x,hood.y,hood.z);proj.lookAt(hood.tx,hood.ty,hood.tz);proj.updateMatrixWorld(true);
  const pixel=(x,y,z)=>{
    const p=new Vector3(x,y,z).project(proj);
    return {x,y,z,px:(p.x+1)*dry.width/2,py:(1-p.y)*dry.height/2};
  };
  const marks=corridorMarkings(), stripes=[];
  for(const [kind,x] of [['i77-north-edge-yellow',13.34],['i77-north-lane-dash',8.6],['i77-north-edge-white',.66]]){
    for(const z of kind.includes('dash')?[817.3,828.3,839.3]:[816,825,835]){
      const mark=marks.find(m=>m.kind===kind&&Math.abs(m.from.x-x)<.002&&m.from.z<z&&m.to.z>z);
      assert.ok(mark,JSON.stringify({kind,x,z}));
      stripes.push({kind,z,paint:pixel(x,.1015,z),asphalt:[pixel(x-.27,.07,z),pixel(x+.27,.07,z)]});
    }
  }
  const edgeTransects=[812,818,824,832,837].map(z=>({
    z,samples:Array.from({length:27},(_,i)=>{
      const x=Number((13.00+.07*i).toFixed(2));
      const y=x>=13.8?.12:x>13.6?-.02:.07;
      return pixel(x,y,z);
    })
  }));
  await writeFile(join(out,'receipt.json'),JSON.stringify({
    fixture:'Northbound Fort Mill straightaway hood at z806; fixed stock camera, no steering, identical 15:00; no edits to lights, stock rain or road.',
    limitations:['Storm effects off is same forecast/ambient but also disables wet material. Compare varying wet-on samples to separate mobile precipitation from fixed markings and pavement.',
      'The rendered scene uses a stock PC profile in hosted Chromium, not a physical display or an accessibility certification.'],
    browser:browser.version(),shots,stripes,edgeTransects
  },null,2));
}finally{await browser.close();}
