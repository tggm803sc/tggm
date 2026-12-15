/** Garage-specific browser QA: starts staged at the marked approach, then
 * uses actual controls for the gate, parking, normal exit and reverse trip.
 * TGG_GARAGE_BASELINE=1 instead captures #400’s staged garage for comparison.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const base=process.argv[2] || 'http://127.0.0.1:4210/world.html';
const out=process.env.TGG_EVIDENCE_DIR || 'artifacts/garage-driving';
const touch=process.env.TGG_INPUT==='touch';
const baseline=process.env.TGG_GARAGE_BASELINE==='1';
const familyVisit=process.env.TGG_FAMILY_VISIT==='1';
const markedFamilyVisit=familyVisit && process.env.TGG_FAMILY_VISIT_STOP!=='shallow';
const familyStop=markedFamilyVisit ? 3.2 : 4.05;
assert(!familyVisit || (touch && !baseline), 'Family-visit check requires TGG_INPUT=touch and the normal garage build.');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:640,height:420},hasTouch:touch,isMobile:touch});
const cdp = await page.context().newCDPSession(page);
const held = new Set();
let previousPoints = [];
let walkAxes = null;

async function updateTouch() {
  const points = [];
  const x = walkAxes?.x ?? (Number(held.has('d')) - Number(held.has('a')));
  const y = walkAxes?.y ?? (Number(held.has('s')) - Number(held.has('w')));
  if (x || y) {
    const rect = await page.locator('.w-stick').boundingBox();
    const distance = Math.hypot(x, y);
    // Taper test stick input near the last step so low-FPS touch frames do
    // not coast/correct back across the threshold after reaching the target.
    const magnitude = walkAxes ? Math.max(0.18, Math.min(0.28, distance * 0.42)) : 0.42;
    const reach = rect.width * magnitude / distance;
    points.push({ id: 1, x: rect.x + rect.width / 2 + x * reach, y: rect.y + rect.height / 2 + y * reach });
  }
  if (held.has('Space')) {
    const rect = await page.locator('.w-touch-btn.brake').boundingBox();
    points.push({ id: 2, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  }
  if (!points.length && !previousPoints.length) return;
  const type = !points.length ? 'touchEnd' : !previousPoints.length ? 'touchStart' : 'touchMove';
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  previousPoints = points;
}
const controls = touch ? {
  async down(key) { held.add(key); await updateTouch(); },
  async up(key) { held.delete(key); await updateTouch(); },
  async press(key) {
    if (key === 'e') { await page.locator('.w-touch-btn.interact').tap(); return; }
    if (key === 'p') {
      const close = page.getByRole('button', { name: 'Close phone' });
      await (await close.isVisible() ? close : page.getByRole('button', { name: /^Phone(?:,|$)/ })).tap();
    }
  },
} : page.keyboard;
page.setDefaultTimeout(60000);
const write=(name)=>page.screenshot({path:join(out,name+'.png')});
const query=(fn)=>page.evaluate(fn);
const pose=()=>query(()=>window.__TGG_WORLD__.session.debugPose());
const guidance=()=>query(()=>window.__TGG_WORLD__.session.guidance());
async function walkToInterior(x,z) {
  const limit=Date.now()+45000;
  try {
    while(Date.now()<limit){
      const p=(await pose()).player;
      const dx=x-p.x,dz=z-p.z,heading=p.yaw+p.orbitYaw;
      if(Math.hypot(dx,dz)<0.24) return;
      walkAxes={ x:-dx*Math.cos(heading)+dz*Math.sin(heading), y:-dx*Math.sin(heading)-dz*Math.cos(heading) };
      await updateTouch();
      await page.waitForTimeout(62);
    }
  } finally { walkAxes=null; await updateTouch(); }
  throw new Error('Blocked at the garage passage: '+JSON.stringify(await pose()));
}
const drive=()=>query(()=>window.__TGG_WORLD__.session.debugDriveState());
const worldWhen=(condition,arg)=>page.waitForFunction(condition,arg,{timeout:60000});
const waitDrive=()=>worldWhen(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
const ax=baseline?12.68:12.2;
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Garage QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.evaluate(({baseline,x})=>{
    const world=window.__TGG_WORLD__;
    delete world.save.world.entry.starterGaragePending; // isolated staged legacy return fixture
    const s=world.session;
    s.syncSave(world.save);
    s.enterScene(baseline?'scene-family-home':'scene-neighborhood');
    s.debugEnterVehicle('driver');
    s.debugDrive({x,z:baseline?4.36:13.8,heading:Math.PI});
  },{baseline,x:ax});
  await waitDrive();
  if (familyVisit) {
    const routed=await query(()=>window.__TGG_WORLD__.session.navigateTo('journey:chester'));
    assert.equal(routed,true);
    assert.equal((await guidance()).phase,'street-drive');
    assert.equal((await guidance()).arrived,false);
  }
  if (!baseline) {
    await write((touch?'touch':'keyboard')+'-street-approach');
    let heldForward=false;
    let entered=false;
    let brakeAt=null;
    const until=Date.now()+90000;
    try {
      while (Date.now()<until) {
        const d=await drive();
        if (!entered && (await pose()).scene==='scene-family-home') {
          assert(d.canDrive && d.speed>0 && d.x>12 && d.x<12.5);
          entered=true;
        }
        if (entered && d.z<=familyStop) { brakeAt=d; break; }
        // Feather accelerator through the two narrow doors; a wide-open
        // analog stick coasts too deep before a rendered brake frame.
        // Crawl into the deeper, marked stop like a driver approaching a bay.
        // At full approach pace the touch release -> brake/input round trips
        // can cross the end of the acceptance window on slower hosted frames.
        const maxSpeed=markedFamilyVisit && entered && d.z<=7.5 ? 1.5 : 3.1;
        const want=d.speed<maxSpeed;
        if (want!==heldForward) {
          await controls[want?'down':'up']('w');
          heldForward=want;
        }
        await page.waitForTimeout(50);
      }
    } finally {
      if (markedFamilyVisit && brakeAt) {
        // One real touchscreen move swaps accelerator for brake; don't insert
        // an uncommanded coasting frame between two CDP events.
        held.delete('w');
        held.add('Space');
        await updateTouch();
      } else if (heldForward) await controls.up('w');
    }
    assert(entered,'the real driveway crossing never fired');
    assert(brakeAt,'the driver never reached the parking brake marker');
    if (!markedFamilyVisit) await controls.down('Space');
    try {await worldWhen(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<0.08);}
    finally {await controls.up('Space');}
    assert.equal((await pose()).scene,'scene-family-home');
    const parked=await drive();
    if (markedFamilyVisit) console.log('Marked garage brake',JSON.stringify({requestedAt:brakeAt,stoppedAt:parked}));
    assert(parked.z>=1.65 && parked.z<=4.5,'car must stop in the garage: '+JSON.stringify(parked));
    if (familyVisit) {
      assert.equal((await guidance()).phase,'parked');
      assert.equal((await guidance()).arrived,false);
    }
    await write((touch?'touch':'keyboard')+'-parked');
  }
  await controls.press('e');
  await worldWhen(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
  const onFoot=await pose();
  await write(baseline?'before-400-staged-garage':(touch?'touch':'keyboard')+'-clear-exit');
  if (familyVisit) {
    const leg=await guidance();
    assert.equal(leg.phase,'side-door');
    const door=leg.route.at(-1);
    console.log('Garage exit path',JSON.stringify({onFoot:onFoot.player,car:await drive(),route:leg.route}));
    for(const waypoint of leg.route.slice(0,-1)) await walkToInterior(waypoint.x,waypoint.z);
    await walkToInterior(door.x+0.85,door.z);
    // Get a full step into the kitchen before asserting arrival. Use the
    // player pose and the real guidance from the same settled world frame.
    const kitchen = {x:door.x-1.55,z:door.z};
    await walkToInterior(kitchen.x,kitchen.z);
    const insideRead = () => {
      const session=window.__TGG_WORLD__.session;
      const {scene,mode,player}=session.debugPose();
      const guide=session.guidance();
      return {scene,mode,player,guide};
    };
    try {
      await page.waitForFunction(() => {
        const session=window.__TGG_WORLD__.session;
        const {scene,mode,player}=session.debugPose();
        const guide=session.guidance();
        return scene==='scene-family-home' && mode==='foot' && player.x<8 && Math.abs(player.z-3.25)<0.4 &&
          guide?.phase==='inside' && guide.arrived===true;
      },null,{timeout:8000});
    } catch(error) {
      console.error('Garage kitchen arrival did not settle',JSON.stringify(await query(insideRead)));
      throw error;
    }
    const inside = await query(insideRead);
    assert.equal(inside.scene,'scene-family-home');
    assert.equal(inside.mode,'foot');
    assert(inside.player.x<8 && Math.abs(inside.player.z-3.25)<0.4,'player must physically reach the kitchen clear of the threshold');
    assert.equal(inside.guide?.phase,'inside');
    assert.equal(inside.guide?.arrived,true);
    assert.doesNotMatch(await page.locator('.w-prompt-label').textContent() || '', /get in your car/);
    await write('touch-family-return-inside');
    console.log(JSON.stringify({input:'emulated touch',stagedOnlyAtDrivewayApproach:true,walkedIntoKitchen:true,
      scene:(await pose()).scene,player:(await pose()).player,vehicle:await drive(),guidance:await guidance()}));
  } else if (!baseline) {
    assert(onFoot.player.x<14.25 && onFoot.player.x>9.6,'player must stay inside after vehicle exit');
    await controls.press('e');
    await waitDrive();
    await controls.down('s');
    try {await worldWhen(()=>window.__TGG_WORLD__.session.sceneName==='neighborhood');}
    finally {await controls.up('s');}
    const state=await drive();
    assert(state.canDrive && state.speed<0,'reverse and driver should survive crossing');
    await write((touch?'touch':'keyboard')+'-back-on-main');
    console.log(JSON.stringify({input:touch?'emulated touch':'keyboard',stagedOnlyAtApproach:true,onFoot:onFoot.player,reverse:state}));
  } else {
    console.log(JSON.stringify({baseline:true,stagedPark:true,exit:onFoot.player}));
  }
} finally { await browser.close(); }
