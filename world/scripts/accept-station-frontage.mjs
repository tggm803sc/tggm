/** Actual Chester-only normal-input walk from Springsteen sidewalk to passenger rail, then cancel/return. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {passengerWalkPoints} from '../src/world/game/chester-passenger-plaza.js';
const [entry,out,variant='fixed']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const points=passengerWalkPoints(),[start,approach,pad]=points;
const curb={id:'springsteen-transfer-curb',x:-175.65,z:74.4,y:.07};
const street=[-188,-202,-216].map(x=>({id:'springsteen-sidewalk-'+x,x,z:74.4,y:.07}));
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Plaza QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile,JSON.stringify(profileResult));const {profile}=profileResult;
const created=createCareerSave({profile:{...profile,cash:500},now:20});assert.ok(created.save,JSON.stringify(created));
const later=skipMovingDay(created.save,21);assert.ok(later.save,JSON.stringify(later));let save=later.save;
save={...save,settings:{...save.settings,sound:false,reducedMotion:true},world:{...save.world,hour:13,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:curb.x,z:curb.z,y:curb.y,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-chester-plaza';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester transit QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  window.__chesterRailPad=pad;window.__TGG_GEO__=false;
 });
 const external=[],errors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.id);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.()});
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(before.position.x-curb.x,before.position.z-curb.z)<.30,'ordinary QA Continue starts at actual bus transfer curb');
 async function walk(marks){
  return page.evaluate(async targets=>{
   const result=[],s=window.__TGG_WORLD__.session,axes=window.__chesterRailPad.axes;
   try{
    for(const mark of targets){
     const began=performance.now();let maxY=0;
     for(;;){
      const pos=s.debugPose().player,{x,z,y,yaw,orbitYaw}=pos,dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
      maxY=Math.max(maxY,y);
      if(range<.48){axes[0]=axes[1]=0;result.push({id:mark.id,x,z,y,maxY});break;}
      if(performance.now()-began>75000)throw Error('Normal walk stuck near '+mark.id+' · '+x+'/'+z);
      const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
      axes[1]=Math.abs(error)<.42?-Math.min(1,Math.max(.50,range*.55)):0;
      await new Promise(requestAnimationFrame);
     }
    }
    return result;
   }finally{axes[0]=axes[1]=0;}
  },marks);
 }
 const cameras={sidewalk:{x:-180.8,y:5.15,z:79.3,tx:-195,ty:.4,tz:74.4},platform:{x:-237.4,y:6.1,z:66.4,tx:-226.5,ty:1.0,tz:55}};
 const shot=async(name,camera)=>{
   await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),camera);
   const calls=await page.evaluate(async()=>{const s=window.__TGG_WORLD__.session;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return s.debugRenderAudit().calls;});
   assert.ok(calls>0&&calls<4200,'bounded mobile render budget');
   const jpg=await page.screenshot({type:'jpeg',quality:59}),sha=createHash('sha256').update(jpg).digest('hex');
   await writeFile(out+'/'+variant+'-'+name+'.jpg',jpg);
   console.log('TGG_STATION_'+name.toUpperCase()+'_SHA='+sha);const enc=jpg.toString('base64');for(let i=0;i<enc.length;i+=10000)console.log('TGG_STATION_'+name.toUpperCase()+'_CHUNK='+enc.slice(i,i+10000));
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());return {sha,calls,camera};
 };
 const sidewalkShot=await shot('sidewalk',cameras.sidewalk);
 const outbound=await walk([...street,start,approach,pad]);
 assert.equal(outbound.at(-1).id,'chester-boarding-pad');assert.ok(outbound.every(p=>p.maxY<.35));
 await page.getByRole('button',{name:/Board train/i}).waitFor({state:'visible'});
 const platformShot=await shot('platform',cameras.platform);
 await page.evaluate(async()=>{
  const pad=window.__chesterRailPad,s=window.__TGG_WORLD__.session;
  const press=(i,value)=>Object.assign(pad.buttons[i],{pressed:!!value,value,touched:!!value});
  const wait=async(check,limit=15000)=>{const start=performance.now();while(!check()){if(performance.now()-start>limit)throw Error('Chester rail action timeout');await new Promise(requestAnimationFrame);}};
  try{
   press(0,1);await wait(()=>s.passengerRailState()?.ride?.phase==='boarding');
   press(0,0);press(1,1);
   await wait(()=>s.passengerRailState()?.ride?.phase==='exiting'||!s.passengerRailState()?.ride);
   press(1,0);await wait(()=>!s.passengerRailState()?.ride);
   if(s.sceneName!=='neighborhood')throw Error('Rail cancellation left Chester');
  }finally{press(0,0);press(1,0);}
 });
 const returned=await walk([approach,start,...street.slice().reverse(),curb]);
 assert.equal(returned.at(-1).id,'springsteen-transfer-curb');assert.ok(returned.every(p=>p.maxY<.35));
 assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.sceneName),'neighborhood');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),{cash:before.cash,entry:before.entry});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={variant,actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,outbound,returned,originalBoardingPad:pad,boardedAndCancelledInChester:true,regularSaveUntouched:true,cashAndEntryUntouched:true,render:{sidewalk:sidewalkShot,platform:platformShot},externalRequests:external.length,pageErrors:errors.length};
 await writeFile(out+'/chester-passenger-plaza.json',JSON.stringify(receipt,null,2));
 console.log('PASS Chester passenger frontage '+JSON.stringify(receipt));
}finally{await browser.close();}
