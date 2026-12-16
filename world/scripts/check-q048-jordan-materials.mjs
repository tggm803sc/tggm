/** Disposable QA of Jordan's authored 3D model in the production entry point. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [target, out] = process.argv.slice(2);
assert.match(target || '', /^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out, 'evidence directory required');
const world = new URL(target);
await mkdir(out, {recursive:true});
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1120,height:740},hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(65000);
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===world.origin ? route.continue() : route.abort());
  await page.goto(world.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next(); await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-family-home',null,{timeout:90000});

  const waitWake=()=>page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || '') || Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip')),null,{timeout:90000});
  await waitWake();
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) await skip.tap();
  await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''),null,{timeout:45000});
  await page.locator('.w-touch-btn.interact').tap();
  await page.waitForFunction(()=>{
    const w=window.__TGG_WORLD__, s=w.session;
    return w.save.world.entry.movingDay.done.includes('wake') && !s.debugBody()?.cinematic &&
      s.playerIdentity?.status==='licensed' && s.debugState.bodyVisible;
  }, null,{timeout:60000});

  const shots=[
    {id:'indoor-living',scene:'scene-family-home',hour:11,x:-1.4,z:5.55,cx:1.85,cz:5.55},
    {id:'indoor-alt',scene:'scene-family-home',hour:11,x:-.80,z:4.65,cx:2.45,cz:4.65},
    {id:'outdoor-day',scene:'scene-corridor',hour:14,x:33.6,z:164.3,cx:33.15,cz:161.5},
    {id:'outdoor-night',scene:'scene-corridor',hour:1,x:33.6,z:164.3,cx:33.15,cz:161.5},
  ];
  const frames=[];
  for(const shot of shots) {
    const camera=await page.evaluate(({scene,hour,x,z,cx,cz})=>{
      const s=window.__TGG_WORLD__.session;
      s.endPhotoMode();
      if(s.debugState.sceneId!==scene) s.enterScene(scene);
      s.debugSetDay(1);
      s.debugSetHour(hour);
      const heading=Math.atan2(cx-x,cz-z);
      s.debugTeleport(x,z,heading);
      if(scene==='scene-family-home'){
        // Use the native photo ray to keep the lens out of walls. Stay on a
        // lateral line within the same room, not across a room boundary.
        s.startPhotoMode();
        const pose={yaw:heading+Math.PI,pitch:-.24,distance:Math.hypot(cx-x,cz-z)};
        s.setPhotoPose(pose);
        return {mode:'native-photo',request:pose,requestedEye:{x:cx,y:1.3,z:cz}};
      }
      // A collision-driven eye camera can leave the model hidden when an
      // observer pose is pinned. First solve a clear third-person view.
      for(const yaw of [0,1.57,-1.57,3.14,.78,-.78,2.36,-2.36,0]) {
        const b=s.debugBody();
        if(b?.visible && b.visibleSkinnedMeshes>0) break;
        s.debugCamera({yaw,pitch:0,distance:2.8});
      }
      return s.debugObserve({x:cx,y:1.3,z:cz,tx:x,ty:.88,tz:z});
    },shot);
    await page.evaluate((count)=>new Promise(resolve=>{
      let n=0; const step=()=>++n>=count?resolve():requestAnimationFrame(step); requestAnimationFrame(step);
    }), camera.mode==='native-photo' ? 24 : 8);
    const r=await page.evaluate(()=>{
      const w=window.__TGG_WORLD__, s=w.session;
      return {pose:s.debugPose(),body:s.debugBody(),head:s.debugHead(),identity:s.playerIdentity,light:s.debugState.timeOfDay,
        hour:s.debugState.hour,weather:s.debugState.weather.label,graphics:w.graphics().profile};
    });
    assert.equal(r.pose.scene,shot.scene);
    assert.equal(r.identity.asset,'casual-man-cc0');
    const meshVisible=r.body.visible && r.body.visibleSkinnedMeshes>0 && r.body.visibleTriangles>=1000;
    const actualCamera=camera.camera || r.pose.camera;
    const [dx,dz]=[actualCamera.x-r.head.x,actualCamera.z-r.head.z];
    const front=Math.max(-1,Math.min(1,(dx*r.head.fx+dz*r.head.fz)/Math.hypot(dx,dz)/Math.hypot(r.head.fx,r.head.fz)));
    const judgedReady=meshVisible && front>.90;
    const frame={id:shot.id,...r,camera,actualCamera,front,judgedReady};
    const photo=await page.evaluate(()=>window.__TGG_WORLD__.session.capturePhoto());
    assert.ok(photo?.width>300 && photo.height>220,'real canvas capture required');
    await writeFile(join(out,shot.id+'.png'),Buffer.from(photo.dataUrl.split(',')[1],'base64'));
    frames.push(frame);
    console.log('Q048 FRAME '+JSON.stringify({id:shot.id,scene:r.pose.scene,camera:actualCamera,light:r.light,hour:r.hour,body:r.body,front}));
  }
  assert.deepEqual(frames[2].camera,frames[3].camera,'exterior day/night must have identical lens pose');
  assert.equal(frames[2].light,'day'); assert.equal(frames[3].light,'night');
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'q048-evidence.json'),JSON.stringify({disposable:true,staged:true,hudFreeActualCanvas:true,physicalDevice:false,
    source:process.env.TGG_CAPTURE_SHA || null,browser:browser.version(),frames},null,2)+'\n');
  assert.ok(frames.slice(0,2).some(x=>x.judgedReady) && frames.slice(2).every(x=>x.judgedReady), 'insufficient eligible front-facing genuine geometry; frames retained for inspection');
} finally { await browser.close(); }
