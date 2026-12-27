/** Targeted zero-mouse menu seam in the actual World. Seeded post-Credit
 * career at real Studio 808 frontage; no keyboard/pointer/focus injection,
 * no debug transforms or freight redo. Start is the actual Pause binding;
 * Y retains its authored photo/vehicle exit behavior. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { venueById } from '../src/world/venues.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID } from '../src/world/maya-story.js';
import { CHAPTER_EIGHT_PRODUCER_MISSION } from '../src/world/chapter-eight.js';
import { CHAPTER_NINE_PRODUCER_MISSION } from '../src/world/chapter-nine.js';
import { startMission } from '../src/world/progression.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-menu-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Xbox Menu QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market','m6-01-airport-freight',MAYA_INTRO_MISSION_ID,MAYA_TAKE_MISSION_ID,CHAPTER_EIGHT_PRODUCER_MISSION];
save.releases=[{id:'qa-first-take',title:'QA First Take',bpm:92,pattern:null,notes:'Seeded private metadata only',status:'master',createdAt:30},{id:'qa-credit',title:'QA Credit',bpm:92,pattern:null,notes:'Seeded private metadata only',status:'master',createdAt:31}];
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
save.world.story={...save.world.story,flags:{...save.world.story?.flags,'signature-own':true,'maya-terms-producer':true,'producer-credit-shared':true}};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const door=venueById('studio-808').entrance;
const fixture=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',player:{x:door.x,z:door.z+1.4,y:0,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox zero mouse QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__menuProofPad=pad;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
  await neutral();
 }
 // Controller general menu path enumerates visible controls in DOM order.
 // Match a required target within the actual surface, then move solely by
 // D-pad focus events; never set focus or click ourselves.
 async function target(copy,scope,deadline=Infinity){
  for(let tries=0;tries<180;tries++){
   if(Date.now()>=deadline)throw Error('Controller target deadline '+copy);
   const info=await page.evaluate(({copy,scope})=>{
    const root=scope?document.querySelector(scope):document;
    const controls=[...root.querySelectorAll('button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(e=>!e.disabled&&e.getAttribute('aria-hidden')!=='true'&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length&&(()=>{for(let p=e.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open&&!Array.from(p.children).find(x=>x.tagName==='SUMMARY')?.contains(e))return false;}return true;})());
    const label=e=>(e?.getAttribute('aria-label')||e?.textContent||'').trim().replace(/\s+/g,' ');
    const regex=new RegExp(copy,'i'),to=controls.findIndex(e=>(!scope||e.closest(scope))&&regex.test(label(e)));
    return {from:controls.indexOf(document.activeElement),to,n:controls.length,focus:label(document.activeElement),labels:controls.map(label).slice(0,45)};
   },{copy,scope});
   if(info.to<0)throw Error('No visible target '+copy+' '+JSON.stringify(info));
   if(info.to===info.from){trail.push({copy,actualFocus:info.focus,method:'normal D-pad edges'});return;}
   const down=info.from<0?0:(info.to-info.from+info.n)%info.n,up=info.from<0?1:(info.from-info.to+info.n)%info.n;
   const index=down<=up?13:12;
   let focused;
   const edgeTimeout=Math.min(15000,deadline-Date.now());if(edgeTimeout<=0)throw Error('Controller target deadline '+copy);
   try{focused=await page.evaluate(({index,edgeTimeout})=>new Promise((resolve,reject)=>{
    const button=window.__menuProofPad.buttons[index];let timer;
    const previous=document.activeElement;
    const release=()=>Object.assign(button,{pressed:false,value:0,touched:false});
    const cleanup=()=>{release();clearTimeout(timer);document.removeEventListener('focusin',next,true);};
    const next=e=>{if(e.target!==previous){cleanup();resolve((e.target.getAttribute('aria-label')||e.target.textContent||'').trim().slice(0,160));}};
    document.addEventListener('focusin',next,true);
    timer=setTimeout(()=>{cleanup();reject(Error('Normal D-pad edge did not move focus'));},edgeTimeout);
    Object.assign(button,{pressed:true,value:1,touched:true});
   }),{index,edgeTimeout});}catch(error){console.log('FOCUS STALL '+JSON.stringify({copy,scope,info,direction:index===13?'down':'up',trail:trail.slice(-12),actual:await page.evaluate(()=>({focus:document.activeElement?.outerHTML?.slice(0,700),phone:document.querySelector('.w-phone:not([hidden])')?.innerText?.slice(0,1400)}))}));await page.screenshot({path:out+'/focus-stall.jpg',type:'jpeg',quality:65});throw error;}
   trail.push({direction:index===13?'down':'up',focus:focused});await neutral();
  }
  throw Error('Target not reached: '+copy);
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
 await target('^Continue',null);
 await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-district');
 const before=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
 await target('^Phone$','.w-pause');
 await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
 await target('^Missions(?:, [0-9]+ waiting)?$','.w-phone');
 await press(0,()=>!!document.querySelector('[data-campaign-tracker]'));
 // Navigate past the actual collapsed Release library and back, proving
 // the hidden input cannot trap the controller and the underlying HUD is not
 // included in the phone's focus route.
 await target('^Route back to Chester$','.w-phone');
 await target('^Campaign & cast tracker$','.w-phone');
 assert.ok(trail.some(x=>x.focus==='The Dark Days · Release library'));
 assert.equal(trail.some(x=>x.focus==='TGG World play area'||x.focus?.startsWith('STUDIO · OPTIMIZED')),false);
 await press(0,()=>!!document.querySelector('[data-campaign-tracker][open] [data-campaign-mission]'));
 await page.screenshot({path:out+'/controller-tracker.jpg',type:'jpeg',quality:70});
 await target('^Track next story · The Executive Room$','.w-phone');
 await press(0,()=>!document.querySelector('.w-phone:not([hidden])'));
 await page.waitForFunction(()=>/enter Studio 808 · The Executive Room/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
 const approach=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 assert.equal(approach.scene,'scene-district');assert.ok(Math.hypot(approach.player.x-door.x,approach.player.z-(door.z+1.4))<.5);
 await page.screenshot({path:out+'/controller-entrance-prompt.jpg',type:'jpeg',quality:70});
 await press(2,id=>{try{const s=window.__TGG_WORLD__?.session;return s?.debugState?.missionId===id&&s.debugPose().scene==='scene-studio';}catch{return false;}},CHAPTER_NINE_PRODUCER_MISSION,95000);
  const path=[];
  async function walk(x,z){
    const result=await page.evaluate(async({x:tx,z:tz})=>{
      const s=window.__TGG_WORLD__.session,axes=window.__menuProofPad.axes,start=performance.now();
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
    await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:true,value:1,touched:true}),index);
    try{await page.waitForFunction(predicate,arg,{timeout:20000});}
    finally{await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
    await page.waitForTimeout(450);
  }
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

 const prompt=page.locator('.w-prompt:not(.hidden)');
 const scoped=page.locator('.w-dialogue[data-pad-choice]:not([hidden])');
 const closePredicate=()=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])');
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const objective=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState.objective);
 const wallet=before.profile.cash, masters=before.releases;
 assert.equal(startMission({...before,progress:{...before.progress,missionsCompleted:before.progress.missionsCompleted.filter(id=>id!==CHAPTER_EIGHT_PRODUCER_MISSION)}},CHAPTER_NINE_PRODUCER_MISSION).ok,false);
 async function openTalk(pattern){
   await prompt.getByText(pattern).waitFor();
   await padUntil(2,()=>!!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
   await page.locator('.w-dialogue[data-pad-ready]:not([hidden])').waitFor();
 }
 async function advance(){
   const old=await scoped.innerText();
   await padUntil(0,old=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')||
      document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')?.innerText!==old,old);
 }
 async function unchanged(step){
   const snap=await read();assert.equal(await objective(),step);
   assert.equal(snap.profile.cash,wallet);assert.deepEqual(snap.releases,masters);
   assert.equal(snap.progress.missionsCompleted.includes(CHAPTER_NINE_PRODUCER_MISSION),false);
   for(const flag of ['producer-exec-crown','producer-collective','producer-hired-gun'])assert.equal(Boolean(snap.world.story.flags[flag]),false);
 }
 await walk(0,-.25);await walk(0,1.55);
 await openTalk(/hear the session/i);await padUntil(1,closePredicate);await unchanged('m9-cut-the-house');assert.equal(await seq.count(),0);
 await openTalk(/hear the session/i);await advance();await advance();await advance();
 await seq.waitFor();await page.locator('.w-sequencer[data-pad-ready]').waitFor();
 assert.equal(await review().isDisabled(),true);assert.equal(await saveSession().isDisabled(),true);
 await tapStep();await playReview();await focusSeq(await saveSession().innerText());await padUntil(0,()=>!document.querySelector('.w-sequencer'));
 await unchanged('m9-hear-crown');await walk(3.05,-1.0);
 await openTalk(/take Voss.s call/i);await padUntil(1,closePredicate);await unchanged('m9-hear-crown');
 await openTalk(/take Voss.s call/i);await advance();await padUntil(1,closePredicate);await unchanged('m9-hear-crown');
 await openTalk(/take Voss.s call/i);await advance();await advance();await unchanged('m9-take-the-desk');
 let choiceAttempt=0;
 async function choice(){
   await openTalk(/answer the offer/i);
   // The authored producer offer is already a one-beat branch. Never press A
   // just to wait for its first focused option: that A can select it instead.
   const attempt=++choiceAttempt,deadline=Date.now()+20000;
   const observe=()=>page.evaluate(()=>({
     focus:document.activeElement?.outerHTML?.slice(0,800),
     dialogue:document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')?.outerHTML?.slice(0,6000),
     objective:window.__TGG_WORLD__?.session?.debugState?.objective,
     sequencerPresent:!!document.querySelector('.w-sequencer'),
     consolePresent:!!document.querySelector('.w-console'),
     pad:window.__menuProofPad?.buttons.map(b=>b.pressed),
   }));
   const evidence={attempt,before:await observe(),firstChoiceFocused:false};
   const remain=()=>{const ms=deadline-Date.now();assert.ok(ms>0,'Original 20s choice focus deadline');return ms;};
   try{
     await page.waitForFunction(()=>{
       const d=document.querySelector('.w-dialogue[data-pad-choice][data-pad-ready]:not([hidden])');
       const choices=[...d?.querySelectorAll('.w-choice')??[]].filter(b=>!b.disabled&&b.getClientRects().length);
       return choices.length===3&&choices[0].textContent.includes('Take the desk at Crown')&&choices[1].textContent.includes('Build the collective instead')&&choices[2].textContent.includes('Stay a hired gun');
     },null,{timeout:remain()});
     const isFirst=()=>document.activeElement?.textContent?.includes('Take the desk at Crown');
     if(!await page.evaluate(isFirst))await target('^Take the desk at Crown','.w-dialogue',deadline);
     await page.waitForFunction(isFirst,null,{timeout:remain()});
     evidence.firstChoiceFocused=true;
     evidence.after=await observe();
     await target('Build the collective instead','.w-dialogue');
     await padUntil(0,()=>document.activeElement?.textContent?.includes('Finish'));
   }catch(error){
     evidence.failure=String(error);evidence.actual=await observe();
     await writeFile(out+'/executive-choice-failure-'+attempt+'.json',JSON.stringify(evidence,null,2));
     await page.screenshot({path:out+'/executive-choice-failure-'+attempt+'.jpg',type:'jpeg',quality:70});
     throw error;
   }
   await writeFile(out+'/executive-choice-observation-'+attempt+'.json',JSON.stringify(evidence,null,2));
 }
 await choice();await padUntil(1,closePredicate);await unchanged('m9-take-the-desk');
 await choice();await page.screenshot({path:out+'/executive-choice.jpg',type:'jpeg',quality:70});
 await padUntil(0,closePredicate);
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),CHAPTER_NINE_PRODUCER_MISSION);
 const final=await read();assert.equal(final.profile.cash,wallet+1100);assert.equal(final.releases.length,masters.length+1);
 assert.deepEqual(final.releases.slice(0,masters.length),masters);assert.equal(final.releases.at(-1).status,'master');
 assert.equal(final.world.story.flags['producer-collective'],true);
 await page.screenshot({path:out+'/executive-confirmed.jpg',type:'jpeg',quality:70});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();await target('^Continue',null);
 await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
 const restored=await read();assert.equal(restored.profile.cash,wallet+1100);assert.deepEqual(restored.releases,final.releases);
 assert.deepEqual(restored.progress.missionsCompleted,final.progress.missionsCompleted);assert.equal(restored.world.story.flags['producer-collective'],true);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,syntheticXboxOnly:true,keyboardOrPointerInputInjected:false,seededPostCredit:true,privateMasterMetadataOnly:true,storyAudioNotPlayed:true,normalStartPausePhoneTracker:true,actualStudioEntranceX:true,walkPath:path,briefCancelledNoProgress:true,callCancelledTwiceNoProgress:true,offerCancelledNoProgress:true,selected:'producer-collective',walletBefore:wallet,walletAfter:restored.profile.cash,mastersBefore:masters.length,mastersAfter:restored.releases.length,priorMastersUnchanged:true,ordinarySaveUntouched:true};
 await writeFile(out+'/executive-room-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS Executive Room '+JSON.stringify(receipt));
}finally{await browser.close();}
