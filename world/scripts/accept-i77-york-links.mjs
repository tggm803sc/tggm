/** Disposable Mobile Low: the Dave Lyle and Fort Mill signed loops. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { YORK_I77_EXITS } from '../src/world/data/i77-york-links.js';
import { exit13Points } from '../src/world/game/exit13-i85.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2]);
assert.equal(url.origin, 'http://' + url.host);
assert.equal(url.hostname, '127.0.0.1');
const profile = createPlayerProfile({avatar:defaultAvatarConfig({name:'York County I-77 QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed = skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const id = 'family-sedan';
seed.settings = {...seed.settings, sound:false, reducedMotion:true, profile:'mobile-low', displayProfile:'mobile'};
seed.world.hour = 10;
seed.world.entry = {...seed.world.entry,stage:'corridor',vehicleId:id,starterGaragePending:false,movingDay:{...seed.world.entry.movingDay,firstNightClosed:true}};
seed.world.garage = {...seed.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:100,condition:100}]};
const start = {x:2.6,z:383,heading:0,y:0};
const staged = withWorldPosition(seed,{version:1,sceneId:'scene-corridor',mode:'foot',player:start,vehicle:null,seatId:null});
const mem = new Map();
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const normal = 'regular-career-york-probe';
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
  async function follow(points,expectedScene,finishTest,see){
    let closest=0,maxDeviation=0;
    for(let frame=0;frame<850;frame++){
      const state=await info();
      if(expectedScene&&state.scene===expectedScene){await stick(0,0);return {...state,maxDeviation};}
      if(!state.vehicle.canDrive) throw Error('Driver was lost '+JSON.stringify(state));
      const p=state.vehicle;
      see?.(p);
      let nearest=Infinity;
      for(let k=closest;k<Math.min(points.length,closest+12);k++){
        const d=Math.hypot(points[k].x-p.x,points[k].z-p.z);
        if(d<nearest){nearest=d;closest=k;}
      }
      maxDeviation=Math.max(maxDeviation,nearest);
      if(nearest>3.4)throw Error('Left the connector '+JSON.stringify({state,nearest,closest}));
      if(finishTest?.(p)){await stick(0,0);return {...state,maxDeviation};}
      const tight=p.x< -68||p.x>90;
      const t=points[Math.min(points.length-1,closest+Math.round((tight?1.15:2)+Math.abs(p.speed)*.40))];
      const error=norm(Math.atan2(t.x-p.x,t.z-p.z)-p.heading);
      const limit=tight?.85:.64, pace=tight?3.8:7.8;
      const pedal=p.speed<pace?-.72:tight&&p.speed>pace+.75?.46:0;
      await stick(-Math.max(-limit,Math.min(limit,error*(tight?2.2:1.75))),pedal);
      await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;for(let n=0;n<8;n++)s.debugTick(1/60);});
    }
    throw Error('Connector drive timed out: '+JSON.stringify(await info()));
  }
  const loops=[];
  for(const e of YORK_I77_EXITS) {
    const start=e.depart[0]; const seen=new Set();
    await place({...start,heading:e.direction,speed:4.5});
    await page.evaluate(()=>window.__TGG_WORLD__.session.setTimeOfDay('day'));
    const goal=e.rejoin.at(-1);
    const direction=e.direction===0?1:-1;
    const curve=exit13Points([...e.depart,...e.local.slice(1),...e.rejoin.slice(1),
      {x:goal.x,z:goal.z+12*direction}]); 
    const done=await follow(curve,null,p=>direction*(p.z-goal.z)>=0&&Math.abs(p.x-goal.x)<1.6&&Math.abs(norm(p.heading-e.direction))<.38,p=>{
      if(e.id==='dave-lyle'&&p.x< -76)seen.add(e.id);
      if(e.id==='fort-mill'&&p.x>98)seen.add(e.id);
    });
    assert.equal(done.scene,'scene-corridor');assert.ok(done.vehicle.seated);
    assert.ok(seen.has(e.id),JSON.stringify(done));
    if(process.argv[3]){
      const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
      await writeFile(process.argv[3].replace(/\.png$/,'-'+e.id+'.png'),Buffer.from(frame.split(',')[1],'base64'));
    }
    loops.push({id:e.id,...done});
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),normal);
  assert.deepEqual(errors,[]);
  console.log('I77_YORK_EXITS_PASSED',JSON.stringify({loops,regularSaveUntouched:true}));
} finally { await browser.close(); }
