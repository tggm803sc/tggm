import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,readSaveSlots,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { EXPRESS_ROCK_HILL as ROCK, EXPRESS_CHARLOTTE as CLT } from '../src/world/game/carolinas-express-road.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','run a disposable QA build on loopback');
await mkdir(out,{recursive:true});
const sentinel='ordinary-career-unchanged-by-coach-qa';
const key='tgg-world:qa:family-house:saves:v1';
const {save}=createCareerSave({profile:{id:'northbound-coach-qa',name:'Jordan QA',cash:30,careerId:'producer'}});
const scoped={...save,settings:{...save.settings,displayProfile:'mobile',sound:false,reducedMotion:true},
  world:{...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const pickup={version:1,sceneId:ROCK.scene,mode:'foot',
  player:{...ROCK.curb,y:.06,heading:0},vehicle:{id:'family-sedan',x:2.6,z:9,heading:0},seatId:null};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(scoped,pickup),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:712,height:414}, deviceScaleFactor:1,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:key,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await page.addInitScript(()=>{
  window.__TGG_GEO__=false;
  window.coachPad=[];
  window.coachLook=0;
  Object.defineProperty(navigator,'getGamepads',{value:()=>[{id:'Test Xbox',index:0,connected:true,mapping:'standard',
    axes:[0,0,window.coachLook,0],
    buttons:Array.from({length:17},(_,i)=>({pressed:window.coachPad.includes(i),value:window.coachPad.includes(i)?1:0})),
  }]});
});
await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
const wait=(fn,arg=null)=>page.waitForFunction(fn,arg,{polling:110,timeout:90000});
const snap=()=>page.evaluate(()=>{
  const s=window.__TGG_WORLD__?.session;
  return s&&{coach:s.debugExpressCoach(),world:s.debugPose(),resume:s.worldPosition(),profile:s.graphics().profile,
    overlay:document.querySelector('.w-local-bus-status__stop')?.textContent,body:s.debugBody()};
});
const press=buttons=>page.evaluate(row=>{
  const s=window.__TGG_WORLD__.session;
  window.coachPad=row;s.debugTick(.035);
  window.coachPad=[];s.debugTick(.035);
},buttons);
const shot=async name=>{
  const bytes=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(bytes?.startsWith('data:image/png;base64,'));
  const png=Buffer.from(bytes.split(',')[1],'base64');
  assert.ok(png.length>7000);
  await writeFile(out+'/'+name+'.png',png);
};

try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-corridor');
  await page.evaluate(c=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(14);
    s.debugTeleport(c.x,c.z,0);
  },ROCK.curb);
  await wait(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Northbound coach'));
  console.log('Rock Hill actual curb is ready to dispatch');
  await press([4,2]);
  await wait(()=>window.__TGG_WORLD__?.session?.debugExpressCoach()?.phase==='corridor');
  const aboard=await snap();
  assert.equal(aboard.body.visible,false);
  assert.equal(aboard.profile,'mobile-low');
  assert.equal(aboard.resume.sceneId,ROCK.scene);
  assert.ok(aboard.resume.vehicle);
  await wait(z=>(window.__TGG_WORLD__?.session?.debugExpressCoach()?.pose?.z||0)>z+2,aboard.coach.pose.z);
  await press([1]);
  assert.equal((await snap()).coach.stopQueued,true);
  await page.evaluate(()=>{window.coachLook=.72;});
  await page.waitForTimeout(400);
  await page.evaluate(()=>{window.coachLook=0;});
  await shot('coach-moving-on-i77');
  console.log('Rendered moving cabin; Xbox B queued the Charlotte curb');

  const seam=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;let lastCorridorZ=0;
    for(let i=0;i<1350;i++){
      const coach=s.debugExpressCoach();
      if(!coach||coach.phase==='approach')return {coach,lastCorridorZ};
      if(coach.scene==='scene-corridor')lastCorridorZ=coach.pose.z;
      s.debugTick(.1);
    }
    return {stalled:s.debugExpressCoach(),lastCorridorZ};
  });
  assert.equal(seam.coach?.phase,'approach',JSON.stringify(seam));
  assert.equal(seam.coach.scene,CLT.scene);
  assert.ok(seam.lastCorridorZ>906&&seam.lastCorridorZ<908);
  assert.equal(seam.coach.pose.x,CLT.entry.x);
  assert.equal(seam.coach.seat,aboard.coach.seat);
  assert.equal(seam.coach.visiblePlayer,false);
  assert.equal(seam.coach.hasPersonalCar,false);
  assert.equal(seam.coach.stopQueued,true);
  await shot('same-seat-on-721-east-driveway');
  console.log('Reached the authored road gate; same interior seat at Charlotte driveway before disembarking');

  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<240&&s.debugExpressCoach();i++)s.debugTick(.1);
  });
  const curb=await snap();
  assert.equal(curb.coach,null);
  assert.equal(curb.world.scene,CLT.scene);
  assert.equal(curb.body.visible,true);
  assert.equal(curb.resume.vehicle,null);
  assert.ok(Math.hypot(curb.resume.player.x-CLT.curb.x,curb.resume.player.z-CLT.curb.z)<.4);
  const raw=await page.evaluate(k=>localStorage.getItem(k),key);
  const slot=readSaveSlots({getItem:k=>k===SAVE_KEY?raw:null}).saves[0];
  assert.equal(slot.world.position.sceneId,CLT.scene);
  assert.equal(slot.world.position.vehicle,null);
  assert.equal(slot.profile.cash,30);
  await shot('charlotte-terminal-curb');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-apartments');
  const continued=await snap();
  assert.equal(continued.coach,null);
  assert.equal(continued.resume.vehicle,null);
  assert.ok(Math.hypot(continued.resume.player.x-CLT.curb.x,continued.resume.player.z-CLT.curb.z)<.4);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({aboard,seam,curb,continued,errors,regularSaveUntouched:true},null,2));
  console.log('PASS Rock Hill → actual I-77 seam → 721 East curb → Reload / Continue');
} catch(error){
  console.error(await snap().catch(()=>null),errors);
  throw error;
} finally {
  await browser.close();
}
