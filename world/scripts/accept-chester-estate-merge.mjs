import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [base, out] = process.argv.slice(2);
const url = new URL(base);
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.pathname === '/world.html'
  && !url.search && !url.hash && !url.username && !url.password && out, 'Disposable loopback /world.html required');
await mkdir(out, { recursive:true });
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let page;
try {
  page = await browser.newPage({viewport:{width:1000,height:650},reducedMotion:'reduce',serviceWorkers:'block'});
  await page.context().route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  page.setDefaultTimeout(60000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const click = name => page.getByRole('button',{name}).first().click();
  const next = () => click(/^continue$/i);
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Jordan Merge QA');
  await next(); await page.locator('.w-card-choice').first().click(); await next(); await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click(); await next(); await click(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:/family sedan|borrowed|meridian horizon/i}).first().click();
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skip.isVisible()) await skip.click();
  await page.evaluate(() => {
    const {save,session} = window.__TGG_WORLD__;
    if (save.world.garage.activeVehicleId !== 'family-sedan') throw new Error('Not the selected family sedan');
    delete save.world.entry.starterGaragePending;
    session.syncSave(save);
    // Stock low quality removes software-renderer lag; keyboard, actor and collision paths are unchanged.
    session.applyProfile('mobile-low');
    session.enterScene('scene-neighborhood');
    session.debugEnterVehicle('driver');
    // One fixture of the approach side, not a replay of the already-passed turn.
    session.debugDrive({x:12.2,z:4.9,speed:0,heading:0.87});
    session.debugSetHour(12);
    session.debugSetVehicleCamera('chase-far');
  });
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await page.keyboard.down('Space');

  await page.evaluate(() => {
    const qa = window.__q007 = { frames:[], phase:'yield' };
    const actorDims = {
      'chester-eastbound-estate':[2.14,.94],
      'chester-westbound-saloon':[2.07,.95], 'chester-77x':[4.45,1.17],
    };
    // Stock Horizon collision geometry from vehicle-config.js: GT dimensions
    // scaled .98 width/1.02 length and rounded at 1 mm; conservative .93/2.45.
    const row = () => {
      const {save,session} = window.__TGG_WORLD__;
      const s = session.debugState, c = session.debugDriveState();
      const angle = c.heading;
      const xRadius = Math.abs(Math.sin(angle))*2.45 + Math.abs(Math.cos(angle))*.93;
      const zRadius = Math.abs(Math.cos(angle))*2.45 + Math.abs(Math.sin(angle))*.93;
      const carBox = {x1:c.x-xRadius,x2:c.x+xRadius,z1:c.z-zRadius,z2:c.z+zRadius};
      const cars = (s.vehicles ?? []).filter(a=>actorDims[a.id]).map(a => {
        const [halfLength,halfWidth] = actorDims[a.id];
        const box = {x1:a.x-halfLength,x2:a.x+halfLength,z1:a.z-halfWidth,z2:a.z+halfWidth};
        const overlap = carBox.x1 < box.x2 && box.x1 < carBox.x2 && carBox.z1 < box.z2 && box.z1 < carBox.z2;
        return {...a,box,overlap,gap:box.x1-carBox.x2};
      });
      return {ms:Math.round(performance.now()),phase:qa.phase,scene:s.sceneId,car:c,carBox,
        hits:s.trafficHits,violations:s.violations,condition:save.world.garage.vehicles.find(v=>v.id==='family-sedan').condition,cars};
    };
    qa.row=row;
    const sample=()=>{ qa.frames.push(row()); if(!qa.stop) requestAnimationFrame(sample); };
    requestAnimationFrame(sample);
  });
  const initial = await page.evaluate(() => window.__q007.row());
  assert.equal(initial.scene,'scene-neighborhood');
  assert.ok(Math.abs(initial.car.speed)<.05 && initial.carBox.z2 < 7.5,JSON.stringify(initial));
  console.log('Q007 staged outside road edge z=7.5',JSON.stringify(initial));
  const take = async label => {
    const data = await page.evaluate(() => ({row:window.__q007.row(),png:window.__TGG_WORLD__.session.captureFrame()}));
    assert.match(data.png ?? '',/^data:image\/png;base64,/u);
    await writeFile(join(out,label+'.png'),Buffer.from(data.png.split(',')[1],'base64'));
    console.log('Q007 frame',label,JSON.stringify(data.row));
    return data.row;
  };
  await page.waitForFunction(() => {
    const qa=window.__q007, f=qa.row(), a=f.cars.find(a=>a.id==='chester-eastbound-estate');
    return a && a.x>f.car.x-15 && a.box.x2<f.carBox.x1-.5 && a.speed>2;
  },null,{timeout:255000});
  await take('01-estate-approaching-player-holds');
  await page.waitForFunction(() => {
    const f=window.__q007.row(), a=f.cars.find(a=>a.id==='chester-eastbound-estate');
    return a && a.gap>=4 && a.gap<=14 && a.speed>2;
  },null,{timeout:35000});
  const passed = await take('02-estate-rear-cleared-player-holds');
  assert.ok(passed.carBox.z2<7.5 && Math.abs(passed.car.speed)<.05,JSON.stringify(passed));
  await page.evaluate(() => { window.__q007.phase='merge'; });
  await page.keyboard.up('Space');
  const keys = new Set();
  const set = async wanted => {
    for (const key of keys) if (!wanted.includes(key)) {await page.keyboard.up(key);keys.delete(key);}
    for (const key of wanted) if (!keys.has(key)) {await page.keyboard.down(key);keys.add(key);}
  };
  const deadline=Date.now()+90000;
  let lane, follow;
  try {
    while (Date.now()<deadline) {
      const f = await page.evaluate(() => window.__q007.row());
      const c=f.car;
      assert.ok(c.canDrive && f.scene==='scene-neighborhood',JSON.stringify(f));
      if (f.carBox.z1>=7.5 && f.carBox.z2<=12 && Math.abs(c.heading-Math.PI/2)<.17 && c.speed>1) {
        lane??=f;
        if(c.x-lane.car.x>=2.5){follow=f;break;}
      }
      const wanted=[];
      if(c.speed<3.6) wanted.push('w');
      if(c.z>=7.95 && c.heading<1.54) wanted.push('a');
      else if(c.heading>1.62) wanted.push('d');
      await set(wanted);
      await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(resolve)));
    }
  } finally { await set([]); }
  assert.ok(lane && follow,'Did not follow in the eastbound road lane. Last: '+JSON.stringify(await page.evaluate(()=>window.__q007.row())));
  await take('03-following-estate-in-eastbound-lane');
  const frames=await page.evaluate(() => {window.__q007.stop=true;return window.__q007.frames;});
  const estate = f=>f.cars.find(a=>a.id==='chester-eastbound-estate');
  const lead = frames.findLastIndex(f=>f.phase==='yield' && estate(f)?.box.x2<f.carBox.x1-.5);
  assert.ok(lead>=0,'No approaching eastbound estate observed before Jordan entered');
  const course=frames.slice(lead).filter(f=>f.ms<=follow.ms);
  const plate=course.findIndex(f=>f.phase==='yield' && estate(f)?.box.x1<=f.car.x && estate(f)?.box.x2>=f.car.x);
  const firstRearAhead=course.findIndex(f=>f.phase==='yield' && (estate(f)?.gap ?? -Infinity)>0.25);
  const entry=course.findIndex(f=>f.phase==='merge' && f.carBox.z2>=7.5);
  assert.ok(plate>0 && firstRearAhead>plate && entry>firstRearAhead,'Approach / pass while yielding / cross order missing');
  assert.ok(course.slice(0,entry).filter(f=>f.phase==='yield').every(f=>Math.abs(f.car.speed)<.05 && f.carBox.z2<7.5));
  assert.ok(course.every((f,i) => estate(f) && (i===0 || estate(f).x+0.03>=estate(course[i-1]).x)), 'Actor absent or wrapped before finish');
  const inMotion=course.slice(entry);
  const minGap=Math.min(...inMotion.map(f=>estate(f).gap));
  assert.ok(minGap>1.25,'Unestablished rear-to-front clearance: '+minGap);
  assert.ok(course.every(f=>!f.cars.some(a=>a.overlap) && f.hits===initial.hits && f.condition===initial.condition
    && f.violations===initial.violations && f.scene===initial.scene),'Overlap, collision, violation or scene reset');
  assert.ok(follow.carBox.z1>=7.5 && follow.carBox.z2<=12 && follow.car.x>lane.car.x && estate(follow)?.gap>1.25);
  const receipt={fixture:'Fresh browser career, main production entrypoint; seated car staged on approach side once, estate follows unmodified lane simulation. Brake, drive and steer use DOM keyboard events.',browser:browser.version(), renderProfile:await page.evaluate(() => window.__TGG_WORLD__.session.graphics().profile),
    lane:{eastboundRange:[7.5,12],direction:'+x'}, sampleCount:course.length,minGap,
    approach:course[0], passingWhileHeld:course[plate], rearClearedWhileHeld:course[firstRearAhead],
    laneEntry:course[entry],laneAligned:lane,follow};
  console.log('Q007 PASS',JSON.stringify(receipt));
  await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2));
} finally {
  if(page) try {
    const samples=await page.evaluate(()=>window.__q007?.frames ?? []);
    await writeFile(join(out,'trace.json'),JSON.stringify(samples));
  } catch(error) { console.error('Trace export unavailable',error.message); }
  await browser.close();
}
