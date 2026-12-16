import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [location, mode, output] = process.argv.slice(2);
const url = new URL(location);
assert.equal(url.origin.startsWith('http://127.0.0.1:'), true);
assert.equal(url.pathname, '/world.html');
assert.equal(url.search + url.hash + url.username + url.password, '');
assert.ok(['baseline','candidate','south-and-wall'].includes(mode));
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const touch = process.env.TGG_INPUT === 'touch';
const results = [];
async function traverse({id,x,z,heading,key='w',stopAt}) {
  const context = await browser.newContext({viewport:touch?{width:640,height:400}:{width:960,height:615},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue():route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    const press = locator => touch ? locator.tap() : locator.click();
    const click = name => press(page.getByRole('button',{name}).first());
    const next = () => click(/^continue$/i);
    await click(/^start a new life/i);
    await page.getByLabel('Character name').first().fill('Jordan Road QA');
    await next(); await press(page.locator('.w-card-choice').first()); await next(); await next();
    await press(page.locator('.w-card-choice').filter({hasText:'Music Producer'})); await next(); await click(/^start career$/i);
    await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
    await press(page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:/family sedan|borrowed|meridian horizon/i}).first());
    await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
    const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
    if (await skip.isVisible()) await press(skip);
    await page.evaluate(({x,z,heading})=>{
      const {save,session}=window.__TGG_WORLD__;
      if(save.world.garage.activeVehicleId!=='family-sedan') throw Error('Not the family sedan');
      delete save.world.entry.starterGaragePending;
      session.syncSave(save);
      session.applyProfile('mobile-low');
      // Restore exactly one disposable checkpoint through the normal car safety checks.
      const restored=session.restoreWorldPosition({version:1,sceneId:'scene-district',mode:'vehicle',
        player:{x,y:0,z,heading},vehicle:{id:'family-sedan',x,z,heading},seatId:'driver'});
      if (!restored.restored) throw Error('Test approach is not a safe checkpoint: '+JSON.stringify(restored));
      session.debugSetHour(12);
    },{x,z,heading});
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
    const read=()=>page.evaluate(() => {
      const {session,save}=window.__TGG_WORLD__;
      const s=session.debugState, d=session.debugDriveState();
      return {scene:s.sceneId,x:d.x,z:d.z,speed:d.speed,heading:d.heading,
        condition:save.world.garage.vehicles.find(v=>v.id==='family-sedan')?.condition,
        hits:s.trafficHits,violations:s.violations};
    });
    const start=await read();
    assert.equal(start.scene,'scene-district');
    const cdp = touch ? await context.newCDPSession(page) : null;
    const setThrottle = async held => {
      if (!touch) return held ? page.keyboard.down(key) : page.keyboard.up(key);
      const stick = page.locator('.w-stick');
      const box = held ? await stick.boundingBox() : null;
      if (held) assert.ok(box, 'touch throttle must be visible');
      await cdp.send('Input.dispatchTouchEvent', {type:held?'touchStart':'touchEnd',touchPoints:held?[{id:1,x:box.x+box.width/2,y:box.y+box.height/2-box.width*0.42}]:[]});
    };
    await setThrottle(true);
    let throttle = true;
    const frames=[], limit=Date.now()+75000;
    while(Date.now()<limit){
      const f=await read(); frames.push(f);
      if(stopAt?.(f)) break;
      // Normal key pulses keep the car below the district speed limit.
      if (throttle && f.speed >= 10) { await setThrottle(false); throttle=false; }
      else if (!throttle && f.speed < 7) { await setThrottle(true); throttle=true; }
      if(frames.length>=11) {
        const recent=frames.slice(-10);
        if(Math.hypot(recent.at(-1).x-recent[0].x,recent.at(-1).z-recent[0].z)<0.15 &&
           Math.hypot(f.x-start.x,f.z-start.z)>1.5) break;
      }
      await page.waitForTimeout(180);
    }
    if (throttle) await setThrottle(false);
    const end=await read();
    console.log(id,JSON.stringify({start,end,samples:frames.length}));
    results.push({id,start,end,frames});
    if(id==='baseline') assert.ok(end.z > -64 && end.z < -55,'old wall must still block the northbound fixture');
    if(id==='northbound') assert.ok(end.z<=-105,'must clear northbound intersection, not detour');
    if(id==='southbound') assert.ok(end.z>=-43,'must pass the old wall southbound, not detour');
    if(id==='northbound'||id==='southbound'){
      assert.ok(frames.every(f=>f.scene===start.scene && Math.abs(f.x-x)<1.4),'remain in the direct lane');
      assert.equal(end.hits,start.hits);
      // District traffic fines independently wear the car by 2 points each.
      // Do not confuse red-light enforcement with hitting the moved storefront.
      assert.equal(end.condition, start.condition - 2 * (end.violations - start.violations), 'no collision wear beyond traffic-law fines');
    }
    if(id==='solid-wall'){
      assert.ok(end.x>-83 && end.x<-77.6,'the relocated frontage stops an ordinary eastbound drive');
      assert.ok(Math.abs(end.z-z)<1.0);
      assert.ok(end.x-start.x>6,'prove approach before rejecting passage');
    }
  } finally { await context.close(); }
}
try {
  if(mode==='baseline') await traverse({id:'baseline',x:-92,z:-43,heading:Math.PI});
  else {
    if (mode === 'candidate') await traverse({id:'northbound',x:-89,z:-43,heading:Math.PI,stopAt:f=>f.z<=-105});
    await traverse({id:'southbound',x:-95,z:-105,heading:0,stopAt:f=>f.z>=-43});
    await traverse({id:'solid-wall',x:-91,z:-69,heading:Math.PI/2});
  }
  console.log('PASS_WEST_END_'+mode.toUpperCase());
} finally {
  if(output) await writeFile(output,JSON.stringify({mode,input:touch?'touch':'keyboard',results},null,2));
  await browser.close();
}

