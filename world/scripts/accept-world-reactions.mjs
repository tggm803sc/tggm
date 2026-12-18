import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const target = new URL(process.argv[2] || 'http://127.0.0.1:43826/world.html');
assert.equal(target.origin.startsWith('http://127.0.0.1:'),true);
const seed = createCareerSave({profile:{name:'Jordan',id:'reaction-qa',careerId:'producer',cash:650},stage:'chester',vehicleId:'sports-coupe'}).save;
const yardOnly=process.env.TGG_YARD_ONLY==='1';
const at=yardOnly?{x:116,z:74.2,heading:0}:{x:6.6,z:120,heading:0};
const car={id:'sports-coupe',name:'Vortex GT',plate:'TGG 33',fuel:100,condition:yardOnly?90:100,tuning:{ecu:'touring-ecu'}};
const world={...seed.world,garage:{...seed.world.garage,activeVehicleId:car.id,vehicles:[car]},
  entry:{...seed.world.entry,starterGaragePending:false},
  music:{tracks:[{id:'test-master',title:'Carolina Lights',status:'unreleased'}]}};
const fixture = withWorldPosition({...seed,world},{version:1,sceneId:yardOnly?'scene-district':'scene-corridor',mode:yardOnly?'foot':'vehicle',seatId:yardOnly?null:'driver',player:{...at,y:.12},vehicle:{...at,x:yardOnly?122:at.x,id:car.id}});
const store=new Map();assert.ok(writeSave(fixture,{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)}).ok);
const sentinel='unrelated-regular-save';
const browser=await chromium.launch({ ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const ctx=await browser.newContext({viewport:{width:840,height:620},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:target.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:store.values().next().value},
      {name:'tgg-world:saves:v1',value:sentinel},
    ]}]}});
  const page=await ctx.newPage(); const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'}).first();
  async function ready() {
    await button(/^continue(?:\s|$)/i).dispatchEvent('click');
    await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.profile?.id==='reaction-qa',null,{timeout:90000});
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  }
  async function culture(name) {
    await button(/^Phone(?:, [0-9]+ unread)?$/).click();
    const phone=page.getByRole('dialog',{name:'Phone'});
    await button('Phone home',phone).click();
    await button('Culture',phone).click();
    await button(name,phone).click();
  }
  await page.goto(target.href,{waitUntil:'domcontentloaded'});await ready();
  if (yardOnly) {
    const cue=page.locator('.w-prompt-label').filter({hasText:'TGG Motors Yard'});
    await cue.waitFor({timeout:45000});
    await page.keyboard.press('e');
    const phone=page.getByRole('dialog',{name:'Phone'});
    await button('Repair · $60',phone).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__.save.profile.cash===590);
    await phone.getByText('TGG auto service · Alloy rims',{exact:true}).click();
    await button('Graphite Alloy · $145',phone).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__.save.profile.cash===445);
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    const latest=await page.evaluate(()=>window.__TGG_WORLD__.save);
    assert.equal(latest.profile.cash,445);
    assert.equal(latest.world.garage.vehicles[0].condition,100);
    assert.equal(latest.world.garage.vehicles[0].rim,'graphite');
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
    assert.deepEqual(errors,[]);
    console.log('Motors Yard walk-up repaired the car and installed alloy rims; both saved once');
  } else {
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:65000});
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.dispatchEvent('click');
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.socialReactions?.highwayPosted,null,{timeout:60000});
  } finally {await page.keyboard.up('w');}
  const logged=await page.evaluate(()=>window.__TGG_WORLD__.save.world.socialReactions.posts[0]);
  assert.equal(logged.kind,'highway'); console.log('Real keyboard throttle banked',logged.detail);
  // Stage a separate neighborhood check. The QA release helper uses the real
  // release commit callback; the phone verification below uses normal UI.
  await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    session.enterScene('scene-neighborhood',{spawn:{x:51,z:23,heading:0},mode:'foot'});
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood' &&
    window.__TGG_WORLD__.session.debugDriveState().mode==='foot',null,{timeout:45000});
  assert.ok((await page.evaluate(()=>window.__TGG_WORLD__.session.debugRelease({channel:'independent'}))).ok);
  await culture('Open TGG Gram');
  const gram=page.getByRole('dialog',{name:'TGG Gram'});
  await gram.getByText('Carolina Lights',{exact:true}).waitFor();
  assert.equal(await gram.locator('[data-world-reaction="highway"]').count(),1);
  await button('Close',gram).click();
  await culture('Open TGG Stream');
  const stream=page.getByRole('dialog',{name:'TGG Stream'});
  assert.equal(await stream.getByText(/Chart move:/).count(),2);
  await button('Close',stream).click();
  const cash = await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  await page.evaluate(()=>window.__TGG_WORLD__.session.enterScene('scene-neighborhood',
    {spawn:{x:54,z:25.2,heading:0},mode:'foot'}));
  const paid = page.getByRole('button',{name:/3v3 cash game/});
  for(let i=0;i<8&&!await paid.isVisible();i++){
    await page.keyboard.press('e');
    await page.waitForTimeout(350);
  }
  await paid.click({timeout:20000});
  await page.waitForFunction(cash=>window.__TGG_WORLD__.save.profile.cash < cash,cash);
  const still = await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  await button('Leave court').click();
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await culture('Open TGG Stream');
  assert.equal(await stream.locator('[data-world-reaction]').count(),2);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),still);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
  assert.deepEqual(errors,[]);
  console.log('Gram and Stream show saved reactions and chart changes; regular saves untouched');
  }
} finally {await browser.close();}
