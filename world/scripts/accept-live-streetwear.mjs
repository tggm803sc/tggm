/** Normal game title → Continue → bedroom E wardrobe → Wear & save → Continue.
 * Only stage the initial QA slot/map position. Run against a loopback QA build.
 */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [urlRaw,out]=process.argv.slice(2);
const url=new URL(urlRaw);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='untouched-regular-career';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Streetwear QA'}),backgroundId:'graft',careerId:'producer',now:10});
const save=withWorldPosition(skipMovingDay(createCareerSave({profile,now:20}).save,21).save,{
  version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-7.6,y:0,z:-3.2,heading:0},vehicle:null,seatId:null,
});
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',sound:false,reducedMotion:true};
const mem=new Map(),storage={getItem:key=>mem.get(key),setItem:(key,value)=>mem.set(key,value)};
assert.ok(writeSave(save,storage).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const errors=[];
try{
  const context=await browser.newContext({viewport:{width:930,height:700},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]},
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(/THREE.WebGLProgram|shader error|identity preview unavailable/i.test(m.text()))errors.push(m.text());});
  page.setDefaultTimeout(55_000);
  async function resume(){
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  const gameSave=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  const base=await gameSave();
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.skipCinematic();
    if(session.sceneName!=='family-home')session.enterScene('scene-family-home',{spawn:{x:-7.6,z:-3.2,heading:0}});
    session.debugTeleport(-7.6,-3.2,0);
  });
  await page.getByRole('button',{name:/open Wardrobe \/ Outfits/i}).waitFor({state:'visible'});
  await page.keyboard.press('e');
  const panel=page.getByRole('dialog',{name:'Wardrobe / Outfits'});
  await panel.waitFor({state:'visible'});
  const look={
    'Uptown varsity':['top','uptown-varsity'],'Chester utility cargo':['bottom','chester-cargo'],
    'TGG 808 Ember':['sneakers','808-ember'],'Gold Cuban link':['chain','gold-cuban'],'808 digital watch':['watch','808-digital'],
    'Amber frame shades':['shades','amber-shades'],'Studio 808 headphones':['headphones','808-monitors'],
  };
  for(const label of Object.keys(look))await panel.getByRole('button',{name:label,exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'));
  await panel.getByRole('button',{name:/^Save current look into Look 1$/i}).click();
  await page.screenshot({path:out+'/tgg-streetwear-layered.png'});
  await panel.getByRole('button',{name:'Wear & save',exact:true}).click();
  await panel.waitFor({state:'hidden'});
  const saved=await gameSave();
  for(const [slot,id] of Object.values(look))assert.equal(saved.profile.avatar.drip[slot],id,slot);
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const continued=await gameSave();
  assert.deepEqual(continued.profile.avatar.drip,saved.profile.avatar.drip);
  assert.deepEqual(continued.progress,base.progress);
  assert.equal(continued.profile.cash,base.profile.cash);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  // Stage the nearby sidewalk only; the same game prompt opens the shop and
  // native booth button reopens the saved avatar, without charging anything.
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.enterScene('scene-district',{spawn:{x:-103,z:34,heading:0}});
    session.debugTeleport(-103,34,0);
  });
  await page.getByRole('button',{name:/enter TGG Boutique/i}).waitFor({state:'visible'});
  await page.keyboard.press('e');
  const shop=page.getByRole('dialog',{name:'TGG Boutique'});
  await shop.getByRole('button',{name:'Open style booth',exact:true}).press('Enter');
  await panel.waitFor({state:'visible'});
  assert.deepEqual((await gameSave()).profile.avatar.drip,saved.profile.avatar.drip);
  assert.equal((await gameSave()).profile.cash,base.profile.cash);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/tgg-streetwear-receipt.json',JSON.stringify({ok:true,slots:continued.profile.avatar.drip,
    boutiqueStyleBooth:true,regularSaveUntouched:true,noCharge:true,errors},null,2)+'\n');
  console.log('PASS: Bedroom Wardrobe and the real TGG Boutique booth display the same saved layers across Continue.');
  await context.close();
}finally{await browser.close();}
