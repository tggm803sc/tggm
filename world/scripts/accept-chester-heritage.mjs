import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {WALNUT_CROSSING as rail} from '../src/world/game/chester-walnut-railroad.js';
import {CHESTER_OPERA_HOUSE as opera} from '../src/world/game/chester-civic-landmarks.js';
import {CHESTER_DREAMLAND as theater,CHESTER_WALLY_PARK as park} from '../src/world/game/chester-heritage-venues.js';

const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'chester-heritage-qa',name:'Jordan QA',cash:500,careerId:'producer'}});
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true,sound:true},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const fixture=new Map(), regular='normal-career-isolation-sentinel';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,heading:0,y:0},vehicle:null,seatId:null,
}),{getItem:key=>fixture.get(key),setItem:(key,value)=>fixture.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:800,height:470},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:fixture.get(SAVE_KEY)},{name:SAVE_KEY,value:regular},
  ]}]}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error'&&/shader|webglprogram/i.test(message.text()))errors.push(message.text());});
await page.addInitScript(()=>{
  window.qaBellFrequencies=[];
  const proto=window.AudioContext?.prototype;
  if(proto){
    const create=proto.createOscillator;
    proto.createOscillator=function(){
      const osc=create.call(this), start=osc.start;
      osc.start=function(...args){
        if([655,1078,1675,2384].includes(osc.frequency.value))window.qaBellFrequencies.push(osc.frequency.value);
        return start.apply(this,args);
      };
      return osc;
    };
  }
});
const timeout={polling:120,timeout:90000};
// Drive the actual gameplay clock in small increments so a software renderer
// doesn't need several hundred expensive draws between snapshots.
const until=async(target)=>{
  const state=await page.evaluate(({target,x})=>{
    const s=window.__TGG_WORLD__.session;
    const ready=row=>target==='closed'?row.blocked:target==='reopen'?row.stage==='open':
      target==='train'?row.stage==='freight'&&row.carXs.some(carX=>Math.abs(carX-x)<4):row.lamp!==target;
    for(let i=0;i<930;i++){
      const row=s.debugWalnutRailroad();
      if(ready(row))return row;
      s.debugTick(.06);
    }
    return null;
  },{target,x:rail.x});
  assert.ok(state,'crossing reached '+target);
  return state;
};
const view=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugWalnutRailroad());
const shot=async label=>{
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'),'real rendered frame');
  await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
};
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  console.log('Continuing disposable Chester career');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='family-home',null,timeout);
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000}).catch(()=>{});
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(15);
  });
  // Applying the display profile can asynchronously rebuild the world.
  // Wait for its real gameplay clock rather than advancing while loading.
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugWalnutRailroad?.()?.elapsedSeconds>.2,null,timeout);
  const clockBefore=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<100;i++)s.debugTick(.06);
    const elapsed=s.debugWalnutRailroad().elapsedSeconds;
    s.enterScene('scene-neighborhood',{spawn:{x:x+2.1,z:z+9,y:.1,heading:Math.PI}});
    s.setTimeOfDay('day');
    s.debugTeleport(x+2.1,z+9,Math.PI);
    s.debugObserve({x:x+6,y:4.1,z:z+13,tx:x,ty:1.4,tz:z});
    return elapsed;
  },rail);
  assert.ok(clockBefore>3,'the Family House frame advanced the same live crossing');
  await page.waitForFunction(clock=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood'&&window.__TGG_WORLD__.session.debugWalnutRailroad()?.elapsedSeconds>=clock,clockBefore,timeout);
  assert.ok((await view()).elapsedSeconds>=clockBefore,'changing coordinate frames does not reset the freight');
  await page.keyboard.press('Shift');
  assert.equal((await view()).stage,'open');
  console.log('Chester Free Roam and open crossing');
  const open=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugWalkProbe({x,z:z+9,heading:Math.PI,seconds:8}),rail);
  assert.ok(open.z<rail.z-6,'actual foot solver can cross open rails');
  const blocked=await until('closed');
  const closed=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugWalkProbe({x,z:z+9,heading:Math.PI,seconds:8}),rail);
  assert.ok(closed.blocked&&closed.z>rail.z+4,'actual foot solver stops at the gate');
  const alternate=await until(blocked.lamp);
  assert.ok(alternate.blocked&&alternate.lamp!==blocked.lamp);
  const forward=await until('train');
  assert.equal(forward.direction,1);
  assert.equal(forward.carXs.length,3);
  console.log('Lowered gates, alternating lights, passing freight');
  await shot('walnut-freight-gates');
  const bells=await page.evaluate(()=>Array.from(new Set(window.qaBellFrequencies)));
  assert.ok(bells.includes(655)&&bells.includes(1078),'running game emitted the spatial bell');
  await until('reopen');
  const reopened=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugWalkProbe({x,z:z+9,heading:Math.PI,seconds:8}),rail);
  assert.ok(reopened.z<rail.z-6,'gate clears after last car');
  await shot('walnut-open-crossing');
  await until('closed');
  const reverse=await until('train');
  assert.equal(reverse.direction,-1);
  assert.equal(reverse.carXs.length,3);
  await shot('walnut-reverse-freight');
  await until('reopen');

  const places=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterHeritage());
  const burr=places.find(p=>p.id.includes('burr'));
  assert.ok(burr,'Aaron Burr Rock registered an interactive marker');
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),burr);
  await page.getByText(/Press E.*(?:Burr|marker|plaque|monument)/i).first().waitFor({state:'visible',timeout:18000});
  await page.keyboard.down('e');
  try { await page.getByText(burr.text,{exact:true}).first().waitFor({state:'visible',timeout:18000}); }
  finally { await page.keyboard.up('e'); }
  await shot('monument-square');
  console.log('Opened Aaron Burr Rock marker');
  await page.evaluate(({x,z,heading})=>{
    const s=window.__TGG_WORLD__.session;
    const dx=Math.sin(heading),dz=Math.cos(heading);
    s.debugTeleport(x+dx*14,z+dz*14,heading+Math.PI);
    s.debugObserve({x:x+dx*26+2,y:8,z:z+dz*26,tx:x,ty:7,tz:z});
  },opera);
  await shot('city-hall-opera-house');
  const theaterWalk=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z+2,Math.PI);
    return s.debugWalkProbe({x,z:z+2,heading:Math.PI,seconds:7,speed:2.45});
  },theater.entry);
  assert.ok(theaterWalk.z<=theater.stage.z,'real foot solver walks through the portal to the stage');
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z+6,Math.PI);
    s.debugObserve({x:x+6,y:6,z:z+12,tx:x,ty:1.0,tz:z-2});
  },theater.entry);
  await shot('dreamland');
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z+9,Math.PI);
    s.debugObserve({x:x+3,y:3.5,z:z+9,tx:x,ty:1,tz:z});
  },park);
  await shot('wally-park');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  const knownSoftwareWarning=error=>/^THREE\.WebGLProgram: Shader Error (?:0|1282) - VALIDATE_STATUS false\s*Program Info Log:\s*$/.test(error);
  assert.deepEqual(errors.filter(error=>!knownSoftwareWarning(error)),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({open,closed,reopened,bells,theaterWalk,burr:burr.id,profile:'mobile-low',regularSaveUntouched:true,errors},null,2));
} catch(error){
  console.error(await view().catch(()=>null));
  console.error('Page errors:',errors);
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,900));
  throw error;
} finally {
  await browser.close();
}
