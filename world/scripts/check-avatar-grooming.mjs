/** Exercise the actual creator and live wardrobe components, assembled in disposable local fixtures. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const origin=new URL(process.argv[2]).origin;
assert.equal(new URL(origin).hostname,'127.0.0.1');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1024,height:680},reducedMotion:'reduce'});
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/THREE.WebGLProgram|shader error|identity preview unavailable/i.test(m.text()))errors.push(m.text());});
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.route(origin+'/avatar-grooming-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body></html>'}));
 await page.goto(origin+'/avatar-grooming-fixture');
 await page.evaluate(async()=>{
  await import('/src/world/world.css');
  await import('/src/world/ui/game-shell-2027.css');
  const {openAvatarStudio}=await import('/src/world/ui/avatar-studio.js');
  const {defaultAvatarConfig}=await import('/src/world/avatar-config.js');
  const fixture=defaultAvatarConfig({name:'Jordan Test',drip:{inkNeck:'north-star'}});
  window.groomingReceipt={worn:null};
  window.openSmokeWardrobe=()=>openAvatarStudio({avatar:window.groomingReceipt.worn||fixture,
    wardrobeOnly:true,playableOnly:true,onSave:avatar=>{window.groomingReceipt.worn=avatar;return {ok:true};}});
  window.openSmokeCreator=()=>openAvatarStudio({avatar:{...fixture,bodySource:'procedural',identityId:'studio-2026',
      drip:{inkFit:'ink-tank',inkLeft:'signal-band',inkRight:'laurel-line',inkNeck:'north-star',inkChest:'uptown-crown'}},
      onSave:avatar=>{window.groomingReceipt.creator=avatar;return {ok:true};}});
  window.openSmokeWardrobe();
 });
 const panel=page.getByRole('dialog',{name:'Wardrobe / Outfits'});
 const ready=()=>page.waitForFunction(()=>document.querySelector('.w-studio-status')?.textContent.includes('Casual Man · CC0'),null,{timeout:60000});
 const choose=async(selector,id)=>{const el=panel.locator(selector+'[data-drip-id="'+id+'"]');await el.click();assert.equal(await el.getAttribute('aria-pressed'),'true');};
 await ready();
 await panel.getByRole('button',{name:'Face detail',exact:true}).click();
 await panel.getByRole('button',{name:'Front view',exact:true}).click();
 const canvas=panel.locator('.w-studio-preview canvas');
 await canvas.waitFor();
 const before=await canvas.screenshot();
 const photo=async suffix=>{if(process.argv[3])await canvas.screenshot({path:process.argv[3]+'-'+suffix+'.png'});};
 for(const id of ['high-top-locs','honey-tips','goatee'])await choose('button',id);
 await page.waitForTimeout(400);await ready();
 const locs=await canvas.screenshot();
 assert(!before.equals(locs),'3D pixels should change when a new silhouette is loaded');
 await photo('locs');
 await choose('button','808-beanie');
 await page.waitForTimeout(400);await ready();await photo('beanie');
 await panel.getByRole('button',{name:'Wear & save',exact:true}).click();
 await panel.waitFor({state:'hidden'});
 const saved=await page.evaluate(()=>window.groomingReceipt.worn);
 assert.equal(saved.identityId,'casual-man-cc0');assert.equal(saved.drip.hair,'high-top-locs');
 assert.equal(saved.drip.hairTrim,'honey-tips');assert.equal(saved.drip.beard,'goatee');
 assert.equal(saved.drip.hat,'808-beanie');assert.equal(saved.drip.inkNeck,'north-star');
 await page.evaluate(()=>window.openSmokeWardrobe());
 await ready();
 assert.equal(await panel.locator('button[data-drip-id="high-top-locs"]').getAttribute('aria-pressed'),'true');
 await panel.getByRole('button',{name:'Close wardrobe',exact:true}).click();
 await page.evaluate(()=>window.openSmokeCreator());
 const creator=page.getByRole('dialog',{name:'Avatar creator'});
 await creator.locator('canvas').waitFor();
 await creator.locator('[data-category=hair]').click();
 await creator.getByRole('button',{name:'Shoulder Twists',exact:true}).first().click();
 if(process.argv[3])await creator.locator('canvas').screenshot({path:process.argv[3]+'-studio-ink.png'});
 await creator.getByRole('button',{name:'Save look',exact:true}).click();
 const creatorSave=await page.evaluate(()=>window.groomingReceipt.creator);
 assert.equal(creatorSave.hair,'shoulder-twists');assert.equal(creatorSave.bodySource,'procedural');
 assert.deepEqual(errors,[]);
 console.log('PASS actual local wardrobe licensed WebGL redraw, hair/accent/trim and headwear save/reopen, and Studio 2026 creator shoulder twists on layered-ink outfit; no off-origin requests enabled.');
}finally{await browser.close();}
