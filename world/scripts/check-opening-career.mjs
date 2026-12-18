/**
 * Opening career handoff browser check. Fixture stages already completed
 * Moving Day and the final parking/sidewalk approaches. The connector drive,
 * entering the Vault, walking to the activity, dialogue and rewards use the
 * built game's ordinary controls. The staged scopes aren't journey evidence.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { MOVING_DAY } from '../src/world/entry.js';
import { runOpeningPhonePreflight } from './opening-phone-preflight.mjs';

const phoneOnly=process.argv.includes('--phone-only');
const base=process.argv.slice(2).find(arg=>!arg.startsWith('--')) || 'http://127.0.0.1:4173/world.html';
const out=process.env.TGG_EVIDENCE_DIR || (phoneOnly ? 'artifacts/opening-phone-preflight' : 'artifacts/opening-career');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({
  viewport:phoneOnly ? {width:390,height:844} : {width:820,height:560},
  hasTouch:phoneOnly,
  isMobile:phoneOnly,
  serviceWorkers:'block',
});
page.setDefaultTimeout(45000);
const report={staged:['completed 2B prologue and carriageway approach','sidewalk by The Vault'],results:[],pageErrors:[]};
page.on('pageerror',e=>report.pageErrors.push(e.message));
const phone=page.locator('.w-phone');
const card=phone.locator('[aria-label="First career gig"]');
const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState);
const snap=name=>page.screenshot({path:join(out,name+'.png')});
async function phoneHome(){
  await page.keyboard.press('p');
  await phone.getByRole('button',{name:'Phone home',exact:true}).click();
}
const press=locator=>phoneOnly ? locator.tap() : locator.click();
async function startCareer(){
  await page.goto(base,{waitUntil:'domcontentloaded'});
  const next=()=>press(page.getByRole('button',{name:/^continue$/i}).first());
  await press(page.getByRole('button',{name:/^start a new life/i}).first());
  await page.getByLabel('Character name').first().fill('First Gig QA');
  await next();
  await press(page.locator('.w-card-choice').first());
  await next();await next();
  await press(page.locator('.w-card-choice').filter({hasText:'Music Producer'}));
  await next();
  await press(page.getByRole('button',{name:/^start career$/i}).first());
  const starter=page.locator('.w-menu-entry:not(.is-disabled)').first();
  if(phoneOnly) await starter.tap();
  else await starter.click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-family-home',null,{timeout:90000});
}
async function stageApartment({car=true}={}){
  await page.evaluate(({done,car})=>{
    const world=window.__TGG_WORLD__,s=world.session;
    world.save.world.entry.movingDay.done=done;
    world.save.world.entry.stage='first-apartment';
    world.save.world.entry.starterGaragePending=false;
    world.save.world.life={...world.save.world.life,apartment:{...world.save.world.life?.apartment,keys:true,studio:true,movedIn:['boxes']}};
    s.syncSave(world.save);
    s.enterScene('scene-apartments');
    if(car){
      s.debugSetHour(22);
      s.debugEnterVehicle('driver');
      s.debugDrive({x:22,z:24,heading:Math.PI/2});
    }
  },{done:MOVING_DAY.map(x=>x.id),car});
}
// Stage the same sidewalk before both attempts. The door, walk, and pitch
// prompt below still use input in the built game, not injected payouts.
async function enterVaultAndWalkToPitch(){
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-district',{spawn:{x:-37.6,z:-8,heading:-Math.PI/2}});
    s.debugSetHour(22);
  });
  await page.waitForFunction(()=>/The Vault/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.venue==='the-vault');
  await page.keyboard.down('w');
  try{await page.waitForFunction(()=>/pitch the room/i.test(document.querySelector('.w-prompt-label')?.textContent||''),null,{timeout:30000});}
  finally{await page.keyboard.up('w');}
}
const showDayReceipt=()=>page.evaluate(()=>{
  const save=window.__TGG_WORLD__.save;
  const career=save.world.career, venue=save.world.venues?.['the-vault'];
  return {
    cash:save.profile.cash, reputation:save.profile.reputation, xp:save.profile.xp,
    careerXp:career.xp, gigCount:career.gigs,
    saved:career.completedGigs?.['producer-vault-pitch'],
    venueActivityDay:venue?.lastActivityDay, venueActivityNight:venue?.lastActivityNight,
  };
});

if(phoneOnly){
  try{
    await runOpeningPhonePreflight({base,out,page,startCareer,stageApartment,pageErrors:report.pageErrors});
  }finally{
    await browser.close();
  }
}else try{
  await startCareer();
  await stageApartment();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive);
  await phoneHome();
  await phone.getByRole('button',{name:/continue story/i}).waitFor();
  await phone.getByRole('button',{name:'Gig details'}).click();
  await card.getByText('Pitch the next session',{exact:true}).waitFor();
  await card.getByText(/Music Producer.*The Vault.*Rome/).waitFor();
  await snap('first-gig-in-2b-phone');
  await card.getByRole('button',{name:'Route to The Vault'}).click();
  await phone.waitFor({state:'hidden'});
  await page.waitForFunction(()=>/Meridian|Main City/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await page.keyboard.down('w');
  try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.sceneId==='scene-district',null,{timeout:35000});}
  finally{await page.keyboard.up('w');}
  assert.equal((await state()).mode,'vehicle');
  await phoneHome();
  await phone.locator('.w-home-now').filter({hasText:'NAVIGATING'}).getByText('The Vault',{exact:true}).waitFor();
  await snap('vault-marker-after-real-connector');
  await phone.getByRole('button',{name:'Close phone'}).click();
  report.results.push('Existing 721 East driving gate retained driver and pinned The Vault after entering Meridian.');
  await enterVaultAndWalkToPitch();
  const before=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  await page.keyboard.press('e');
  const choose=page.getByRole('button',{name:'A cut of the door',exact:true});
  for(let i=0;i<3;i++){
    if(await choose.isVisible())break;
    await page.getByRole('button',{name:/^continue ▸$/i}).click();
  }
  await choose.click();
  await page.getByRole('button',{name:/^finish ▸$/i}).click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__.save.world.career.completedGigs?.['producer-vault-pitch']));
  const paid=await showDayReceipt();
  assert.ok(Number.isFinite(paid.venueActivityNight),'the venue saved its night lock');
  assert.ok(paid.cash>before);
  report.results.push({activity:'producer-vault-pitch',payout:paid.cash-before,saved:paid.saved});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue\b/i}).first().click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session && window.__TGG_WORLD__?.save.world?.career?.completedGigs?.['producer-vault-pitch']));
  assert.deepEqual(await showDayReceipt(),paid,'Continue must restore cash, XP, rep, receipt and venue night lock');
  await phoneHome();
  await phone.getByRole('button',{name:/Jobs/}).first().click();
  await card.getByRole('heading',{name:'First gig complete'}).waitFor();
  await snap('producer-gig-complete-after-reload');
  report.results.push('Continue retained payout, career XP, reputation, first-gig receipt and venue night lock.');
  await phone.getByRole('button',{name:'Close phone'}).click();
  await enterVaultAndWalkToPitch();
  const locked=()=>/pitch the room done today · back tomorrow/i.test(document.querySelector('.w-prompt-label')?.textContent||'');
  await page.waitForFunction(locked);
  // Try the same input twice; a paid repeat or reopened dialogue is a failure.
  for(let attempt=0;attempt<2;attempt++) {
    await page.keyboard.press('e');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.waitForFunction(locked);
    assert.equal(await choose.isVisible(),false);
    assert.deepEqual(await showDayReceipt(),paid);
  }
  await snap('producer-gig-locked-after-continue');
  report.results.push({check:'Show-Day Save Check',attempts:2,result:'same-night pitch locked; no duplicate rewards',rewards:paid});
  assert.deepEqual(report.pageErrors,[]);
  report.passed=true;
}finally{
  await writeFile(join(out,'opening-career.json'),JSON.stringify(report,null,2)+'\n');
  if(!report.passed) await snap('failure').catch(()=>{});
  await browser.close();
}
