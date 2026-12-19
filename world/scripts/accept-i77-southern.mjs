/** Disposable Mobile Low: Exit 65 connector, both southern exits, north return. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { SOUTHERN_I77,SOUTHERN_MOUTH,SOUTHERN_EXITS,SOUTHERN_TURN } from '../src/world/data/i77-southern.js';
import { OLD_RICHBURG_ROAD } from '../src/world/game/old-richburg-road.js';
import { GREAT_FALLS_SC97 } from '../src/world/game/great-falls-sc97.js';
import { exit13Points } from '../src/world/game/exit13-i85.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2]);
assert.equal(url.origin, 'http://' + url.host);
assert.equal(url.hostname, '127.0.0.1');
const profile = createPlayerProfile({avatar:defaultAvatarConfig({name:'Southern I-77 QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed = skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const id = 'family-sedan';
seed.settings = {...seed.settings, sound:false, reducedMotion:true, profile:'mobile-low', displayProfile:'mobile'};
seed.world.hour = 10;
seed.world.entry = {...seed.world.entry,stage:'corridor',vehicleId:id,starterGaragePending:false,movingDay:{...seed.world.entry.movingDay,firstNightClosed:true}};
seed.world.garage = {...seed.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:100,condition:100}]};
const start = {x:28,z:96,heading:Math.PI,y:0};
const staged = withWorldPosition(seed,{version:1,sceneId:'scene-corridor',mode:'foot',player:start,vehicle:null,seatId:null});
const mem = new Map();
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const normal = 'regular-career-south-i77-probe';
const qaKey = 'tgg-world:qa:family-house:saves:v1';
assert.notEqual(qaKey,SAVE_KEY);
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport:{width:760,height:510},hasTouch:true,isMobile:true,
    serviceWorkers:'block', storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:mem.get(SAVE_KEY)}, {name:SAVE_KEY,value:normal},
    ]}]} });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(70000);
  url.hash = 'debug';
  await page.goto(url.href, {waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click({force:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.());
  await page.locator('.w-loadscreen').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity?.status!=='loading');
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.skipCinematic?.();
    if(!s.debugVehicle().inScene) s.debugSetVehicleType('family-sedan');
    s.debugSetVan(x,z,0);
    if(!s.debugEnterVehicle('driver')) throw Error('Could not seat the driver.');
    for(let i=0;i<72;i++) s.debugTick(1/60);
  },start);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const cdp=await page.context().newCDPSession(page);
  const rect=await page.locator('.w-stick').boundingBox();
  assert.ok(rect);
  const cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
  let touching=false;
  async function stick(x,y) {
    if(!x&&!y){
      if(touching)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      touching=false;return;
    }
    await cdp.send('Input.dispatchTouchEvent',{type:touching?'touchMove':'touchStart',
      touchPoints:[{id:1,x:cx+x*rect.width*.38,y:cy+y*rect.width*.38}]});
    touching=true;
  }
  const norm = v=>Math.atan2(Math.sin(v),Math.cos(v));
  const info=()=>page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {scene:s.debugState.sceneId,vehicle:s.debugDriveState()};
  });
  const place=pose=>page.evaluate(p=>window.__TGG_WORLD__.session.debugDrive(p),pose);
  async function follow(points,expectedScene,finishTest,onState){
    let closest=0,maxDeviation=0;
    for(let frame=0;frame<2450;frame++){
      const state=await info();
      if(expectedScene&&state.scene===expectedScene){await stick(0,0);return {...state,maxDeviation};}
      if(!state.vehicle.canDrive) throw Error('Driver was lost '+JSON.stringify(state));
      const p=state.vehicle;
      if(onState)await onState(p);
      let nearest=Infinity;
      for(let k=closest;k<Math.min(points.length,closest+12);k++){
        const d=Math.hypot(points[k].x-p.x,points[k].z-p.z);
        if(d<nearest){nearest=d;closest=k;}
      }
      maxDeviation=Math.max(maxDeviation,nearest);
      if(nearest>3.4)throw Error('Left the connector '+JSON.stringify({state,nearest,closest}));
      if(finishTest?.(p)){await stick(0,0);return {...state,maxDeviation};}
      const tight=state.scene===SOUTHERN_I77&&(p.x>103||p.z<30);
      const t=points[Math.min(points.length-1,closest+Math.round((tight?1.15:2)+Math.abs(p.speed)*.40))];
      const error=norm(Math.atan2(t.x-p.x,t.z-p.z)-p.heading);
      const limit=tight?.85:.64, pace=tight?4.45:10.1;
      const pedal=p.speed<pace?-.72:tight&&p.speed>pace+.75?.46:0;
      await stick(-Math.max(-limit,Math.min(limit,error*(tight?2.2:1.75))),pedal);
      await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;for(let n=0;n<8;n++)s.debugTick(1/60);});
    }
    throw Error('Connector drive timed out: '+JSON.stringify(await info()));
  }
  await place({...start,speed:4.5});
  const out=await follow(exit13Points(SOUTHERN_MOUTH),SOUTHERN_I77);
  assert.ok(out.vehicle.seated&&out.vehicle.z>410,JSON.stringify(out));
  await page.evaluate(()=>window.__TGG_WORLD__.session.setTimeOfDay('day'));
  const visited=new Set();const [a,b]=SOUTHERN_EXITS;
  const [fork]=GREAT_FALLS_SC97.route;
  assert.deepEqual(fork,b.local[1]);
  const route=[{x:28,z:414},{x:28,z:368},...a.leave,...OLD_RICHBURG_ROAD.out.slice(1),...OLD_RICHBURG_ROAD.local.slice(1),...OLD_RICHBURG_ROAD.back.slice(1),...a.rejoin.slice(1),
    {x:28,z:186},...b.leave,...GREAT_FALLS_SC97.route,...b.rejoin,...SOUTHERN_TURN,
    {x:5,z:49},{x:5,z:112},{x:5,z:215},{x:5,z:317},{x:5,z:412}];
  let arrival=null,richburg=null,richburgReturn=false;const crossed=new Set();
  const back=await follow(exit13Points(route),'scene-corridor',null,async p=>{
    if(!richburg&&p.x>207&&p.x<219&&Math.abs(p.z-274)<2.6){
      richburg=p;
      if(process.argv[6]){
        const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
        assert.ok(frame.startsWith('data:image/png;base64,'));
        await writeFile(process.argv[6],Buffer.from(frame.split(',')[1],'base64'));
      }
    }
    if(richburg&&p.x>147&&p.x<195&&Math.abs(p.z-248)<2.6)richburgReturn=true;
    if(p.x>95&&p.z>243&&p.z<277)visited.add(62);
    if(p.x>95&&p.z>85&&p.z<126)visited.add(55);
    if(p.x>=173&&p.x<=184&&Math.abs(p.z-121)<2.8&&!crossed.has('outbound')){
      crossed.add('outbound');
      if(process.argv[5]){
        const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
        assert.ok(frame.startsWith('data:image/png;base64,'));
        await writeFile(process.argv[5],Buffer.from(frame.split(',')[1],'base64'));
      }
    }
    if(p.x>=173&&p.x<=184&&Math.abs(p.z-84)<2.8)crossed.add('return');
    if(!arrival&&p.x>235&&p.z>108&&p.z<114){
      arrival=p;
      if(process.argv[4]){
        const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
        assert.ok(frame.startsWith('data:image/png;base64,'));
        await writeFile(process.argv[4],Buffer.from(frame.split(',')[1],'base64'));
      }
    }
  });
  assert.ok(richburg&&richburgReturn,'Exit 62 drive reached Richburg and returned by its signed feeder');
  assert.deepEqual([...visited],[62,55]);
  assert.deepEqual([...crossed],['outbound','return']);
  assert.ok(arrival,'touch route reached Great Falls before rejoining I-77');
  // The first observed frame can include residual forward input after the
  // scene transfer. Require the same merge lane and only a few meters of roll.
  assert.ok(back.vehicle.seated&&Math.abs(back.vehicle.x-2.6)<.30&&
    Math.abs(norm(back.vehicle.heading))<.20&&back.vehicle.z>=17&&back.vehicle.z<24,JSON.stringify(back));
  const merge=await follow(exit13Points([{x:2.6,z:18},{x:2.6,z:83},{x:2.6,z:100}]),null,p=>p.z>=88);
  if(process.argv[3]) {
    const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    await writeFile(process.argv[3],Buffer.from(frame.split(',')[1],'base64'));
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),normal);
  assert.deepEqual(errors,[]);
  console.log('SOUTHERN_I77_PASSED',JSON.stringify({out,back,merge,richburg,richburgReturn,arrival,crossed:[...crossed],visited:[...visited],regularSaveUntouched:true}));
} finally { await browser.close(); }
