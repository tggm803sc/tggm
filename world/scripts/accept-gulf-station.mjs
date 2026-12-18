import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { GULF_STOPS } from '../src/world/chester-gulf-station.js';
const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const sentinel='untouched-ordinary-career',key='tgg-world:qa:family-house:saves:v1';
let start=skipMovingDay(createCareerSave({profile:{name:'Jordan Gulf QA',id:'gulf-qa-profile',cash:80,careerId:'producer'}}).save).save;
start.settings={...start.settings,sound:false,profile:'mobile-low',reducedMotion:true};start.world.hour=12;
start=withWorldPosition(start,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:2.85,z:8.95,y:0,heading:0},vehicle:null,seatId:null});
start.world.chesterPreservation={kumlerHall:{version:1,active:false,receipts:[{id:'kumler-survey',choice:'record-only'}]}};
const state=new Map();assert.ok(writeSave(start,{getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const ctx=await browser.newContext({viewport:{width:960,height:660},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:key,value:state.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  const errors=[],external=[],native=[];
  const adjacentReceipt={version:1,active:false,receipts:[{id:'kumler-survey',choice:'record-only'}]};
  await ctx.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['blob:','data:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
  await ctx.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,value:0,touched:false}));
    window.qaPad={connected:true,id:'Gulf QA synthetic standard Xbox',index:0,mapping:'standard',axes:[0,0,0,0],buttons};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.qaPad]});
  });
  const page=await ctx.newPage(), read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  page.setDefaultTimeout(30000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',d=>{native.push(d.type());d.dismiss();});
  const prompt=page.locator('.w-prompt:not(.hidden) .w-prompt-label'),dialog=page.getByRole('dialog',{name:'1935 Gulf Station Restoration'});
  const setPad=(i,down)=>page.evaluate(([i,down])=>Object.assign(window.qaPad.buttons[i],{pressed:down,value:+down,touched:down}),[i,down]);
  const pad=async(i,after)=>{
    await setPad(i,true);
    try{await after();}finally{await setPad(i,false);}
    await page.waitForTimeout(240);
  };
  const live=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
    await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.profile?.id==='gulf-qa-profile'&&
      window.__TGG_WORLD__.session?.playerIdentity?.status==='licensed',null,{timeout:95000});
    await page.evaluate(()=>window.__TGG_WORLD__.session.skipCinematic?.());
  };
  const phone=()=>page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(true,'missions'));
  const count=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.chesterPreservation?.gulfStation?.receipts?.length||0);
  const waitCount=n=>page.waitForFunction(n=>window.__TGG_WORLD__.save.world.chesterPreservation?.gulfStation?.receipts?.length===n,n);
  const mountScene=async(sceneId,at)=>{
    await page.evaluate(([sceneId,point])=>{
      const session=window.__TGG_WORLD__.session;
      if(session.debugPose().scene===sceneId)session.debugTeleport(point.x,point.z,0);
      else session.enterScene(sceneId,{spawn:{...point,heading:0}});
    },[sceneId,at]);
    await page.waitForFunction(([sceneId,at])=>{
      const p=window.__TGG_WORLD__.session.debugPose();
      return p.scene===sceneId && Math.hypot(p.player.x-at.x,p.player.z-at.z)<.7;
    },[sceneId,at]);
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await live();
  await phone();
  const tracking=page.getByRole('button',{name:'Track 1935 Gulf Station Restoration',exact:true});
  assert.equal(await tracking.count(),0);
  await page.keyboard.press('Escape');
  await prompt.filter({hasText:/Pick up local set kit/i}).waitFor();
  await pad(2,()=>page.waitForFunction(()=>window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.['collect-kit']?.count===1));
  const afterKit=await read();
  assert.equal(afterKit.world.chesterStorySaga,undefined);
  await phone();await tracking.press('Enter');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().navigation.target==='next-albums');
  const recordStage=async i=>{
    const stage=GULF_STOPS[i],sceneId=stage.target.sceneId;
    if(i===2){
      // Stage the outdoor approach, then use the pre-existing world door with X.
      await mountScene('scene-family-home',{x:2.85,z:8.95});
      const doors=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture().outdoors);
      const door=doors.recordsDoor;
      await mountScene('scene-family-home',{x:door.x,z:door.z-.64});
      await prompt.filter({hasText:/Enter Second Spin Records/}).waitFor();
      await pad(2,()=>page.waitForFunction(id=>window.__TGG_WORLD__.session.debugPose().scene===id,sceneId));
    }
    await mountScene(sceneId,stage.target.point);
    // Ask for a new published HUD frame, not a stale prompt from the previous stop.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
    const phase=['verse','hook','consequence','consequence'][i];
    try{await prompt.filter({hasText:'1935 Gulf Station Restoration: '+phase}).waitFor({timeout:14000});}
    catch(cause){
      const state=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),prompt:document.querySelector('.w-prompt-label')?.textContent}));
      throw new Error(stage.id+' prompt: '+JSON.stringify(state),{cause});
    }
    try {await pad(2,()=>dialog.waitFor({timeout:10000}));}
    catch(cause){
      const state=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),
        prompt:document.querySelector('.w-prompt-label')?.textContent,focused:document.activeElement?.className,
        dialogs:[...document.querySelectorAll('[role=dialog] h2')].map(heading=>heading.textContent)}));
      throw new Error(stage.id+' Xbox X: '+JSON.stringify(state),{cause});
    }
    await dialog.getByText(new RegExp('Stop '+(i+1)+'/4')).waitFor();
    return stage;
  };
  let xboxB=false;
  for(const [i] of GULF_STOPS.entries()){
    const stage=await recordStage(i);
    if(i===0){
      try{await pad(1,()=>dialog.waitFor({state:'hidden',timeout:2200}));xboxB=true;}
      catch {
        await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
      }
      assert.equal(await count(),0);
      await recordStage(i);
    }
    if(i===2){
      await dialog.getByText(/Roadside Design caption/).waitFor();
      await dialog.getByRole('button',{name:/Label the exhibit as a recovered original/}).press('Enter');
      await dialog.waitFor({state:'hidden'});assert.equal(await count(),i);
      await recordStage(i);
    }
    if(i===3)await page.screenshot({path:out+'/dreamland-gulf-card.png'});
    const selected=i===1?'roadside-design':stage.accept[0];
    await dialog.getByRole('button',{name:stage.choices.find(a=>a.id===selected).label,exact:true}).press('Enter');
    await waitCount(i+1);await dialog.waitFor({state:'hidden'});
    assert.equal((await read()).profile.cash,80);
    console.log('PASS '+stage.id);
    if(i===1){
      const checkpoint=(await read()).world.chesterPreservation.gulfStation;
      await page.reload({waitUntil:'domcontentloaded'});await live();
      assert.deepEqual((await read()).world.chesterPreservation.gulfStation,checkpoint);
      console.log('PASS ordinary Continue mid-mission with Roadside Design receipt');
    }
  }
  const complete=await read();
  await page.reload({waitUntil:'domcontentloaded'});await live();
  const resumed=await read();
  assert.deepEqual(resumed.world.chesterPreservation.gulfStation,complete.world.chesterPreservation.gulfStation);
  assert.deepEqual(resumed.world.chesterPreservation.kumlerHall,adjacentReceipt);
  assert.deepEqual(resumed.world.chesterCareerRoute,afterKit.world.chesterCareerRoute);
  assert.equal(resumed.world.chesterStorySaga,undefined);
  assert.equal(resumed.profile.cash,80);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  await phone();
  await page.getByText(/Roadside Design · fictional Dreamland exhibit complete/i).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(native,[]);
  await page.screenshot({path:out+'/gulf-ordinary-continue.png'});
  await writeFile(out+'/proof.json',JSON.stringify({steps:4,nativeKit:true,nativeSecondSpin:true,midMissionContinue:true,kumlerUntouched:true,
    xboxX:true,xboxB,keyboardEscape:true,ordinaryContinue:true,regularUntouched:true,wallet:80,
    receipts:resumed.world.chesterPreservation.gulfStation.receipts},null,2));
  console.log('PASS Gulf four stops / published goal engine / ordinary Continue · Xbox B closed overlay: '+xboxB);
}finally{await browser.close();}
