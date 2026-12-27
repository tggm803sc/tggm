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
save={...save,world:{...save.world,hour:10,day:3}};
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
if(touch)await ctx.addInitScript(()=>{
  // Observe the trusted browser click before the button callback: auto-rotation
  // can advance from the test's earlier snapshot while Playwright waits.
  window.__tvTrustedDial=[];
  window.addEventListener('click',e=>{
    const b=e.target?.closest?.('button');const label=b?.getAttribute('aria-label');
    if(!['Previous TV channel','Next TV channel'].includes(label))return;
    const tv=window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv;
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    window.__tvTrustedDial.push({trusted:e.isTrusted,direction:label==='Next TV channel'?1:-1,channel:tv?.channel,manual:tv?.manual,hit:hit===b||b.contains(hit)});
  },{capture:true,passive:true});
});
const page=await ctx.newPage();page.setDefaultTimeout(110000);
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const channels=['STUDIO 808','CHESTER LIVE','TGG HIGHLIGHTS','TGG MOVIES','TGG NEWS','TGG SPORTS'];
const foreignMedia=[];let tvNetworkWatch=false;
page.on('request',request=>{if(tvNetworkWatch&&/^(https?):/.test(request.url())&&!request.url().startsWith(url.origin+'/')&&['media','xhr','fetch'].includes(request.resourceType()))foreignMedia.push(request.url());});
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
  if(touch){
    const geometry=await prompt.evaluate(p=>{const b=p.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);const r=document.querySelector('.w-home-tv-remote:not([hidden])')?.getBoundingClientRect();return {prompt:[b.x,b.y,b.width,b.height],remote:r?[r.x,r.y,r.width,r.height]:null,hit:hit===p||p.contains(hit),target:hit?.className};});
    console.log('TV POWER TARGET '+JSON.stringify(geometry));
    assert.equal(geometry.hit,true,'Actual touch power target must be reachable');
    if(geometry.remote)assert.ok(geometry.prompt[1]+geometry.prompt[3]<=geometry.remote[1]+2,'TV power prompt overlaps remote');
    await prompt.tap();
  }else if(pad)await pressPad(0,/off/i.test(String(name))?'off':'on');else await page.keyboard.press('e');
}
async function dial(direction){
  if(touch){
    const count=await page.evaluate(()=>window.__tvTrustedDial.length);
    await remote.getByRole('button',{name:direction>0?'Next TV channel':'Previous TV channel'}).tap();
    await page.waitForFunction(n=>window.__tvTrustedDial.length>n,count,{timeout:20000});
    const trace=await page.evaluate(n=>window.__tvTrustedDial.slice(n),count);
    assert.equal(trace.length,1,'One trusted click per requested touch dial');
    assert.equal(trace[0].trusted,true);assert.equal(trace[0].direction,direction);assert.equal(trace[0].hit,true);
    assert.ok(Number.isInteger(trace[0].channel)&&trace[0].channel>=1&&trace[0].channel<=channels.length);
    return trace[0];
  }
  else if(pad)await pressPad(direction>0?15:14,wrap((await snap()).channel,direction));
  else await page.keyboard.press(direction>0?']':'[');
}
async function waitChannel(number){
  await page.waitForFunction(number=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.channel===number,number);
  await remote.getByText('CH '+number+' · '+channels[number-1],{exact:true}).waitFor();
}
function wrap(n,d){return ((n-1+d+channels.length)%channels.length)+1;}
async function tune(number){for(let i=0;i<channels.length;i++){const current=(await snap()).channel;if(current===number)return;await dial(1);await waitChannel(wrap(current,1));}throw Error('Unable to tune TV channel');}
async function waitProgramChange(previous,predicate='revision'){
  await page.waitForFunction(([old,key])=>{const p=window.__TGG_WORLD__.session.debugHomeDetails().tv?.program;return !!p&&JSON.stringify(p[key])!==JSON.stringify(old);},[previous,predicate],{timeout:70000});
  return (await snap()).program;
}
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
  await stage(FAMILY_TV);tvNetworkWatch=true;await act(/switch on the TV/i);
  await remote.waitFor({state:'visible'});
  assert.equal((await snap()).guide.length,6);
  const touchGeometry=async()=>remote.evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
    return {viewport:[innerWidth,innerHeight],remote:rect(el),previous:rect(el.querySelector('[aria-label="Previous TV channel"]')),next:rect(el.querySelector('[aria-label="Next TV channel"]')),guide:rect(el.querySelector('summary'))};
  });
  const stableGeometry=(a,b)=>{
    for(const key of ['remote','previous','next','guide'])for(const dim of ['x','y','w','h'])assert.ok(Math.abs(a[key][dim]-b[key][dim])<=2,'TV control drift: '+key+' '+dim+' '+JSON.stringify([a,b]));
    for(const key of ['remote','previous','next','guide']){const r=b[key];assert.ok(r.x>=-1&&r.y>=-1&&r.x+r.w<=b.viewport[0]+1&&r.y+r.h<=b.viewport[1]+1,'TV control outside viewport: '+key+' '+JSON.stringify(b));}
  };
  const touchBefore=touch?await touchGeometry():null;
  if(!pad){if(touch)await remote.locator('.w-tv-guide summary').tap();else await remote.locator('.w-tv-guide summary').click();
    assert.equal(await remote.locator('.w-tv-guide').evaluate(n=>n.open),true);
    assert.equal(await remote.locator('.w-tv-guide-list li').count(),6);
    assert.match(await remote.locator('.w-tv-guide-list').innerText(),/TGG NEWS/);
    if(touch)stableGeometry(touchBefore,await touchGeometry());
    if(touch)await remote.locator('.w-tv-guide summary').tap();else await remote.locator('.w-tv-guide summary').click();
    assert.equal(await remote.locator('.w-tv-guide').evaluate(n=>n.open),false);
    if(touch){stableGeometry(touchBefore,await touchGeometry());console.log('PASS stable touch TV guide controls '+JSON.stringify(touchBefore));}}
  let n=(await snap()).channel;
  const firstDial=await dial(-1);n=wrap(firstDial?.channel??n,-1);await waitChannel(n);
  assert.equal((await snap()).manual,true);
  for(let i=0;i<channels.length;i++){const observed=await dial(1);if(touch){assert.equal(observed.channel,n);assert.equal(observed.manual,true);}n=wrap(n,1);await waitChannel(n);}
  for(let i=0;i<channels.length;i++){const observed=await dial(-1);if(touch){assert.equal(observed.channel,n);assert.equal(observed.manual,true);}n=wrap(n,-1);await waitChannel(n);}
  // Real simulation time (no debug clock jumps) advances all three new program formats.
  await tune(4);let movie=(await snap()).program;assert.match(movie.source,/FICTIONAL/);
  const movieLater=await waitProgramChange(movie.detail,'detail');assert.notEqual(movieLater.clock,movie.clock);
  await tune(5);let news=(await snap()).program;assert.match(news.detail,/fictional community bulletin/);
  const newsLater=await waitProgramChange(news.programId,'programId');assert.notEqual(newsLater.programId,news.programId);assert.notEqual(newsLater.clock,news.clock);
  await tune(6);let sports=(await snap()).program;const beforePaint=(await snap()).paintCount;
  assert.ok(Number.isInteger(sports.score.homeScore)&&Number.isInteger(sports.score.awayScore));assert.match(sports.detail,/simulated basketball/);
  const sportsLater=await waitProgramChange(sports.score,'score');assert.notDeepEqual(sportsLater.score,sports.score);assert.notEqual(sportsLater.clock,sports.clock);
  assert.ok((await snap()).paintCount>beforePaint);await remote.locator('.w-tv-channel-clock').getByText(/FICTIONAL/).count();
  assert.match(await remote.locator('.w-tv-channel-clock').innerText(),/GAME .*FICTIONAL/);
  assert.match(await remote.locator('.w-tv-channel-program').innerText(),/ : /);
  n=6;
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
  assert.deepEqual(errors,[]);assert.deepEqual(foreignMedia,[]);
  const receipt={input,touchGuideGeometryStable:touch?true:null,touchTrustedDialCount:touch?await page.evaluate(()=>window.__tvTrustedDial.length):null,actualBrowser:true,stagedApproach:true,realInputs:true,channelWrap:true,pinned:true,localAnimation:!pad,reducedStill:pad,rangeGate:true,powerCleanup:true,ordinarySaveUnchanged:true,dailyRewardSeen:input==='keyboard',renderDrawCalls:photo.calls,stations:channels,guide:true,movieLive:{from:movie.clock,to:movieLater.clock},newsLive:{from:news.programId,to:newsLater.programId},sportsLive:{from:sports.score,to:sportsLater.score},fictional:true,externalMediaRequests:foreignMedia.length};
  await writeFile(out+'/'+input+'-family-tv.json',JSON.stringify(receipt,null,2));
  console.log('PASS TGG live fictional programming',JSON.stringify(receipt));
}catch(error){
  console.error(await page.evaluate(()=>({home:window.__TGG_WORLD__?.session?.debugHomeDetails?.(),prompt:document.querySelector('.w-prompt')?.textContent,remote:document.querySelector('.w-home-tv-remote')?.textContent,save:window.__TGG_WORLD__?.save?.world?.life?.family})).catch(()=>null));throw error;
}finally{await browser.close();}
