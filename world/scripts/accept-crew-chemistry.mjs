import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';

const entry=new URL(process.argv[2]||'http://127.0.0.1:48876/world.html');
assert.equal(entry.hostname,'127.0.0.1');
entry.searchParams.set('qa','family-house');
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-not-touched-by-crew-chemistry-qa';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Crew Chemistry QA'}),backgroundId:'graft',careerId:'producer',now:1001});
const {save}=createCareerSave({profile,now:1001,stage:'city'});
save.settings.sound=false;
save.world.hour=12;
const memory=new Map();
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
assert.equal(typeof memory.get(SAVE_KEY),'string');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
 const context=await browser.newContext({viewport:{width:1080,height:720},serviceWorkers:'block',
   storageState:{cookies:[],origins:[{origin:entry.origin,localStorage:[
     {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
   ]}]},
 });
 const blocked=[];
 await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==entry.origin){blocked.push(url.origin);return route.abort();}
   assert.equal(route.request().method(),'GET');
   return route.continue();
 });
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(75_000);
 page.on('pageerror',error=>errors.push(error.message));
 const menu=()=>page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
 const phone=page.getByRole('dialog',{name:'Phone',exact:true});
 const chemistry=id=>page.locator(`[data-crew-chemistry="${id}"]`);
 function cash(){return page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);}
 async function ready(){
   await page.waitForFunction(profileId=>window.__TGG_WORLD__?.save?.profile?.id===profileId && !!window.__TGG_WORLD__?.session,profile.id,{timeout:90000});
   await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
 }
 async function contact(name){
   if(!(await phone.isVisible()))await page.keyboard.press('p');
   await phone.waitFor();
   if(await phone.getByRole('button',{name:'Back to contacts',exact:true}).isVisible())await phone.getByRole('button',{name:'Back to contacts',exact:true}).click();
   if(!(await phone.getByRole('button',{name:new RegExp(name)}).first().isVisible())){
     if(await phone.getByRole('button',{name:'Back to phone home',exact:true}).isVisible())
       await phone.getByRole('button',{name:'Back to phone home',exact:true}).click();
     await phone.getByRole('button',{name:/^contacts$/i}).first().click();
   }
   const selected=phone.getByRole('button',{name:new RegExp(name)}).first();
   await selected.waitFor({state:'visible'});
   // The live clock can redraw Contacts between animation frames. Use the
   // native focused button's Enter activation rather than timing a mouse hit.
   await selected.press('Enter');
 }
 const standing=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.crewChemistry?.people?.['rowan-park']||null);
 async function meetup(day) {
   // Stage scene and city day only. Opening Contacts, dialing the fictional
   // contact, booking, meeting, taking the seat, and catching up all use UI.
   await page.evaluate(day=>{ const s=window.__TGG_WORLD__.session; s.enterScene('scene-district'); s.debugSetDay(day); },day);
   await contact('Rowan Park');
   await phone.getByRole('button',{name:'Call',exact:true}).click();
   await phone.getByRole('button',{name:'Hang out at Meridian Diner',exact:true}).click();
   await page.evaluate(()=>{
     const runtime=window.__TGG_WORLD__;
     runtime.hud.togglePhone(false);
     runtime.session.enterScene('scene-venue-meridian-diner',{spawn:{x:6.4,z:4.6,heading:0}});
   });
   const prompt=page.locator('.w-prompt:not(.hidden) .w-prompt-label');
   await prompt.filter({hasText:/^Press E to meet Rowan$/i}).waitFor();
   await page.keyboard.press('e');
   await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.crewHangout?.stage==='met');
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(8.2,4.38,Math.PI));
   // The meetup toast can mention the chair before it is reachable. The
   // native seating prompt can also appear while the greeting camera is up;
   // updateFoot intentionally spends the next E on that conversation.
   await prompt.filter({hasText:/^Press E to sit at the dining table$/i}).waitFor();
   await page.waitForFunction(()=>{
     const session=window.__TGG_WORLD__?.session;
     const label=document.querySelector('.w-prompt:not(.hidden) .w-prompt-label')?.textContent;
     return session?.debugLiveDialogue()===null && label==='Press E to sit at the dining table';
   });
   await page.keyboard.press('e');
   await page.waitForFunction(()=>{
     const seat=window.__TGG_WORLD__.session.debugSeating().player;
     return seat?.phase==='seated' && seat.seat==='meridian-diner-east-chair' && seat.action==='crew-diner';
   });
   await prompt.filter({hasText:/^Press E to catch up with Rowan · move to stand$/i}).waitFor();
   await page.keyboard.press('e');
   await page.waitForFunction(day=>window.__TGG_WORLD__?.save?.world?.crewChemistry?.people?.['rowan-park']?.lastMeetDay===day,day);
 }
 await page.goto(entry.href,{waitUntil:'domcontentloaded'});
 await menu().click();
 await ready();
 const initialCash=await cash();
 await contact('Ray Stackhouse');
 await chemistry('ray-stackhouse').getByText(/Family bond 0\/8/).waitFor();
 assert.equal(await chemistry('ray-stackhouse').getByText(/adult dating/i).count(),0);
 console.log('Family contact keeps romance hidden; starting two seated meetups.');
 await meetup(1);
 assert.equal((await standing()).friendship,1);
 await page.evaluate(()=>window.__TGG_WORLD__.session.enterScene('scene-district'));
 await contact('Rowan Park');
 const peer=chemistry('rowan-park');
 await peer.getByRole('button',{name:'Check in locally',exact:true}).click();
 await peer.getByText(/Friendship 2\/8/).waitFor();
 assert.equal(await peer.getByRole('button',{name:'Check in locally',exact:true}).isDisabled(),true);
 await meetup(2);
 await page.evaluate(()=>window.__TGG_WORLD__.session.enterScene('scene-district'));
 await contact('Rowan Park');
 assert.equal((await standing()).friendship,3);
 console.log('Two native seated meetups and one check-in earned friendship.');
 assert.equal(await peer.getByRole('button',{name:'Ask about a date',exact:true}).isDisabled(),true);
 await peer.getByLabel('My in-game character is an adult').check();
 await peer.getByRole('button',{name:'Ask about a date',exact:true}).click();
 await peer.getByText(/I’d like to go on a date too/).waitFor();
 assert.equal(await peer.getByRole('button',{name:'Agree to date',exact:true}).isDisabled(),true);
 await peer.getByRole('button',{name:'Decline, stay friends',exact:true}).click();
 await peer.getByText(/No more romantic prompts/).waitFor();
 assert.equal((await standing()).friendship,3);
 assert.equal(await cash(),initialCash);
 await peer.getByText('Offer notebook · 25 credits',{exact:true}).click();
 assert.equal(await cash(),initialCash);
 await peer.getByRole('button',{name:'Confirm gift · 25 credits',exact:true}).click();
 await peer.getByText('Notebook already given.',{exact:true}).waitFor();
 assert.equal(await cash(),initialCash-25);
 console.log('Adult-only offer declined without penalty; notebook paid once.');
 await page.reload({waitUntil:'domcontentloaded'}); await menu().click(); await ready();
 await contact('Rowan Park');
 await peer.getByText(/No more romantic prompts/).waitFor();
 await peer.getByText('Notebook already given.',{exact:true}).waitFor();
 assert.equal((await standing()).friendship,4);
 assert.equal(await cash(),initialCash-25);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]); assert.deepEqual(blocked,[]);
 console.log('PASS: existing contact screen, two real seated Rowan meetups, adult-gated mutual interest and penalty-free decline, one confirmed gift, isolated career Continue.');
} finally {await browser.close();}
