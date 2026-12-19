/** Disposable Mobile Low crossing proof: drive both approaches, then capture the river. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2]);
assert.equal(url.origin, 'http://' + url.host);
assert.equal(url.hostname, '127.0.0.1');
const profile = createPlayerProfile({avatar:defaultAvatarConfig({name:'Catawba Route QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed = skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const id = 'family-sedan';
seed.settings = {...seed.settings, sound:false, reducedMotion:true, profile:'mobile-low', displayProfile:'mobile'};
seed.world.hour = 10;
seed.world.entry = {...seed.world.entry,stage:'corridor',vehicleId:id,starterGaragePending:false};
seed.world.garage = {...seed.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:100,condition:100}]};
const start = {x:2.6,z:656,heading:0,y:0};
const staged = withWorldPosition(seed,{version:1,sceneId:'scene-corridor',mode:'foot',player:start,vehicle:null,seatId:null});
const mem = new Map();
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const normal = 'regular-career-catawba-probe';
const qaKey = 'tgg-world:qa:family-house:saves:v1';
assert.notEqual(qaKey,SAVE_KEY);
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport:{width:920,height:530}, hasTouch:false,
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
  const directions = [
    {x:2.6,z:657,heading:0,allowedZ:z=>z>691,label:'northbound'},
    {x:29.4,z:702,heading:Math.PI,allowedZ:z=>z<667,label:'southbound'},
  ];
  const crossings=[];
  for(const {x,z,heading,allowedZ,label} of directions){
    await page.keyboard.down('w');
    try {
      const result=await page.evaluate(({x,z,heading})=>{
        const s=window.__TGG_WORLD__.session;
        if(s.debugDrive({x,z,heading,speed:10})?.scene!=='scene-corridor') throw Error('Crossing scene missing');
        const samples=[];
        for(let interval=0;interval<15;interval++){
          for(let tick=0;tick<12;tick++) s.debugTick(1/60);
          samples.push(s.debugDriveState());
        }
        return samples;
      },{x,z,heading});
      const last=result.at(-1);
      const deviation=Math.max(...result.map(o=>Math.abs(o.x-x)));
      assert.ok(allowedZ(last.z)&&deviation<0.2,JSON.stringify({label,last,deviation}));
      crossings.push({label,last,deviation});
    } finally { await page.keyboard.up('w'); }
  }
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.debugSetHour(13);s.setTimeOfDay('day');
    s.debugObserve({x:-18,y:7,z:698,tx:18,ty:-1.2,tz:676});
  });
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  if(process.argv[3])await writeFile(process.argv[3],Buffer.from(frame.split(',')[1],'base64'));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),normal);
  assert.deepEqual(errors,[]);
  console.log('CATAWBA_CROSSING_PASSED',JSON.stringify({crossings,regularSaveUntouched:true}));
} finally { await browser.close(); }
