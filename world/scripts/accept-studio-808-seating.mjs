// Test-only route planner: read collision boxes and emit feet-safe waypoint
// segments. The live player is moved only through ordinary controller input.
function seatRoute(from, goal, colliders, bounds, radius=.48) {
  const step=.25;
  const clear=(a,b)=>furniturePathClear(a,b,colliders,{radius});
  if(clear(from,goal))return [goal];
  const nodes=new Map(),q=[];
  const safe=p=>p.x>=bounds.minX&&p.x<=bounds.maxX&&p.z>=bounds.minZ&&p.z<=bounds.maxZ&&!blockedByCapsule(colliders,p.x,p.z,0,{radius,height:1.78});
  const put=(ix,iz,parent)=>{const key=ix+','+iz,p={x:ix*step,z:iz*step};if(nodes.has(key)||!safe(p)||!clear(parent?.p||from,p)) return;const node={ix,iz,p,parent};nodes.set(key,node);q.push(node);};
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)put(Math.round(from.x/step)+dx,Math.round(from.z/step)+dz,null);
  for(let i=0;i<q.length;i++){
    const n=q[i];
    if(clear(n.p,goal)){
      const path=[goal];let k=n;while(k){path.unshift(k.p);k=k.parent}
      const simplified=[];let current=from;
      while(path.length){let j=path.length-1;while(j>0&&!clear(current,path[j]))j--;if(!clear(current,path[j]))throw Error('Unclear route segment');current=path[j];simplified.push(current);path.splice(0,j+1);}
      return simplified;
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])put(n.ix+dx,n.iz+dz,n);
  }
  throw Error('No clear Studio 808 walking route to '+JSON.stringify(goal));
}

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { venueById } from '../src/world/venues.js';
import { advanceMindset, studioInviteDoorActive } from '../src/world/digital-mindset.js';
import { furniturePathClear } from '../src/world/game/furniture-seating.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';

