import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_SAGA, CHESTER_SAGA_OPENING, CHESTER_SAGA_SEQUEL, CHESTER_SAGA_FINALE, applyChesterSaga, sagaPoint } from '../src/world/chester-story-saga.js';

const [address,out,part='opening']=process.argv.slice(2);
const acts={opening:{earlier:[],episodes:CHESTER_SAGA_OPENING},
  sequel:{earlier:CHESTER_SAGA_OPENING,episodes:CHESTER_SAGA_SEQUEL},
  finale:{earlier:[...CHESTER_SAGA_OPENING,...CHESTER_SAGA_SEQUEL],episodes:CHESTER_SAGA_FINALE}};
assert.ok(Object.hasOwn(acts,part));
const {earlier,episodes}=acts[part], earlierSteps=earlier.flatMap(ep=>ep.steps);
const initialCount=earlierSteps.length;
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
if(out)await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-must-not-change';
const seed=createCareerSave({profile:{id:'chester-saga-browser',name:'Jordan Saga QA',cash:120,careerId:'producer'},now:10}).save;
let done=skipMovingDay(seed,11).save;
if(initialCount){
  // Seed only the previous draft's verified v1 prerequisites. No episode
  // in the sequel is seeded or completed through a QA hook.
  for(const step of earlierSteps){
    const sceneId=['street','family'].includes(step.site.frame)?'scene-family-home':step.site.frame;
    const earned=applyChesterSaga(done,{id:step.id,choice:step.answer,profileId:done.profile.id},{
      sceneId,position:sagaPoint(step.site,sceneId),free:true,onFoot:true,grounded:true,
    });
    assert.ok(earned.ok,earned.reason);
    done=earned.save;
  }
}
const earlierReceipts=structuredClone(done.world.chesterStorySaga?.receipts??[]);
done.settings={...done.settings,sound:false,profile:'mobile-low',reducedMotion:true};
done.world.hour=12;
const start=withWorldPosition(done,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-2.35,z:8.9,y:0,heading:0},vehicle:null,seatId:null});
const data=new Map();
assert.ok(writeSave(start,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const ctx=await browser.newContext({viewport:{width:960,height:660},reducedMotion:'reduce',serviceWorkers:'block',storageState:{
    cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}],
  }});
  const external=[], errors=[], native=[];
  await ctx.route('**/*',route=>{
    const req=new URL(route.request().url());
    if(req.origin===url.origin||['blob:','data:'].includes(req.protocol))return route.continue();
    external.push(req.origin);return route.abort();
  });
  await ctx.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,value:0,touched:false}));
    const pad={index:0,id:'Chester Saga Xbox synthetic',connected:true,mapping:'standard',axes:[0,0,0,0],buttons};
    window.__sagaQA={pad,reads:0};
    Object.defineProperty(navigator,'getGamepads',{value:()=>{window.__sagaQA.reads++;return [pad];}});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(28_000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>{native.push(d.type());d.dismiss();});
  const prompt=page.locator('.w-prompt:not(.hidden) .w-prompt-label');
  const story=page.locator('dialog.w-chester-saga-dialog[open]');
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const press=async(i,held)=>{
    await page.evaluate(([i,held])=>{
      const button=window.__sagaQA.pad.buttons[i];button.pressed=held;button.value=+held;button.touched=held;
    },[i,held]);
  };
  const padUntil=async(i,after)=>{
    await press(i,true);
    try{await after();}finally{await press(i,false);}
    await page.waitForTimeout(240);
  };
  const live=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
    await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.profile?.id==='chester-saga-browser'&&
      window.__TGG_WORLD__?.session?.playerIdentity?.status==='licensed',null,{timeout:90_000});
    await page.evaluate(()=>window.__TGG_WORLD__.session.skipCinematic?.());
  };
  async function reposition(sceneId,point){
    await page.evaluate(({sceneId,point})=>{
      const s=window.__TGG_WORLD__.session;
      if(s.debugPose().scene!==sceneId)s.enterScene(sceneId,{spawn:{...point,heading:0}});
      else s.debugTeleport(point.x,point.z,0);
    },{sceneId,point});
    await page.waitForFunction(({sceneId,point})=>{
      const pose=window.__TGG_WORLD__.session.debugPose();
      return pose.scene===sceneId&&Math.hypot(pose.player.x-point.x,pose.player.z-point.z)<.65;
    },{sceneId,point});
  }
  const openEpisode=async()=>padUntil(2,()=>story.waitFor());
  const count=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.chesterStorySaga?.receipts?.length||0);
  const waitCount=n=>page.waitForFunction(n=>window.__TGG_WORLD__.save.world.chesterStorySaga?.receipts?.length===n,n);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await live();
  await page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(true,'missions'));
  const card=page.getByRole('region',{name:'Chester Story Saga',exact:true});
  await card.getByText(`Chester Story Saga · ${earlier.length}/${CHESTER_SAGA.length}`,{exact:true}).waitFor();
  const pin=async id=>{
    await card.getByRole('button',{name:'Pin next saga stop',exact:true}).press('Enter');
    await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugPose().navigation.target==='chester-saga:'+id,id);
  };
  if(part==='sequel'){
    // The existing street tracker can describe the Annex but does not map
    // its entrance. Enter through the native door, then pin the room stop.
    await card.getByText('Next · Studio 808 Chester Annex · side of control room',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await card.waitFor({state:'hidden'});
  } else await pin(episodes[0].steps[0].id);
  let ix=initialCount;
  for(const [epIndex,episode] of episodes.entries()){
    for(const step of episode.steps){
      const sceneId=['street','family'].includes(step.site.frame)?'scene-family-home':step.site.frame;
      if(['interface','annex-level','spin-sleeve','spin-loan-card','annex-credits'].includes(step.id)){
        // Stage only the approach. X opens the actual records/Annex door.
        const architecture=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture().outdoors);
        const studio=sceneId==='scene-chester-studio-808-annex';
        const door=studio?architecture.studioDoor:architecture.recordsDoor;
        await reposition('scene-family-home',studio?door:{x:door.x,z:door.z-.64});
        await prompt.filter({hasText:studio?/Enter Studio 808 Chester Annex/i:/Enter Second Spin Records/i}).waitFor();
        await padUntil(2,()=>page.waitForFunction(id=>window.__TGG_WORLD__.session.debugPose().scene===id,sceneId));
        if(studio){
          await page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(true,'missions'));
          await pin(step.id);
        }
      }
      await reposition(sceneId,sagaPoint(step.site,sceneId));
      await prompt.filter({hasText:`Episode ${String(epIndex+earlier.length+1).padStart(2,'0')} · ${step.prompt||episode.title}`}).waitFor();
      try{await openEpisode();}catch(error){
        const state=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),prompt:document.querySelector('.w-prompt-label')?.textContent,errors:window.__sagaQA.reads}));
        throw new Error('Could not open '+step.id+' · '+JSON.stringify(state)+' · '+errors.join('; '),{cause:error});
      }
      await story.getByText(step.speaker,{exact:true}).waitFor();
      if(ix===initialCount||['interface','saluda-invite','square-close-ledger'].includes(step.id)){
        const before=await read();
        await padUntil(1,()=>story.waitFor({state:'hidden'}));
        assert.equal(await count(),ix);
        assert.equal((await read()).profile.cash,before.profile.cash);
        await openEpisode();
      }
      if(step.id==='sound-check'){
        await story.getByRole('button',{name:'Tap the hat pad',exact:true}).press('Enter');
        await story.getByRole('status').getByText(/need the kick/i).waitFor();
        assert.equal(await count(),ix);
      }
      if(step.id==='annex-credits'){
        await story.getByRole('button',{name:'List Jordan for everything',exact:true}).press('Enter');
        await story.getByRole('status').getByText(/leaves the listening crew/i).waitFor();
        assert.equal(await count(),ix);
      }
      if(step.id==='annex-level'){
        await story.getByRole('button',{name:'Push into the red',exact:true}).press('Enter');
        await story.getByRole('status').getByText(/Red hides/i).waitFor();
        assert.equal(await count(),ix);
      }
      if(out&&['square-legacy','square-close-ledger'].includes(step.id))await page.screenshot({path:out+'/chester-saga-finale.png'});
      if(out&&ix===7)await page.screenshot({path:out+'/chester-saga-park.png'});
      const option=step.actions.find(a=>a.id===step.answer);
      await story.getByRole('button',{name:option.label,exact:true}).press('Enter');
      await waitCount(++ix);
      await story.waitFor({state:'hidden'});
      assert.equal((await read()).profile.cash,ix>=2?80:120);
      console.log('PASS '+step.id+' at '+sceneId);
    }
  }
  const completed=await read();
  await page.reload({waitUntil:'domcontentloaded'});await live();
  const resumed=await read();
  assert.deepEqual(resumed.world.chesterStorySaga,completed.world.chesterStorySaga);
  assert.deepEqual(resumed.world.chesterStorySaga.receipts.slice(0,initialCount),earlierReceipts);
  assert.equal(resumed.profile.cash,80);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  await page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(true,'missions'));
  await card.getByText(`Chester Story Saga · ${earlier.length+episodes.length}/${CHESTER_SAGA.length}`,{exact:true}).waitFor();
  const notebook=card.getByText('Story notebook',{exact:true});
  await notebook.press('Enter');await card.getByText(part==='finale'?/Preservation leads are notes only/:part==='sequel'?/The master remains private/:/The demo is still private/).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(native,[]);assert.deepEqual(external,[]);
  if(out){
    await page.screenshot({path:out+'/chester-saga-continue.png'});
    await writeFile(out+'/story-proof.json',JSON.stringify({checkpoints:ix-initialCount,episodes:episodes.length,part,earlierReceiptsPreserved:initialCount,actualScenes:true,
      nativeSecondSpinDoor:true,nativeAnnexDoor:part!=='opening',syntheticXboxOpenCancel:true,continue:true,ordinaryUntouched:true,
      wallet:resumed.profile.cash,receipts:resumed.world.chesterStorySaga.receipts},null,2));
  }
  console.log('PASS '+part+' Chester saga episodes, Xbox X/B, wallet integrity, Phone tracker and ordinary Continue.');
}finally{await browser.close();}
