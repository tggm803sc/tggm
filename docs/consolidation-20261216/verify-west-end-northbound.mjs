import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
const { chromium } = createRequire(join(process.cwd(),'package.json'))('playwright');

const [location, output, executablePath] = process.argv.slice(2);
const mode = 'northbound-green';
assert.deepEqual(Object.keys(networkInterfaces()).sort(),['lo']);
assert.ok(['/usr/local/share/chromium/chrome-linux/chrome','/opt/google/chrome/google-chrome'].includes(executablePath));
const url = new URL(location);
assert.equal(url.origin.startsWith('http://127.0.0.1:'), true);
assert.equal(url.pathname, '/world.html');
assert.equal(url.search + url.hash + url.username + url.password, '');
const browser = await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-component-update']});
const touch = false;
const results = [];
async function traverse({id,x,z,heading,key='w',stopAt}) {
  const context = await browser.newContext({viewport:touch?{width:640,height:400}:{width:960,height:615},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.route('**/*', route => {
      const req=route.request(), target=new URL(req.url());
      if (target.protocol==='data:'||target.protocol==='blob:') return route.continue();
      if (target.origin!==url.origin || !['GET','HEAD'].includes(req.method()) ||
          req.resourceType()==='media' || /\.(mp3|wav|ogg|m4a|flac)$/i.test(target.pathname)) return route.abort();
      return route.continue();
    });
    await context.routeWebSocket('**/*',ws=>ws.close());
    const page = await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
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
        hits:s.trafficHits,violations:s.violations,cash:save.profile.cash,laws:save.settings.trafficLaws!==false,
        green:s.signals?.find(v=>v.id==='studio-west-end')?.z === 'green',
        signal:s.signals?.find(v=>v.id==='studio-west-end')?.z ?? null};
    });
    const start=await read();
    assert.equal(start.scene,'scene-district');
    assert.equal(start.laws,true);
    assert.ok(start.signal,'real West End signal must be present');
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
    const frames=[], limit=Date.now()+110000;
    let waitedForSignal=false;
    const at = () => page.evaluate(() => {
      const s=window.__TGG_WORLD__.session.debugState;
      return {speed:s.van.speed,z:s.van.z,phase:s.signals.find(v=>v.id==='studio-west-end').z};
    });
    while(Date.now()<limit){
      const f=await read(); frames.push(f);
      if(stopAt?.(f)) break;
      if (!waitedForSignal && f.z < -67) {
        if (throttle) await setThrottle(false);
        throttle=false;
        await page.keyboard.down('Space');
        try {
          await page.waitForFunction(() => Math.abs(window.__TGG_WORLD__.session.debugState.van.speed)<0.1);
          const stopped=await at();
          assert.ok(stopped.z > -82, 'must stop outside the legal junction');
          const phase = () => window.__TGG_WORLD__.session.debugState.signals.find(v=>v.id==='studio-west-end').z;
          if (stopped.phase==='green') {
            await page.waitForFunction(`(${phase})() !== "green"`,null,{timeout:55000});
          }
          await page.waitForFunction(`(${phase})() === "green"`,null,{timeout:60000});
          assert.equal((await at()).phase,'green');
          waitedForSignal=true;
        } finally { await page.keyboard.up('Space'); }
        frames.splice(0);
        await setThrottle(true);
        throttle=true;
        continue;
      }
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
    if(id==='northbound') {
      assert.ok(waitedForSignal && end.z<=-105,'must wait outside the signal and clear northbound');
      assert.equal(end.violations,start.violations,'green-light passage without fines required');
      assert.equal(end.cash,start.cash);
      assert.equal(end.condition,start.condition);
      assert.deepEqual(errors,[]);
    }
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
  await traverse({id:'northbound',x:-89,z:-43,heading:Math.PI,stopAt:f=>f.z<=-105});
  console.log('PASS_WEST_END_'+mode.toUpperCase());
} finally {
  if(output) await writeFile(output,JSON.stringify({mode,input:touch?'touch':'keyboard',results},null,2));
  await browser.close();
}

