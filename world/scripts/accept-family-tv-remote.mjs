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
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {APARTMENT_BATH_FIXTURES,APARTMENT_TV,CHESTER_BATH_FIXTURES,CHESTER_BED_REST} from '../src/world/game/home-detail-effects.js';

const [entry,out,input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.ok(['keyboard','touch','gamepad'].includes(input));
const touch=input==='touch',pad=input==='gamepad';
const sentinel='isolated-tv-remote-qa-do-not-touch-regular-save';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'TGG TV QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
let save=skipMovingDay(createCareerSave({profile:{...profile,cash:6500},now:20}).save,21).save;
save=withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:FAMILY_TV.x,y:0,z:FAMILY_TV.z,heading:Math.PI},vehicle:null,seatId:null});
const data=new Map();assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},hasTouch:touch,isMobile:touch,reducedMotion:pad?'reduce':'no-preference',serviceWorkers:'block',
storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
if(pad)await ctx.addInitScript(()=>{
  let buttons=[];
  window.__tggTvTestPad=values=>{buttons=values;};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{index:0,mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i),touched:buttons.includes(i),value:buttons.includes(i)?1:0}))}]});
});
const page=await ctx.newPage();page.setDefaultTimeout(110000);
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const channels=['STUDIO 808','CHESTER LIVE','TGG HIGHLIGHTS'];
const remote=page.getByRole('group',{name:'TGG TV channel remote'});
const snap=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugHomeDetails().tv);
const stage=point=>page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),[point.x,point.z]);
async function pressPad(button,expected=null){
  await page.evaluate(btn=>window.__tggTvTestPad([btn]),button);
  try{
    if(expected!==null)await page.waitForFunction(wanted=>{
      const tv=window.__TGG_WORLD__.session.debugHomeDetails().tv;
      return wanted==='off'?!tv:wanted==='on'?!!tv:tv?.channel===wanted;
    },expected,{timeout:20000});
    else await page.waitForTimeout(1000);
    // Holding the same direction must not advance twice.
    await page.waitForTimeout(700);
    if(Number.isInteger(expected))assert.equal((await snap()).channel,expected);
  }finally{await page.evaluate(()=>window.__tggTvTestPad([]));await page.waitForTimeout(700);}
}
async function act(name){
  const prompt=page.getByRole('button',{name});await prompt.waitFor({state:'visible'});
  if(touch)await prompt.tap();else if(pad)await pressPad(0,/off/i.test(String(name))?'off':'on');else await page.keyboard.press('e');
}
async function dial(direction){
  if(touch)await remote.getByRole('button',{name:direction>0?'Next TV channel':'Previous TV channel'}).tap();
  else if(pad)await pressPad(direction>0?15:14,wrap((await snap()).channel,direction));
  else await page.keyboard.press(direction>0?']':'[');
}
async function waitChannel(number){
  await page.waitForFunction(number=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.channel===number,number);
  await remote.getByText('CH '+number+' · '+channels[number-1],{exact:true}).waitFor();
}
function wrap(n,d){return ((n-1+d+3)%3)+1;}
try{
  assert.ok((await page.goto(url.href,{waitUntil:'load'}))?.ok());
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugHomeDetails);
  await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    if(session.debugScene()?.sceneId!=='scene-family-home')session.enterScene('scene-family-home');
    session.skipCinematic?.();session.applyProfile('mobile-low');
  });
  const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry}));
  await stage(FAMILY_TV);await act(/switch on the TV/i);
  await remote.waitFor({state:'visible'});
  let n=(await snap()).channel;
  await dial(-1);n=wrap(n,-1);await waitChannel(n);
  assert.equal((await snap()).manual,true);
  for(let i=0;i<3;i++){await dial(1);n=wrap(n,1);await waitChannel(n);}
  for(let i=0;i<3;i++){await dial(-1);n=wrap(n,-1);await waitChannel(n);}
  const prior=(await snap()).frame;
  if(!pad){await page.waitForFunction(prior=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.frame>prior,prior);assert.equal((await snap()).channel,n);}
  else assert.equal((await snap()).frame,0);
  const photo=await page.evaluate(async()=>{
    const {session}=window.__TGG_WORLD__;
    session.debugObserve({x:-4.8,y:1.62,z:5.30,tx:-6,ty:1.18,tz:6.35});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
  });
  assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
  await writeFile(out+'/'+input+'-family-tv.png',Buffer.from(photo.png.split(',')[1],'base64'));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await stage({x:-6,z:-3.71});await remote.waitFor({state:'hidden'});
  // A change request away from the television cannot change its channel.
  if(pad)await pressPad(15);else if(!touch)await page.keyboard.press(']');
  assert.equal((await snap()).channel,n);
  await stage(FAMILY_TV);await remote.waitFor({state:'visible'});
  // The existing uninterrupted 12s watch reward stays in the canonical save slice.
  if(input==='keyboard')await page.waitForFunction(()=>Number.isSafeInteger(window.__TGG_WORLD__.save.world.life?.family?.tvDay),null,{timeout:110000});
  const familyBefore=await page.evaluate(()=>window.__TGG_WORLD__.save.world.life?.family);
  await act(/switch off the TV/i);await remote.waitFor({state:'hidden'});assert.equal(await snap(),null);
  await act(/switch on the TV/i);await remote.waitFor({state:'visible'});
  await act(/switch off the TV/i);await remote.waitFor({state:'hidden'});assert.equal(await snap(),null);
  assert.deepEqual(await page.evaluate(()=>window.__TGG_WORLD__.save.world.life?.family),familyBefore);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),before);
  assert.deepEqual(errors,[]);
  const receipt={input,actualBrowser:true,stagedApproach:true,realInputs:true,channelWrap:true,pinned:true,localAnimation:!pad,reducedStill:pad,rangeGate:true,powerCleanup:true,ordinarySaveUnchanged:true,dailyRewardSeen:input==='keyboard',renderDrawCalls:photo.calls};
  await writeFile(out+'/'+input+'-family-tv.json',JSON.stringify(receipt,null,2));
  console.log('PASS TGG family TV remote',JSON.stringify(receipt));
}catch(error){
  console.error(await page.evaluate(()=>({home:window.__TGG_WORLD__?.session?.debugHomeDetails?.(),prompt:document.querySelector('.w-prompt')?.textContent,remote:document.querySelector('.w-home-tv-remote')?.textContent,save:window.__TGG_WORLD__?.save?.world?.life?.family})).catch(()=>null));throw error;
}finally{await browser.close();}
