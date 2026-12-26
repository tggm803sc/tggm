/** Loopback only. Seeds an isolated completed-freight career at the real Studio
 * 808 door. The actual Tracker, E-led mission entry and Maya choice play live. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { venueById } from '../src/world/venues.js';
import { startMission } from '../src/world/progression.js';
import { MAYA_TAKE_MISSION_ID } from '../src/world/maya-story.js';
import { CHAPTER_EIGHT_PRODUCER_MISSION, CHAPTER_EIGHT_ARTIST_MISSION } from '../src/world/chapter-eight.js';

const [entry,out] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const maya='m7-01-the-room-answers';
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='ordinary career store must stay byte-identical';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Campaign Tracker QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market','m6-01-airport-freight'];
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
save.world.story={...save.world.story,flags:{...save.world.story?.flags,'signature-own':true}};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const door=venueById('studio-808').entrance;
const fixture=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:door.x,z:door.z+1.4,y:0,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(), storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
assert.ok(writeSave(fixture,storage).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',
    reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Maya QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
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
  const tracker=page.locator('[data-campaign-tracker]');
  const dialog=page.getByRole('dialog',{name:'Conversation'});
  const prompt=page.locator('.w-prompt:not(.hidden)');
  async function resume() {
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  async function showTracker() {
    await page.keyboard.press('p');
    const phone=page.getByRole('dialog',{name:'Phone',exact:true});
    await phone.waitFor();
    await phone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
    const summary=tracker.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    const chapters=tracker.locator('[data-campaign-chapter]');
    await chapters.first().waitFor();
    assert.equal(await chapters.count(),13);
  }
  const path=[];
  async function walk(x,z){
    const result=await page.evaluate(async({x:tx,z:tz})=>{
      const s=window.__TGG_WORLD__.session,axes=window.__mayaPad.axes,start=performance.now();
      try{
        for(;;){
          const {x,z,y,yaw,orbitYaw}=s.debugPose().player,dx=tx-x,dz=tz-z,range=Math.hypot(dx,dz);
          if(range<.22){axes[0]=axes[1]=0;return {x,y,z};}
          if(performance.now()-start>75000)throw Error('Normal Studio 808 walk stuck at '+x+'/'+z);
          const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
          axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
          axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.35,range*.55)):0;
          await new Promise(requestAnimationFrame);
        }
      }finally{axes[0]=axes[1]=0;}
    },{x,z});path.push(result);
  }
  async function padUntil(index,predicate,arg){
    await page.evaluate(index=>Object.assign(window.__mayaPad.buttons[index],{pressed:true,value:1,touched:true}),index);
    try{await page.waitForFunction(predicate,arg,{timeout:20000});}
    finally{await page.evaluate(index=>Object.assign(window.__mayaPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
    await page.waitForTimeout(450);
  }
  async function openMaya(){
    await prompt.getByText(/talk to Maya/i).waitFor();
    await padUntil(2,()=>!!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
    await page.locator('.w-dialogue[data-pad-ready]:not([hidden])').waitFor();
  }
  const closePredicate=()=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])');
  async function continueToTerms(){
    await padUntil(0,()=>document.activeElement?.textContent?.includes('Take the session as the artist'));
    await padUntil(13,()=>document.activeElement?.textContent?.includes('Take the session as the producer'));
    await padUntil(0,()=>document.activeElement?.textContent?.includes('Finish'));
  }
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene),'scene-district');
  console.log('Resumed disposable freight-complete career at Studio 808');
  await showTracker();
  await tracker.getByRole('button',{name:'Character arcs · 20',exact:true}).click();
  assert.equal(await tracker.locator('[data-campaign-character]').count(),20);
  await tracker.locator('[data-campaign-character="ivy-sloane"]').getByText('Ivy Sloane',{exact:true}).waitFor();
  console.log('Observed 13 chapter rows and 20 canonical cast cards in the actual Phone');
  await tracker.getByRole('button',{name:'Campaign chapters',exact:true}).click();
  await tracker.getByRole('button',{name:'Track next story · The Room Answers',exact:true}).click();
  await prompt.getByText(/enter Studio 808 · The Room Answers/i).waitFor();
  await padUntil(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-studio');
  console.log('Native Xbox X entered the routed Chapter 7 Studio 808 mission');
  await walk(0,-1.15);await walk(3.05,-1.0);
  console.log('Normal Studio approach '+JSON.stringify({path,debug:await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),npcs:window.__TGG_WORLD__.session.debugNpcs(),prompt:document.querySelector('.w-prompt-label')?.textContent}))}));
  const before=await read(),wallet=before.profile.cash;
  assert.equal(startMission(before,MAYA_TAKE_MISSION_ID).ok,false);
  async function assertStillLocked(){
    const now=await read();
    assert.equal(now.profile.cash,wallet);
    assert.equal(now.progress.missionsCompleted.includes(maya),false);
    assert.equal(Boolean(now.world.story.flags['maya-terms-producer']),false);
    assert.equal(startMission(now,MAYA_TAKE_MISSION_ID).ok,false);
  }
  await openMaya();await padUntil(1,closePredicate);await assertStillLocked();
  await openMaya();await continueToTerms();await padUntil(1,closePredicate);await assertStillLocked();
  await openMaya();await continueToTerms();
  await page.screenshot({path:out+'/maya-terms-awaiting-confirmation.jpg',type:'jpeg',quality:70});
  await padUntil(0,closePredicate);
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),maya);
  const receipt=await read();
  assert.equal(receipt.world.story.flags['maya-terms-producer'],true);
  assert.equal(receipt.profile.cash,wallet+250);
  assert.equal(startMission(receipt,MAYA_TAKE_MISSION_ID).ok,true);
  await page.screenshot({path:out+'/maya-confirmed.jpg',type:'jpeg',quality:70});
  console.log('Completed live Maya conversation and verified confirmed producer receipt');
  // Continue directly in the actual Studio 808 scene; the predecessor #1246
  // separately verified Maya reload. This scene is not a supported positional
  // save checkpoint, so no fake interior teleport or re-entry is used.
  const continued=await read();
  assert.deepEqual(continued.progress.missionsCompleted,receipt.progress.missionsCompleted);
  assert.equal(continued.world.story.flags['maya-terms-producer'],true);
  assert.equal(continued.profile.cash,wallet+250);
  assert.equal(startMission(continued,MAYA_TAKE_MISSION_ID).ok,true);
  const beforeTake=await read(),takeCash=beforeTake.profile.cash,takeReleases=beforeTake.releases.length;
  assert.equal(startMission(beforeTake,CHAPTER_EIGHT_PRODUCER_MISSION).ok,false);
  await page.keyboard.press('p');
  const secondPhone=page.getByRole('dialog',{name:'Phone',exact:true});await secondPhone.waitFor();
  console.log('First Take phone '+(await secondPhone.innerText()).slice(0,2000));
  if(!await tracker.isVisible()){
    await secondPhone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
  }
  await tracker.waitFor();
  const nextTake=tracker.getByRole('button',{name:'Track next story · First Take',exact:true});
  if(!await nextTake.isVisible())await tracker.locator('summary').click();
  await nextTake.click();
  // Actual mission router either enters in place or points at the real door
  // from the restored checkpoint. No debug movement, scene start or bypass.
  if(await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene!=='scene-studio')){
    await prompt.getByText(/enter Studio 808 · First Take/i).waitFor();
    await padUntil(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-studio');
  }
  await walk(0,-.25);await walk(0,1.55);
  const seq=page.locator('.w-sequencer[aria-modal="true"]');
  const review=()=>seq.getByRole('button',{name:/Play it for Maya|Play again|Approved — save it/i});
  const saveSession=()=>seq.getByRole('button',{name:/^Save (session|the set)$/i});
  async function openTake(){
    await prompt.getByText(/work the console/i).waitFor();
    await padUntil(2,()=>!!document.querySelector('.w-sequencer[aria-modal="true"]'));
    await seq.waitFor();await page.locator('.w-sequencer[data-pad-ready]').waitFor();
    assert.equal(await review().isDisabled(),true);assert.equal(await saveSession().isDisabled(),true);
  }
  async function focusSeq(copy){
    // Existing controller advances through enabled controls in DOM order.
    // Compute shortest direction by observing the actual current focus, then
    // issue D-pad edges only; this never directly focuses or clicks controls.
    for(let step=0;step<60;step++){
      const info=await page.evaluate(copy=>{
        const scope=document.querySelector('.w-sequencer');
        const controls=[...scope.querySelectorAll('button,input,select,textarea,[tabindex]')].filter(e=>!e.disabled&&!e.closest('[hidden]')&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none');
        const label=e=>e?.getAttribute('aria-label')||e?.textContent?.trim()||'';
        const from=controls.indexOf(document.activeElement),to=controls.findIndex(e=>label(e).includes(copy));
        return {from,to,n:controls.length,current:label(document.activeElement)};
      },copy);
      if(info.to<0)throw Error('Missing enabled sequencer control '+copy+': '+JSON.stringify(info));
      if(info.to===info.from)return;
      const down=(info.to-info.from+info.n)%info.n,up=(info.from-info.to+info.n)%info.n;
      await padUntil(down<=up?13:12,old=>(document.activeElement?.getAttribute('aria-label')||document.activeElement?.textContent?.trim()||'')!==old,info.current);
    }
    throw Error('Controller could not focus '+copy);
  }
  async function tapStep(){
    await focusSeq('Kick step 2');const before=await seq.getByRole('button',{name:'Kick step 2'}).getAttribute('aria-pressed');
    await padUntil(0,before=>document.querySelector('[aria-label="Kick step 2"]').getAttribute('aria-pressed')!==before,before);
  }
  async function playReview(){
    await focusSeq('▶ Play');await padUntil(0,()=>document.activeElement?.textContent?.includes('Stop'));
    await page.waitForFunction(()=>[...document.querySelectorAll('.w-sequencer button')].some(b=>/Play it for Maya/.test(b.textContent)&&!b.disabled),null,{timeout:30000});
    await focusSeq('Play it for Maya');await padUntil(0,()=>document.activeElement?.textContent?.includes('Approved'));
    assert.equal(await saveSession().isDisabled(),false);
  }
  await openTake();
  await padUntil(1,()=>!document.querySelector('.w-sequencer'));
  let interim=await read();assert.equal(interim.profile.cash,takeCash);assert.equal(interim.releases.length,takeReleases);assert.equal(interim.progress.missionsCompleted.includes(MAYA_TAKE_MISSION_ID),false);
  await openTake();await tapStep();await playReview();
  await tapStep();assert.equal(await review().isDisabled(),true);assert.equal(await saveSession().isDisabled(),true);
  interim=await read();assert.equal(interim.profile.cash,takeCash);assert.equal(interim.releases.length,takeReleases);
  await playReview();
  await page.screenshot({path:out+'/first-take-reviewed.jpg',type:'jpeg',quality:70});
  await focusSeq(await saveSession().innerText());await padUntil(0,()=>!document.querySelector('.w-sequencer'));
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),MAYA_TAKE_MISSION_ID);
  const take=await read();assert.equal(take.profile.cash,takeCash+420);assert.equal(take.releases.length,takeReleases+1);
  assert.equal(take.releases.at(-1).status,'master');
  const finalTake=await read();assert.equal(finalTake.profile.cash,takeCash+420);assert.equal(finalTake.releases.length,takeReleases+1);
  assert.equal(finalTake.world.story.flags['maya-terms-producer'],true);
  assert.equal(startMission(finalTake,CHAPTER_EIGHT_PRODUCER_MISSION).ok,true);
  assert.equal(startMission(finalTake,CHAPTER_EIGHT_ARTIST_MISSION).ok,false);
  const creditCash=finalTake.profile.cash,creditMasters=structuredClone(finalTake.releases);
  await page.keyboard.press('p');
  const creditPhone=page.getByRole('dialog',{name:'Phone',exact:true});await creditPhone.waitFor();
  if(!await tracker.isVisible())await creditPhone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
  await tracker.waitFor();
  const creditNext=tracker.getByRole('button',{name:'Track next story · The Credit',exact:true});
  if(!await creditNext.isVisible())await tracker.locator('summary').click();
  await creditNext.click();
  await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugState.missionId===id,CHAPTER_EIGHT_PRODUCER_MISSION);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene),'scene-studio');
  const scoped=page.locator('.w-dialogue[data-pad-choice]:not([hidden])');
  const objective=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState.objective);
  async function creditOpen(promptText){
    await prompt.getByText(promptText).waitFor();
    await padUntil(2,()=>!!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
    await page.locator('.w-dialogue[data-pad-ready]:not([hidden])').waitFor();
  }
  async function advanceCredit(){
    const old=await scoped.innerText();
    await padUntil(0,old=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')||
      document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')?.innerText!==old,old);
  }
  async function noCredit(step){
    const snap=await read();assert.equal(await objective(),step);
    assert.equal(snap.profile.cash,creditCash);assert.deepEqual(snap.releases,creditMasters);
    assert.equal(snap.progress.missionsCompleted.includes(CHAPTER_EIGHT_PRODUCER_MISSION),false);
    for(const flag of ['producer-fee','producer-points','producer-credit-shared'])assert.equal(Boolean(snap.world.story.flags[flag]),false);
  }
  await creditOpen(/hear the session/i);await padUntil(1,closePredicate);
  await noCredit('m8-cut-the-side');assert.equal(await seq.count(),0);
  await creditOpen(/hear the session/i);await advanceCredit();await advanceCredit();await advanceCredit();
  await seq.waitFor();await page.locator('.w-sequencer[data-pad-ready]').waitFor();
  assert.equal(await review().isDisabled(),true);assert.equal(await saveSession().isDisabled(),true);
  await tapStep();await playReview();await focusSeq(await saveSession().innerText());await padUntil(0,()=>!document.querySelector('.w-sequencer'));
  await noCredit('m8-otis-listens');
  await walk(3.05,-1.0);
  await creditOpen(/hear what Otis said/i);await padUntil(1,closePredicate);await noCredit('m8-otis-listens');
  await creditOpen(/hear what Otis said/i);await advanceCredit();await padUntil(1,closePredicate);await noCredit('m8-otis-listens');
  await creditOpen(/hear what Otis said/i);await advanceCredit();await advanceCredit();
  await noCredit('m8-sign-the-line');
  // Release the synthetic direction on the real controller-generated focus
  // event, preventing slow-render held-repeat overshoot without injecting focus.
  async function focusCredit(copy){
    await page.evaluate(copy=>new Promise((resolve,reject)=>{
      if(document.activeElement?.textContent?.includes(copy)){resolve();return;}
      const button=window.__mayaPad.buttons[13];let timer;
      const stop=()=>{Object.assign(button,{pressed:false,value:0,touched:false});clearTimeout(timer);document.removeEventListener('focusin',focus,true);};
      const focus=e=>{if(e.target?.textContent?.includes(copy)){stop();resolve();}};
      document.addEventListener('focusin',focus,true);
      timer=setTimeout(()=>{stop();reject(Error('Controller did not reach '+copy));},15000);
      Object.assign(button,{pressed:true,value:1,touched:true});
    }),copy);
    assert.ok((await page.evaluate(()=>document.activeElement?.textContent||'')).includes(copy));
    await page.waitForTimeout(350);
  }
  async function creditChoice(){
    await creditOpen(/sign the producer line/i);
    await focusCredit('Take two points');await focusCredit('Share the credit with Maya');
    await padUntil(0,()=>document.activeElement?.textContent?.includes('Finish'));
  }
  await creditChoice();await padUntil(1,closePredicate);await noCredit('m8-sign-the-line');
  await creditChoice();
  await page.screenshot({path:out+'/credit-awaiting-final-confirmation.jpg',type:'jpeg',quality:70});
  await padUntil(0,closePredicate);
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),CHAPTER_EIGHT_PRODUCER_MISSION);
  const credit=await read();assert.equal(credit.profile.cash,creditCash+750);
  assert.equal(credit.releases.length,creditMasters.length+1);
  assert.deepEqual(credit.releases.slice(0,creditMasters.length),creditMasters);
  assert.equal(credit.releases.at(-1).status,'master');
  assert.equal(credit.world.story.flags['producer-credit-shared'],true);
  await page.screenshot({path:out+'/credit-confirmed.jpg',type:'jpeg',quality:70});
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  const finalCredit=await read();assert.equal(finalCredit.profile.cash,creditCash+750);
  assert.deepEqual(finalCredit.releases,credit.releases);
  assert.deepEqual(finalCredit.progress.missionsCompleted,credit.progress.missionsCompleted);
  assert.equal(finalCredit.world.story.flags['producer-credit-shared'],true);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await writeFile(out+'/legacy-campaign-tracker.json',JSON.stringify({
    visibleCanonicalChapters:13, canonicalCast:20, nativeMission:maya,
    actualSyntheticXbox:true,controllerCancellationTwice:true,controllerDpadTermsAndFinish:true,walkPath:path,
    firstTakeLockedUntilConfirmed:true,firstTakeAvailableAfterConfirmation:true,walletBefore:wallet,walletAfter:continued.profile.cash,
    storyAudioNotPlayed:true,firstTakeCompleted:true,firstTakeCancellationNoReward:true,firstTakeEditInvalidatedApproval:true,
    firstTakeCashBefore:takeCash,firstTakeCashAfter:finalTake.profile.cash,masterCountBefore:takeReleases,masterCountAfter:finalTake.releases.length,
    actualProducerCredit:true,privateSidePendingUntilConfirmation:true,briefCancelledNoProgress:true,reviewCancelledTwiceNoProgress:true,creditCancelledNoProgress:true,creditChoice:'producer-credit-shared',creditCashBefore:creditCash,creditCashAfter:finalCredit.profile.cash,creditMastersBefore:creditMasters.length,creditMastersAfter:finalCredit.releases.length,priorMasterUnchanged:true,
    from:'Routed from real Missions tracker to the Studio 808 entrance', nativeChoice:'terms-producer',
    ordinaryContinue:true, positionContinuityNotClaimed:true, seeded:'Previously completed freight, facing the exterior entrance',
    untouchedRegularCareer:true,
  },null,2));
  console.log('PASS native Xbox The Credit review and shared line '+JSON.stringify({path,creditCashBefore:creditCash,creditCashAfter:finalCredit.profile.cash,creditMastersBefore:creditMasters.length,creditMastersAfter:finalCredit.releases.length,priorMasterUnchanged:true,reviewCancellationTwice:true,creditCancellation:true,choice:'producer-credit-shared'}));
} finally { await browser.close(); }
