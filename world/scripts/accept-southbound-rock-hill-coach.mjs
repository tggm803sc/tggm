import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,readSaveSlots,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {ROCK_RETURN_ARRIVAL as ROCK,ROCK_RETURN_CHARLOTTE as CLT,ROCK_RETURN_HOLD as HOLD} from '../src/world/game/rock-hill-return-frontage.js';

const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','disposable QA only');
await mkdir(out,{recursive:true});
const key='tgg-world:qa:family-house:saves:v1',sentinel='normal-career-southbound-coach-untouched';
const {save}=createCareerSave({profile:{id:'rock-hill-return-qa',name:'Jordan QA',cash:35,careerId:'producer'}});
const scoped={...save,settings:{...save.settings,displayProfile:'mobile',sound:false,reducedMotion:true},
  world:{...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const original={version:1,sceneId:CLT.scene,mode:'foot', player:{...CLT.curb,y:0},
  vehicle:{id:'family-sedan',x:10.5,z:24,heading:Math.PI/2},seatId:null};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(scoped,original),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:712,height:414},deviceScaleFactor:1,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:key,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  window.__TGG_GEO__=false;
  window.coachButtons=[];
  Object.defineProperty(navigator,'getGamepads',{value:()=>[{id:'QA Xbox',index:0,connected:true,mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:window.coachButtons.includes(i),value:window.coachButtons.includes(i)?1:0})),
  }]});
});
await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
const wait=(fn,arg=null)=>page.waitForFunction(fn,arg,{polling:120,timeout:90000});
const sample=()=>page.evaluate(()=>{
  const s=window.__TGG_WORLD__?.session;
  return s&&{ride:s.debugExpressCoach(),position:s.debugPose(),body:s.debugBody(),resume:s.worldPosition(),
    status:document.querySelector('.w-local-bus-status__stop')?.textContent,profile:s.graphics().profile};
});
const tap=buttons=>page.evaluate(row=>{
  const s=window.__TGG_WORLD__.session;
  window.coachButtons=row;s.debugTick(.035);
  window.coachButtons=[];s.debugTick(.035);
},buttons);
const shot=async name=>{
  const src=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(src?.startsWith('data:image/png;base64,'));
  const png=Buffer.from(src.split(',')[1],'base64');
  assert.ok(png.length>6500);
  await writeFile(out+'/'+name+'.png',png);
};

try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-apartments');
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(14);});
  await wait(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Board Southbound Coach'));
  const stood=await sample();
  assert.ok(Math.hypot(stood.resume.player.x-CLT.curb.x,stood.resume.player.z-CLT.curb.z)<.3);
  await shot('721-east-staged-coach');
  await tap([2]);
  await wait(()=>window.__TGG_WORLD__?.session?.debugExpressCoach()?.phase==='driveway');
  const boarded=await sample();
  assert.equal(boarded.ride.direction,'southbound');
  assert.equal(boarded.body.visible,false);
  assert.equal(boarded.profile,'mobile-low');
  await wait(x=>(window.__TGG_WORLD__?.session?.debugExpressCoach()?.pose?.x||0)<x-2,boarded.ride.pose.x);
  await tap([1]);
  assert.equal((await sample()).ride.stopQueued,true);
  const seam=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;let lastApartmentX=0;
    for(let i=0;i<450;i++){
      const ride=s.debugExpressCoach();
      if(!ride||ride.scene==='scene-corridor')return {ride,lastApartmentX};
      lastApartmentX=ride.pose.x;s.debugTick(.1);
    }
    return {stalled:s.debugExpressCoach(),lastApartmentX};
  });
  assert.equal(seam.ride?.phase,'to-pocket',JSON.stringify(seam));
  assert.ok(seam.lastApartmentX<-26.5&&seam.lastApartmentX>=-27.12);
  assert.equal(seam.ride.pose.x,25.4);
  assert.equal(seam.ride.pose.z,890);
  assert.equal(seam.ride.seat,boarded.ride.seat);
  assert.equal(seam.ride.visiblePlayer,false);
  assert.equal(seam.ride.hasPersonalCar,false);
  await shot('same-seat-southbound-i77');
  console.log('X boarded at 721 East; B queued stop; physical west gate carried same seat to I-77.');

  const waited=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<450;i++){
      const ride=s.debugExpressCoach();
      if(!ride||ride.phase==='wait-cross'&&ride.signal)return ride;
      s.debugTick(.1);
    }
    return s.debugExpressCoach();
  });
  assert.equal(waited?.phase,'wait-cross',JSON.stringify(waited));
  assert.equal(waited.signal,true);
  assert.ok(Math.hypot(waited.pose.x-HOLD.x,waited.pose.z-HOLD.z)<.05);
  assert.equal(waited.speed,0);
  await shot('yielding-in-median-pocket');
  console.log('Coach physically waited in the paved pocket with the northbound signal red.');

  const finished=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;let crossed=false;
    for(let i=0;i<1800;i++){
      const r=s.debugExpressCoach();
      if(!r)return {crossed,done:true};
      if(r.phase==='crossing'&&r.signal)crossed=true;
      s.debugTick(.1);
    }
    return {crossed,stalled:s.debugExpressCoach()};
  });
  assert.deepEqual(finished,{crossed:true,done:true});
  const arrived=await sample();
  assert.equal(arrived.position.scene,ROCK.scene);
  assert.equal(arrived.ride,null);
  assert.equal(arrived.body.visible,true);
  assert.equal(arrived.resume.vehicle,null);
  assert.ok(Math.hypot(arrived.resume.player.x-ROCK.curb.x,arrived.resume.player.z-ROCK.curb.z)<.15);
  await shot('rock-hill-old-town-sidewalk');
  const raw=await page.evaluate(k=>localStorage.getItem(k),key);
  const slot=readSaveSlots({getItem:k=>k===SAVE_KEY?raw:null}).saves[0];
  assert.equal(slot.world.position.sceneId,ROCK.scene);
  assert.equal(slot.world.position.vehicle,null);
  assert.equal(slot.profile.cash,35);

  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-corridor');
  const resumed=await sample();
  assert.equal(resumed.resume.vehicle,null);
  assert.ok(Math.hypot(resumed.resume.player.x-ROCK.curb.x,resumed.resume.player.z-ROCK.curb.z)<.15);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({boarded,seam,waited,finished,arrived,resumed,errors,regularSaveUntouched:true},null,2));
  console.log('PASS 721 East → southbound I-77 turnout → Rock Hill Old Town → Reload / Continue');
}catch(error){
  console.error(await sample().catch(()=>null),errors);
  throw error;
}finally{await browser.close();}
