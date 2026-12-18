/** Actual phone HUD + controller, no renderer or live career required. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
const url = new URL(process.argv[2] || 'http://127.0.0.1:45842/scripts/fixtures/phone-recovery.html');
assert.ok(url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname));
const out=process.argv[3];
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
try{
 for(const [name,width,height,mobile] of [['desktop',1280,720,false],['portrait',390,844,true]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   page.setDefaultTimeout(11000);
   await page.goto(url.href);
   await page.waitForFunction(()=>window.phoneQA?.padRuntime.connected);
   const phone=page.getByRole('dialog',{name:'Phone',exact:true});
   const launcher=phone.getByRole('region',{name:'Quick apps'});
   const openPhone=async()=>{await page.getByRole('button',{name:/^Phone(?:,|$)/}).click();await phone.waitFor();};
   const app=id=>launcher.locator(`[data-hub-app="${id}"]`);
   const back=()=>phone.getByRole('button',{name:'Phone home',exact:true}).click();
   const pad=async index=>{
    await page.evaluate(index=>{const p=window.phoneQA.pad;p.buttons[index]={value:1,pressed:true};},index);
    await page.waitForTimeout(130);
    await page.evaluate(index=>{window.phoneQA.pad.buttons[index]={value:0,pressed:false};},index);
    await page.waitForTimeout(130);
   };
   await openPhone();
   assert.equal(await launcher.locator('button').count(),13);
   // Reproduce the old unread.total exception while the phone is open and
   // when opening it from a stale, incomplete save projection.
   await page.evaluate(()=>window.phoneQA.hud.setPhoneData({profile:window.phoneQA.profile,hour:11}));
   await launcher.waitFor();
   await app('missions').click();
   await phone.getByRole('status').filter({hasText:/unavailable/i}).waitFor();
   await phone.getByRole('button',{name:'Close phone',exact:true}).click();
   await phone.waitFor({state:'hidden'});
   await openPhone();
   assert.equal(await launcher.locator('button').count(),13);
   await page.evaluate(()=>window.phoneQA.hud.setPhoneData(window.phoneQA.complete));
   if(out)await page.screenshot({path:join(out,`phone-recovery-${name}.png`)});

   await app('missions').click(); await phone.getByRole('heading',{name:'Missions',exact:true}).waitFor(); await back();
   await app('contacts').click();await phone.getByRole('button',{name:/Maya/}).click();
   await phone.getByRole('button',{name:'Call',exact:true}).click(); await back();
   await app('garage').click(); await phone.getByText('Meridian Horizon',{exact:true}).waitFor();
   await phone.getByRole('button',{name:'Retrieve here',exact:true}).click(); await back();
   await app('map').click();await phone.getByRole('img',{name:/Chester map/}).waitFor(); await back();
   await app('wallet').click();await phone.getByRole('region',{name:'TGG Wallet'}).getByText('$2,600').waitFor(); await back();
   await app('radio').click();await app('gram').click();await app('wardrobe').click();
   assert.deepEqual(await page.evaluate(()=>window.phoneQA.receipt.calls),[
     ['call',{contactId:'maya'}],['retrieveVehicle',{id:'family-sedan'}],
     ['worldRadio',{}],['act2Culture',{app:'gram'}],['openWardrobe',{}],
   ]);
   // Escape from a focused field must dismiss only this phone, not pause or
   // photo. Y and B use the real controller poller instead of synthetic keys.
   await phone.evaluate(el=>{const x=document.createElement('input');x.setAttribute('aria-label','Sample phone text field');el.querySelector('.w-phone-shell').append(x);x.focus();});
   await page.keyboard.press('Escape');await phone.waitFor({state:'hidden'});
   await openPhone();await pad(1);await phone.waitFor({state:'hidden'});
   await openPhone();await pad(3);await phone.waitFor({state:'hidden'});
   await openPhone();await page.mouse.click(2,2);await phone.waitFor({state:'hidden'});
   assert.equal(await page.locator('.w-hud').evaluate(el=>el.inert),false);
   assert.equal(await page.evaluate(()=>window.phoneQA.receipt.photos),0);
   await pad(3);assert.equal(await page.evaluate(()=>window.phoneQA.receipt.photos),1);
   await page.locator('#live-control').click();assert.equal(await page.evaluate(()=>window.phoneQA.receipt.game),1);
   assert.equal(await page.evaluate(()=>window.phoneQA.receipt.closes),5);
   await page.locator('.w-touch-controls').waitFor({state:'hidden'});
   if(mobile){
    await page.evaluate(()=>{window.phoneQA.pad.connected=false;});
    await page.locator('.w-touch-controls').waitFor({state:'visible'});
   }
   assert.deepEqual(errors,[]);
   console.log('PHONE_RECOVERY_COMPONENT_PASS',name,width,height);
  }finally{await context.close();}
 }
}finally{await browser.close();}