const [entry,out] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='ordinary career store must stay byte-identical';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Studio Seating QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market','m6-01-airport-freight'];
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
save.world.story={...save.world.story,flags:{...save.world.story?.flags,'signature-own':true}};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:false,sound:false};
const door=venueById('studio-808').entrance;
// The Maya invitation is a supported story appointment that takes priority over
// optional jobs or nearby NPCs. Seed its legitimate accepted state in the
// disposable career, never in an ordinary saved career.
const invited=advanceMindset(save,{action:'accept'},{inChester:true,onFoot:true,inMission:false},22);
assert.ok(studioInviteDoorActive(invited,{venueId:'studio-808',onFoot:true,inMission:false}));
const fixture=withWorldPosition(invited,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:door.x,z:door.z+1.4,y:0,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(), storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
assert.ok(writeSave(fixture,storage).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',
    reducedMotion:'no-preference',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Studio Seating QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__mayaPad=pad;
  });
  const errors=[],outside=[];
  await context.route('**/*',route=>{
    const address=new URL(route.request().url());
    if(address.origin===url.origin)return route.continue();
    outside.push(address.origin);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(65_000);
  const prompt=page.locator('.w-prompt:not(.hidden)');
  async function resume() {
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  const path=[],results=[];
  const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  async function walk(x,z){
    const result=await page.evaluate(async({x:tx,z:tz})=>{
      const s=window.__TGG_WORLD__.session,axes=window.__mayaPad.axes,start=performance.now();
      try{
        for(;;){
          const {x,z,y,yaw,orbitYaw}=s.debugPose().player,dx=tx-x,dz=tz-z,range=Math.hypot(dx,dz);
          if(range<.13){axes[0]=axes[1]=0;return {x,y,z};}
          if(performance.now()-start>75000)throw Error('Normal Studio seating walk stuck at '+x+'/'+z+' target '+tx+'/'+tz);
          const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
          axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
          axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.27,range*.55)):0;
          await new Promise(requestAnimationFrame);
        }
      }finally{axes[0]=axes[1]=0;}
    },{x,z});path.push(result);
    await page.waitForTimeout(250);
  }
  async function padUntil(index,predicate,arg){
    await page.evaluate(index=>Object.assign(window.__mayaPad.buttons[index],{pressed:true,value:1,touched:true}),index);
    try{await page.waitForFunction(predicate,arg,{timeout:20000});}
    finally{await page.evaluate(index=>Object.assign(window.__mayaPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
    await page.waitForTimeout(450);
  }
  async function moveTo(goal){
    const start=(await pose()).player;
    const colliders=await page.evaluate(()=>window.__TGG_WORLD__.session.debugColliders);
    const route=seatRoute(start,goal,colliders,{minX:-11.8,maxX:11.8,minZ:-7.8,maxZ:7.8});
    for(const p of route)await walk(p.x,p.z);
  }
  try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  assert.equal((await pose()).scene,'scene-district');
  console.log('Exterior entry state '+JSON.stringify(await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),prompt:document.querySelector('.w-prompt-label')?.textContent,invite:window.__TGG_WORLD__.save.world.musicMissions?.['digital-mindset']}))));
  await prompt.getByText(/enter Studio 808 · Digital Mindset/i).waitFor();
  await padUntil(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-venue-studio-808');
  console.log('Entered ordinary Studio 808 venue through its actual exterior entrance');
  const before=await read();
  for(const seat of [
    {id:'studio-808-main-1',label:'wraparound couch',approach:{x:8.6,z:3.25},anchor:{x:8.6,z:4.32}},
    {id:'studio-808-rear-1',label:'rear couch',approach:{x:-2.845,z:6.05},anchor:{x:-2.845,z:7.12}},
  ]){
    await moveTo(seat.approach);
    await prompt.getByText(new RegExp('sit on the '+seat.label,'i')).waitFor();
    await page.screenshot({path:out+'/'+seat.id+'-standing.png'});
    await padUntil(2,()=>Boolean(window.__TGG_WORLD__.session.debugSeating().player));
    await page.waitForFunction(id=>{
      const state=window.__TGG_WORLD__.session.debugSeating().player;
      return state?.seat===id&&state.phase==='seated';
    },seat.id,{timeout:15000});
    const seated=await page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating().player);
    assert.ok(Math.hypot(seated.body[0]-seat.anchor.x,seated.body[2]-seat.anchor.z)<.15,'rendered seated body reaches anchor');
    await page.screenshot({path:out+'/'+seat.id+'-seated.png'});
    await page.keyboard.press('e');
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player===null);
    const stood=(await pose()).player;
    assert.ok(Math.hypot(stood.x-seat.approach.x,stood.z-seat.approach.z)<.32,'normal standing position');
    results.push({id:seat.id,approach:seat.approach,seated,stood});
    console.log('Seated and stood via game controls '+seat.id);
  }
  await moveTo({x:0,z:6.1});
  await prompt.getByText(/leave|exit/i).waitFor();
  await padUntil(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-district');
  const after=await read();
  assert.equal(after.profile.cash,before.profile.cash);
  assert.deepEqual(after.progress.missionsCompleted,before.progress.missionsCompleted);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await writeFile(out+'/seating-receipt.json',JSON.stringify({source:'actual browser, disposable accepted Maya invite fixture at real exterior door',results,path,roomExit:true,cashUnchanged:true,missionsUnchanged:true,ordinaryCareerUntouched:true,errors,outside},null,2));
  console.log('PASS actual free-roam wraparound and rear couch sit/stand and ordinary exit');
  } catch(error) {
    const state=await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),seating:window.__TGG_WORLD__?.session?.debugSeating?.(),prompt:document.querySelector('.w-prompt-label')?.textContent,invite:window.__TGG_WORLD__?.save?.world?.musicMissions?.['digital-mindset']})).catch(()=>null);
    console.error('Seating test failure state '+JSON.stringify({state,path,results,errors,outside}));
    await writeFile(out+'/failure-receipt.json',JSON.stringify({error:String(error),state,path,results,errors,outside},null,2));
    await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
    throw error;
  }
} finally { await browser.close(); }
