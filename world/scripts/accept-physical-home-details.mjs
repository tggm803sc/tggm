/** Real keyboard/touch TV, bathroom and bedding replay. Only run on an
 * isolated VITE_TGG_FAMILY_HOUSE_QA build and a loopback origin. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {collectKeys,signLease,writeApartment} from '../src/world/life/apartments.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {walkFamilyShowerTray} from './family-shower-walk.mjs';
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {APARTMENT_BATH_FIXTURES,APARTMENT_TV,CHESTER_BATH_FIXTURES,CHESTER_BED_REST} from '../src/world/game/home-detail-effects.js';

const [entry,out,site='chester',input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.ok(['chester','apartment'].includes(site));assert.ok(['keyboard','touch','reduced'].includes(input));
const apartment=site==='apartment', touch=input==='touch', reduced=input==='reduced';
const sceneId=apartment?'scene-apartments':'scene-family-home';
const tv=apartment?APARTMENT_TV:FAMILY_TV;
const shower=(apartment?APARTMENT_BATH_FIXTURES:CHESTER_BATH_FIXTURES)[1];
const sink=(apartment?APARTMENT_BATH_FIXTURES:CHESTER_BATH_FIXTURES)[0];
const bed=apartment?{x:13.91,z:4.35}:{x:CHESTER_BED_REST.approachX,z:CHESTER_BED_REST.approachZ};
const sentinel='isolated-home-detail-qa-do-not-touch-regular-save';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Household QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
let save=skipMovingDay(createCareerSave({profile:{...profile,cash:6500},now:20}).save,21).save;
if(apartment){
  const lease=signLease(save,{unitId:'2b',at:22});
  assert.ok(lease.ok,lease.reason);
  const keys=collectKeys(lease.save,23);assert.ok(keys.ok,keys.reason);
  save=writeApartment(keys.save,{movedIn:['bed']},null,24);
}
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:tv.x,y:0,z:tv.z,heading:Math.PI},vehicle:null,seatId:null});
const data=new Map();assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const ctx=await browser.newContext({
  viewport:touch?{width:390,height:844}:{width:960,height:640},hasTouch:touch,isMobile:touch,
  reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]},
});
const page=await ctx.newPage();
page.setDefaultTimeout(110000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const snap=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugHomeDetails());
const staged=({x,z,heading=Math.PI})=>page.evaluate(([x,z,heading])=>window.__TGG_WORLD__.session.debugTeleport(x,z,heading),[x,z,heading]);
async function act(name){
  const prompt=page.getByRole('button',{name});
  await prompt.waitFor({state:'visible'});
  if(touch)await prompt.tap();else await page.keyboard.press('e');
}
const wait=(kind,value)=>page.waitForFunction(([kind,value])=>{
  const effect=window.__TGG_WORLD__.session.debugHomeDetails()[kind];
  return value ? effect?.id===value : effect===null;
},[kind,value]);
const evidence={};
async function capture(label,pose){
  const photo=await page.evaluate(async pose=>{
    const {session}=window.__TGG_WORLD__;
    session.debugObserve(pose);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
  },pose);
  assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
  const file=`${site}-${input}-${label}.png`;
  await writeFile(out+'/'+file,Buffer.from(photo.png.split(',')[1],'base64'));
  evidence[label]={file,draws:photo.calls};
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
}
try{
  assert.ok((await page.goto(url.href,{waitUntil:'load'}))?.ok());
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugHomeDetails);
  // Only stage the starting control for each shot. All changes are real inputs
  // through the same visible E/ACT prompt; there are no test-only actions.
  await page.evaluate(sceneId=>{
    const {session}=window.__TGG_WORLD__;
    if(session.debugScene()?.sceneId!==sceneId)session.enterScene(sceneId);
    session.skipCinematic?.();session.applyProfile('mobile-low');
  },sceneId);
  const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry}));
  await staged(tv);await act(/switch on the TV/i);
  if(!reduced)await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.frame>2);
  else assert.equal((await snap()).tv?.frame,0);
  await capture('tv',apartment?{x:8.06,y:1.60,z:4.12,tx:6.44,ty:1.02,tz:4.6}
    :{x:-4.8,y:1.62,z:5.30,tx:-6,ty:1.18,tz:6.35});
  await act(/switch off the TV/i);await wait('tv');
  await staged(apartment?shower:{...shower,heading:-Math.PI/2});await act(/turn on the shower/i);await wait('water',shower.id);
  assert.equal((await snap()).water?.steam,3);
  if(!apartment){await walkFamilyShowerTray(page,{touch});await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().water?.entered);}
  if(!reduced)await capture('shower',apartment?{x:8.54,y:1.53,z:.54,tx:10.24,ty:1.16,tz:.49}
    :{x:-6.37,y:1.68,z:1.39,tx:-7.81,ty:1.20,tz:2.55});
  await staged(sink);await wait('water');
  await act(/turn on the sink/i);await wait('water',sink.id);
  assert.equal((await snap()).water?.steam,0);
  await staged(bed);await wait('water');
  await act(/sleep in your bed/i);
  await page.waitForFunction(()=>{
    const {session}=window.__TGG_WORLD__;
    return session.debugSeating().player?.phase==='seated'&&session.debugHomeDetails().duvet?.tuck>.5;
  });
  assert.ok(await page.evaluate(()=>window.__TGG_WORLD__.session.debugBody().rx<-1.4));
  await capture('bedding',apartment?{x:13.55,y:2.15,z:3.5,tx:15.4,ty:.8,tz:4.6}
    :{x:-4.66,y:2.15,z:-3.97,tx:-6,ty:.8,tz:-5.3});
  await act(/get out of bed/i);
  await wait('duvet');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),before);
  assert.deepEqual(errors,[]);
  await writeFile(out+`/${site}-${input}-home-details.json`,JSON.stringify({
    site,input,stagedControls:true,liveActions:true,ordinarySaveUnchanged:true,evidence,
  },null,2));
  console.log('PASS physical home details',site,input);
} catch(error){
  console.error(await page.evaluate(()=>({
    home:window.__TGG_WORLD__?.session?.debugHomeDetails?.(),seat:window.__TGG_WORLD__?.session?.debugSeating?.(),
    prompt:document.querySelector('.w-prompt')?.textContent,
  })).catch(()=>null));
  throw error;
} finally {await browser.close();}
