import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && ['control','candidate'].includes(prefix) && out);
const source = new URL(url);
assert.ok(source.origin.startsWith('http://127.0.0.1:') && source.pathname==='/world.html' && !source.search && !source.hash && !source.username && !source.password);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, reducedMotion:'reduce', serviceWorkers:'block' });
  await page.context().route('**/*',r=>new URL(r.request().url()).origin===source.origin?r.continue():r.abort());
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Front Walk QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.sceneId === 'scene-family-home');
  if (await page.evaluate(() => Boolean(window.__TGG_WORLD__.session.debugBody()?.openingBed))) {
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(() => !window.__TGG_WORLD__.session.debugBody()?.openingBed);
  }
  const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
  // Isolated fixture start; every plotted point after this is actual held touch.
  await page.evaluate(() => { const w=window.__TGG_WORLD__; w.save.world.entry.movingDay.done=Array.from(new Set([...w.save.world.entry.movingDay.done,'pack','gear','wake','load'])); w.session.syncSave(w.save); w.session.applyProfile('mobile-low'); w.session.debugSetHour(12); w.session.debugTeleport(0,6.1,0); });
  console.log('staged '+JSON.stringify(await pose()));
  const cdp = await page.context().newCDPSession(page);
  const samples = [];
  await page.evaluate(() => {
    const qa=window.porchQA={samples:[],images:{},latest:null,stopped:false};
    const sideOf=z=>z>=10.85?'street':'house';
    const sample = t => {
      if(qa.stopped)return;
      const s=window.__TGG_WORLD__.session;
      const f={t,...s.debugPose(),lens:s.cameraPose()};
      const previous=qa.samples.at(-1);
      qa.samples.push(f);
      if(previous && previous.scene!==f.scene){
        const key=sideOf(f.player.z)==='street'?'out':'in';
        if(qa.latest?.scene===previous.scene) qa.images[key+'-before']=qa.latest;
        qa.images[key+'-after']={...f,png:s.captureFrame()};
        qa.latest=null;
      } else if(Math.abs(f.player.z-10.85)<.46 && f.player.speed>.1
          && f.player.z!==qa.latest?.player?.z){
        qa.latest={...f,png:s.captureFrame()};
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  async function walk(target) {
    const deadline=Date.now()+85000;
    let down=false, arrived=false;
    try {
      while(Date.now()<deadline){
        const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
        if(await skip.isVisible())await skip.tap();
        const { player:p }=await pose(), dx=-p.x, dz=target-p.z, distance=Math.hypot(dx,dz);
        if(distance<.14){arrived=true;break;}
        const h=p.yaw+p.orbitYaw, strength=Math.min(.9,Math.max(.4,distance*.55));
        const vx=(-dx*Math.cos(h)+dz*Math.sin(h))*strength/distance, vy=-(dx*Math.sin(h)+dz*Math.cos(h))*strength/distance;
        const rect=await page.locator('.w-stick').boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:down?'touchMove':'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2+vx*rect.width*.38,y:rect.y+rect.height/2+vy*rect.width*.38}]});
        down=true;
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      }
    }finally{if(down)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    const current=await pose();samples.push(current);
    console.log(JSON.stringify({target,arrived,scene:current.scene,player:current.player,errors}));
    assert.ok(arrived,'touch target not reachable '+target);
  }
  await walk(8.3);
  assert.equal(samples[0].scene, 'scene-family-home', 'porch must be the same scene as the living room');
  await page.screenshot({path:join(out,prefix+'-porch.png'),scale:'css'});
  await walk(11.25);
  assert.equal(samples[1].scene,'scene-neighborhood');
  await walk(8.3);
  assert.equal(samples[2].scene,'scene-family-home');
  await walk(6.3);
  assert.equal(samples[3].scene,'scene-family-home');
  const {samples:trace,images} = await page.evaluate(() => {
    window.porchQA.stopped=true;
    return window.porchQA;
  });
  const imagePoses={};
  for(const [key,{png,...f}] of Object.entries(images)){
    assert.match(png??'',/^data:image\/png;base64,/u);
    await writeFile(join(out,prefix+'-'+key+'.png'),Buffer.from(png.split(',')[1],'base64'));
    imagePoses[key]=f;
  }
  const handoffs = [];
  let maxStep = 0;
  let maxGapMs = 0;
  for (let i = 1; i < trace.length; i++) {
    const a=trace[i-1], b=trace[i];
    const move=Math.hypot(b.player.x-a.player.x,b.player.z-a.player.z);
    maxStep=Math.max(maxStep,move);
    maxGapMs=Math.max(maxGapMs,b.t-a.t);
    if (a.scene !== b.scene) {
      const camera=Math.hypot(b.camera.x-a.camera.x,b.camera.y-a.camera.y,b.camera.z-a.camera.z);
      const aim=Math.hypot(...a.lens.target.map((n,k)=>b.lens.target[k]-n));
      const neighbourhood=trace.slice(Math.max(0,i-2),i+4);
      const nearbyPeak=Math.max(...neighbourhood.slice(1).map((p,j)=>Math.hypot(p.camera.x-neighbourhood[j].camera.x,p.camera.y-neighbourhood[j].camera.y,p.camera.z-neighbourhood[j].camera.z)));
      handoffs.push({from:a.scene,to:b.scene,z:b.player.z,move,camera,aim,nearbyPeak,gapMs:b.t-a.t,
        speed:b.player.speed,yawDelta:Math.abs(b.player.yaw-a.player.yaw),a,b});
    }
  }
  const receipt={input:'390×844 Chromium touch via Input.dispatchTouchEvent; mobile-low renderer; reduced motion',stagedOnce:true,samples,handoffs,imagePoses,maxStep,maxGapMs,trace,pageErrors:errors};
  await writeFile(join(out,prefix+'.json'),JSON.stringify(receipt,null,2));
  console.log('Q009 receipt',JSON.stringify({...receipt,trace:undefined}));
  assert.equal(handoffs.length,2);
  assert.deepEqual(Object.keys(imagePoses).sort(),['in-after','in-before','out-after','out-before']);
  assert.ok(maxStep<0.48,'player displacement exceeded 0.48 m');
  assert.ok(handoffs.every(f=>Math.abs(f.z-10.85)<0.3 && f.yawDelta<0.04 && f.speed>0));
  assert.deepEqual(errors,[]);
  if(prefix==='candidate'){
    assert.ok(handoffs.every(f=>f.camera<1.25 && f.nearbyPeak<1.25),'camera exceeded 1.25 m across or next to the seam');
    assert.ok(handoffs.every(f=>f.aim<1.25),'aim exceeded 1.25 m across the seam');
  }
} finally { await browser.close(); }
