import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL('http://127.0.0.1:41985/world.html');
base.searchParams.set('mission-preview','digital-mindset');
const qa='tgg-world:qa:digital-mindset:saves:v1',live='tgg-world:saves:v1';
const all={};
const browser=await chromium.launch({
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage']});
async function branch({choice,dir,cue,name}){
 const page=await browser.newPage({viewport:{width:640,height:480},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 page.setDefaultTimeout(65000);
 const cdp=await page.context().newCDPSession(page);
 const errors=[],media=[],stages={};all[choice]={stages,errors,media};
 const tap=x=>page.getByRole('button',{name:x,exact:typeof x==='string'}).first().tap();
 const wait=(f,a)=>page.waitForFunction(f,a,{timeout:65000});
 const inspect=()=>page.evaluate(({qa,live})=>{
   const w=window.__TGG_WORLD__,slot=JSON.parse(localStorage.getItem(qa))?.slots?.[0];
   const liveSlot=localStorage.getItem(live);
   return {context:w?.session.digitalMindsetContext(),pose:w?.session.debugPose(),slotId:slot?.profile?.id,
     hour:w?.session.debugState.hour,prompt:document.querySelector('.w-prompt-label')?.textContent,
     mission:slot?.world.musicMissions?.['digital-mindset'],nav:slot?.world.phone?.nav,
     cash:slot?.profile.cash,booking:slot?.world.venues?.['studio-808']?.booking??null,
     tracks:slot?.world.music?.tracks??[],ledger:slot?.world.music?.ledger??[],
     maya:slot?.world.phone?.threads.find(t=>t.contactId==='maya-osei')?.messages.map(m=>m.text),
     takeHeading:document.querySelector('.w-take-heading')?.textContent??null,
     liveUnchanged:liveSlot==='isolated-live-slot-sentinel'};
 },{qa,live});
 const keep=async label=>{
   const v=await inspect();stages[label]=v;console.log('Q685',choice,label,JSON.stringify(v));
   await writeFile('../browser-receipt.json',JSON.stringify(all,null,2));return v;
 };
 let active=false;
 const setStick=async(x=0,y=0)=>{
   if(!x&&!y){
     if(active)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     active=false;return;
   }
   const r=await page.locator('.w-stick').boundingBox();
   assert.ok(r);
   await cdp.send('Input.dispatchTouchEvent',{type:active?'touchMove':'touchStart',
     touchPoints:[{id:1,x:r.x+r.width/2+x*r.width*.42,y:r.y+r.height/2+y*r.width*.42}]});
   active=true;
 };
 try{
   await page.route('**/*',r=>{
     const url=new URL(r.request().url());
     if(/\.(mp3|wav)(?:$|\?)/i.test(url.pathname)||r.request().resourceType()==='media'){media.push(url.pathname);return r.abort();}
     return url.origin===base.origin?r.continue():r.abort();
   });
   page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',choice,e.message);});
   await page.goto(base.href,{waitUntil:'domcontentloaded'});
   await page.evaluate(live=>localStorage.setItem(live,'isolated-live-slot-sentinel'),live);
   await tap(/^start a new life/i);
   await page.getByLabel('Character name').first().fill(name);
   await tap(/^continue$/i);
   await page.locator('.w-card-choice').first().tap();
   await tap(/^continue$/i);
   await tap(/^continue$/i);
   await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
   await tap(/^continue$/i);
   await tap(/^start career$/i);
   await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
   await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
   await wait(()=>window.__TGG_WORLD__?.session?.digitalMindsetContext().inChester);
   await tap('Studio text · Digital Mindset');
   await page.getByText('Maya · Studio 808',{exact:true}).waitFor();
   await tap('Accept studio invite');
   await tap('Close');
   const invite=await keep('maya-invite-via-ui');
   assert.equal(invite.mission.step,'drive');
   assert.equal(invite.maya.filter(t=>t.includes('Studio 808')).length,1);
   // Stage only the curb outside; do not call enterVenue or skip the door.
   await page.evaluate(()=>{
     const s=window.__TGG_WORLD__.session;
     s.applyDisplayProfile('mobile-low',{silent:true});
     s.enterScene('scene-district',{spawn:{x:-124,z:-115,heading:0}});
     s.debugSetHour(12);
   });
   await wait(()=>/enter Studio 808 · Digital Mindset/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
   const curb=await keep('midday-appointment-door');
   assert.equal(curb.pose.scene,'scene-district');
   assert.ok(curb.hour>=12&&curb.hour<13);
   await page.locator('.w-touch-btn.interact').tap();
   await wait(()=>window.__TGG_WORLD__?.session?.digitalMindsetContext().insideStudio);
   const inside=await keep('venue-entered-through-normal-act');
   assert.equal(inside.context.atDesk,false);
   // Walk all the way from the interior entrance to the natural desk approach.
   const limit=Date.now()+60000;
   try{
     while(Date.now()<limit){
      const p=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;
        return {p:s.debugPose().player,here:s.digitalMindsetContext()};});
      if(p.here.atDesk)break;
      const dx=-p.p.x,dz=-4.0-p.p.z,d=Math.hypot(dx,dz);
      if(d<.12)break;
      const h=p.p.yaw+p.p.orbitYaw,amount=Math.min(.60,Math.max(.20,d*.8));
      await setStick((-dx*Math.cos(h)+dz*Math.sin(h))*amount/d,-(dx*Math.sin(h)+dz*Math.cos(h))*amount/d);
      await page.waitForTimeout(65);
     }
   }finally{await setStick();}
   const reached=await keep('walked-from-door-to-desk');
   assert.equal(reached.context.atDesk,true);
   assert.ok(inside.pose.player.z-reached.pose.player.z>8);
   await tap('Digital Mindset · open desk');await tap('Sit at the desk');
   await page.getByText('The story can be completed without playing the song.',{exact:true}).waitFor();
   assert.ok(await page.getByRole('button',{name:'Play Digital Mindset',exact:true}).isDisabled());
   await tap(choice==='tell'?'Tell her: I know what happens when I go back':'Keep it in the work: Let me show you what I kept');
   const arranged=await keep('silent-story-choice');
   assert.deepEqual(arranged.mission,{step:'arrange',choice});
   await page.getByLabel('Session cue in seconds').fill('198');
   await tap('Save Session');
   await page.getByText('Choose a cue from 0 to 197 seconds.',{exact:true}).waitFor();
   assert.equal((await inspect()).mission.step,'arrange');
   await page.getByLabel('Session cue in seconds').fill(String(cue));
   await page.getByLabel('Session direction').selectOption(dir);
   await tap('Save Session');
   await page.getByText(name+' · Digital Mindset',{exact:true}).waitFor();
   const saved=await keep('saved-silent-story');
   assert.deepEqual(saved.mission,{step:'complete',choice,session:{title:name+' · Digital Mindset',artist:'Yung Superstar',cue,direction:dir},producer:'maya-osei'});
   assert.equal(saved.maya.filter(t=>t.includes('I saved your number')).length,1);
   assert.ok(saved.liveUnchanged);
   // Keep the same disposable career for the separate paid Studio 808 side.
   const menuPrompt=rx=>wait((pattern)=>new RegExp(pattern,'i').test(document.querySelector('.w-prompt-label')?.textContent||''),rx.source);
   const act=()=>page.locator('.w-touch-btn.interact').tap();
   const walk=async(x,z,stop)=>{
     const limit=Date.now()+65000;
     try{
       while(Date.now()<limit){
         const p=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;
           return {p:s.debugPose().player,ctx:s.digitalMindsetContext()};});
         const dx=x-p.p.x,dz=z-p.p.z,d=Math.hypot(dx,dz);
         if(stop(p,d)||d<.17)return;
         const h=p.p.yaw+p.p.orbitYaw,k=Math.min(.60,Math.max(.20,d*.8));
         await setStick((-dx*Math.cos(h)+dz*Math.sin(h))*k/d,-(dx*Math.sin(h)+dz*Math.cos(h))*k/d);
         await page.waitForTimeout(65);
       }
     }finally{await setStick();}
     throw Error('Walk target timeout: '+JSON.stringify({x,z}));
   };
   await tap('Close');
   await walk(0,7.70,(p,d)=>p.ctx.inDistrict||d<.3);
   if(!(await page.evaluate(()=>window.__TGG_WORLD__.session.digitalMindsetContext().inDistrict))){
     await menuPrompt(/leave Studio 808/);
     await act();
   }
   await wait(()=>window.__TGG_WORLD__.session.digitalMindsetContext().inDistrict);
   await keep('ordinary-exit-back-outside');
   const enterWithoutSideJob=async()=>{
     await menuPrompt(/Press E to (?:enter Studio 808|take the .*Studio 808)/);
     if(await page.locator('.w-prompt-label').filter({hasText:/take the/i}).count()){
       await page.locator('button[title="Phone (P)"]').tap();
       const app=page.locator('button.w-home-app[data-app="jobs"]:visible').first();
       if(!(await app.isVisible()))await tap('Phone home');
       await app.tap();
       const pass=page.locator('.w-job-row.stacked').filter({hasText:/Studio 808/i}).getByRole('button',{name:'Pass',exact:true}).first();
       for(let n=0;n<6 && await pass.isVisible();n++)await pass.tap();
       await keep('optional-job-passed-by-phone');
       await tap('Close phone');
       await menuPrompt(/Press E to enter Studio 808/);
     }
     await act();
     await wait(()=>window.__TGG_WORLD__.session.digitalMindsetContext().insideStudio);
   };
   // Stage only the exterior booking desk. Booking interaction, room re-entry,
   // floor movement and reward settlement continue through gameplay controls.
   await page.evaluate(()=>{
     const s=window.__TGG_WORLD__.session;
     s.debugTeleport(-117.4,-113.2,0);
     s.debugSetHour(21);
   });
   await menuPrompt(/book Studio 808/);
   await act();
   const option=page.getByRole('button',{name:/Two hours.*180/i});
   for(let n=0;n<4 && !(await option.isVisible());n++){
     await page.locator('.w-dialogue-foot button').filter({hasText:/Continue/i}).first().tap();
   }
   await option.tap();
   await page.locator('.w-dialogue-foot button').filter({hasText:/Finish/i}).first().tap();
   await wait(qa=>JSON.parse(localStorage.getItem(qa)).slots[0].world.venues['studio-808']?.booking?.status==='booked',qa);
   const booked=await keep('paid-booked-180');
   assert.equal(booked.cash,saved.cash-180);
   assert.equal(booked.tracks.length,saved.tracks.length);
   assert.deepEqual(booked.mission,saved.mission);
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(-124,-115,0));
   await enterWithoutSideJob();
   await walk(0,-4.10,(p,_d)=>p.ctx.atDesk);
   await menuPrompt(/cut the midnight session/);
   const perform=async decision=>{
     await act();
     await page.getByRole('heading',{name:'Pick the beat',exact:true}).waitFor();
     // QA controls only the lane's time source; hit/mix/review actions are
     // native browser keyboard input and the real save code settles them.
     await page.evaluate(()=>{
       const actual=performance.now.bind(performance);
       window.__Q685_LANE_CLOCK=actual();
       Object.defineProperty(performance,'now',{configurable:true,value:()=>window.__Q685_LANE_CLOCK??actual()});
     });
     try{
       await tap(/^Start the take/);
       const lane=await page.locator('.w-take-lane').evaluate(el=>({start:Number(el.dataset.startAt),step:Number(el.dataset.stepMs)}));
       for(let i=0;i<12;i++){
         await page.evaluate(t=>{window.__Q685_LANE_CLOCK=t;},lane.start+i*lane.step);
         await page.keyboard.press('Space');
       }
       await page.getByText('12 / 12',{exact:true}).waitFor();
       await page.evaluate(t=>{window.__Q685_LANE_CLOCK=t;},lane.start+lane.step*12+2000);
       const mix=page.getByRole('button',{name:/^Print the mix/});
       await mix.tap();
       await page.getByRole('heading',{name:'Review the take',exact:true}).waitFor();
       await page.locator('.w-take-grade.grade-S').waitFor();
       const beforeDecision=await keep(decision==='discard'?'review-before-discard':'review-before-keep');
       assert.equal(beforeDecision.cash,booked.cash);
       assert.equal(beforeDecision.booking.status,'booked');
       assert.equal(beforeDecision.tracks.length,booked.tracks.length);
       assert.deepEqual(beforeDecision.mission,saved.mission);
       const action=page.getByRole('button',{name:decision==='discard'?'Discard this take':'Keep this take',exact:true});
       await action.tap();
       await page.getByRole('heading',{name:'Review the take',exact:true}).waitFor({state:'hidden'});
     }finally{
       await page.evaluate(()=>{delete performance.now;delete window.__Q685_LANE_CLOCK;});
     }
   };
   await keep('paid-entry-and-console-ready');
   await perform('discard');
   const discarded=await keep('discarded-booking-still-open');
   assert.equal(discarded.booking.status,'booked');
   assert.equal(discarded.cash,booked.cash);
   assert.deepEqual(discarded.tracks,booked.tracks);
   assert.deepEqual(discarded.mission,saved.mission);
   await perform('keep');
   await wait(qa=>JSON.parse(localStorage.getItem(qa)).slots[0].world.music?.tracks?.length===1,qa);
   const kept=await keep('kept-s-single-master');
   assert.equal(kept.cash,booked.cash+316);
   assert.equal(kept.booking.status,'played');
   assert.equal(kept.booking.record.take.grade,'S');
   assert.equal(kept.tracks[0].status,'unreleased');
   assert.equal(kept.tracks[0].release,null);
   assert.deepEqual(kept.ledger,[]);
   assert.deepEqual(kept.mission,saved.mission);
   await page.reload({waitUntil:'domcontentloaded'});
   await tap(/^continue\b/i);
   await wait(()=>Boolean(window.__TGG_WORLD__?.session));
   await tap('Digital Mindset · saved');
   await page.getByText(name+' · Digital Mindset',{exact:true}).waitFor();
   await page.getByText('Cue '+cue+'s · '+(dir==='raw'?'Keep it raw':'Clean it up'),{exact:true}).waitFor();
   const resumed=await keep('continue-verified');
   assert.deepEqual(resumed.mission,saved.mission);
   assert.deepEqual(resumed.maya,kept.maya);
   assert.equal(resumed.cash,kept.cash);
   assert.deepEqual(resumed.booking,kept.booking);
   assert.deepEqual(resumed.tracks,kept.tracks);
   assert.deepEqual(resumed.ledger,[]);
   // Exercise the real console on Continue again; it must not reopen/play/pay.
   await tap('Close');
   await page.evaluate(()=>{
     const s=window.__TGG_WORLD__.session;
     if(s.debugState.sceneId!=='scene-district')s.enterScene('scene-district',{spawn:{x:-124,z:-115,heading:0}});
     else s.debugTeleport(-124,-115,0);
     s.debugSetHour(22);
   });
   await enterWithoutSideJob();
   await walk(0,-4.10,(p,_d)=>p.ctx.atDesk);
   await act();
   const duplicate=await keep('console-revisited-after-continue');
   assert.equal(duplicate.cash,kept.cash);
   assert.deepEqual(duplicate.booking,kept.booking);
   assert.deepEqual(duplicate.tracks,kept.tracks);
   assert.equal(await page.locator('.w-take').count(),0);
   await tap('Digital Mindset · saved');
   assert.equal(resumed.slotId,saved.slotId);
   assert.ok(resumed.liveUnchanged);
   assert.deepEqual(media,[]);
   assert.deepEqual(errors,[]);
   await page.screenshot({path:'../'+choice+'-continue.png'});
 }catch(e){await keep('failed').catch(()=>{});await page.screenshot({path:'../'+choice+'-failed.png'}).catch(()=>{});throw e;}
 finally{await page.close();}
}
try{
 await branch({choice:'tell',dir:'raw',cue:36,name:'Studio Combined QA'});
 console.log('PASS_STUDIO808_SILENT_STORY_DISCARD_KEEP_AND_CONTINUE_ONE_SAVE');
}finally{await browser.close();}
