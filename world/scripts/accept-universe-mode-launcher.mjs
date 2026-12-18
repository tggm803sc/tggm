/** Real launcher controls and existing GPS, no mission/route teleport API. The
 * initial career position is a fixture in a disposable Chromium profile. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out='universe-launcher-proof.json']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
const {profile}=createPlayerProfile({ avatar:defaultAvatarConfig({name:'Universe QA'}),backgroundId:'graft',careerId:'artist',now:400 });
const fresh=createCareerSave({profile,now:401}).save;
const career=skipMovingDay(fresh,402).save;
career.settings={...career.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
career.world.day=2;career.world.hour=19;
const position={version:1,sceneId:'scene-district',mode:'foot',player:{x:-114,y:0,z:-92,heading:Math.PI},vehicle:null,seatId:null};
const staged=withWorldPosition(career,position);
const store=new Map();
assert.equal(writeSave(staged,{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)}).ok,true);
const regular='tgg-world:saves:v1', qa='tgg-world:qa:family-house:saves:v1', sentinel='regular career untouched';
const browser=await chromium.launch({ executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({ viewport:{width:980,height:650},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{ cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qa,value:store.get(SAVE_KEY)},{name:regular,value:sentinel},
    ]}] },
  });
  const external=[], errors=[], passed=[];
  await context.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
    external.push(dest.href);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(40_000);
  const phone=page.getByRole('dialog',{name:'Phone'});
  const selector=id=>`[data-universe-mode="${id}"]`;
  const snapshot=()=>page.evaluate(()=>{
    const runtime=window.__TGG_WORLD__;
    const save=runtime.save;
    return { pose:runtime.session.debugPose(), profile:save.profile.id, slot:save.slot, cash:save.profile.cash,
      gear:save.world.garage.vehicles.map(vehicle=>vehicle.id) };
  });
  const record=label=>{passed.push(label);console.log(label);};
  async function homeModes() {
    await page.keyboard.press('p');
    await phone.waitFor();
    const panel=phone.locator('details.tgg-universe-modes');
    if(!await panel.isVisible())await phone.getByRole('button',{name:'Phone home',exact:true}).click();
    await panel.waitFor();
    if(!await panel.evaluate(node=>node.open)) await panel.locator('summary').click();
    return panel;
  }
  function sameCareer(have,want) {
    assert.equal(have.profile,want.profile);
    assert.equal(have.slot,want.slot);
    assert.equal(have.cash,want.cash);
    assert.deepEqual(have.gear,want.gear);
    assert.equal(have.pose.scene,want.pose.scene);
    assert.ok(Math.hypot(have.pose.player.x-want.pose.player.x,have.pose.player.z-want.pose.player.z)<1.2,'route cannot warp Jordan');
  }

  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Game Modes/}).click();
  const menu=page.getByRole('region',{name:'TGG Universe Modes'});
  assert.equal(await menu.locator('button[data-universe-mode]').count(),7);
  if(process.env.TGG_TEST_ALL_ADAPTERS!=='1') {
    assert.equal(await menu.locator(selector('active-fit')).isDisabled(),true);
    assert.equal(await menu.locator(selector('lost-heir')).isDisabled(),true);
  }
  await menu.locator(selector('studio-808')).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.navigation.target==='venue:studio-808');
  const initial=await snapshot();
  assert.equal(initial.pose.scene,position.sceneId);
  assert.equal(initial.profile,staged.profile.id);
  assert.equal(initial.slot,staged.slot);
  assert.ok(Math.hypot(initial.pose.player.x-position.player.x,initial.pose.player.z-position.player.z)<1.2);
  record('Main Menu → Studio 808 resumed the original career and pinned the actual entrance');

  for (const [id, label] of [['motors','Motors Yard'],['pro-pickup','West End Pickup']]) {
    const list=await homeModes();
    await list.locator(selector(id)).click();
    await page.waitForFunction(target=>window.__TGG_WORLD__.session.debugPose().navigation.target===target,'universe:'+id);
    sameCareer(await snapshot(),initial);
    record('Smartphone Hub → '+label+' set GPS without moving or replacing the career');
  }
  const list=await homeModes();
  await list.locator(selector('goldline')).click();
  const trial=page.locator('.w-exit78').first();
  await trial.waitFor();
  sameCareer(await snapshot(),initial);
  await trial.getByRole('button',{name:/close|back/i}).first().click();
  await trial.waitFor({state:'detached'});
  record('Goldline opened the existing closed-course panel without placing a stake');

  if(await phone.isVisible()) {
    const launcher=phone.locator('details.tgg-universe-modes');
    if(!await launcher.isVisible())await phone.getByRole('button',{name:'Phone home',exact:true}).click();
    if(!await launcher.evaluate(node=>node.open))await launcher.locator('summary').click();
    await launcher.locator(selector('world')).click();
  } else await (await homeModes()).locator(selector('world')).click();
  await phone.waitFor({state:'hidden'});
  sameCareer(await snapshot(),initial);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(out,JSON.stringify({ passed,careerUnchanged:true,noWarp:true,regularSaveUntouched:true,errors,external },null,2));
  console.log('PASS Universe launcher: real menu, phone, venues and Goldline share one preserved career');
} finally { await browser.close(); }
