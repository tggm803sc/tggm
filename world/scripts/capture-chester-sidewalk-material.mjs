/** Matched staged Chester sidewalk captures in the actual TGG World renderer. No playthrough claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type()==='error' && /WebGLProgram|shader error|VALIDATE_STATUS/i.test(msg.text())) errors.push(msg.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Chester Pavement QA');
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
  const footprint = await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.applyDisplayProfile('mobile-low', { silent: true });
    session.enterScene('scene-neighborhood', { spawn: { x: 12, z: 8, heading: 0 } });
    session.debugSetHour(11);
    const pose = session.debugPose();
    return { scene: pose.scene, colliders: pose.colliders, surfaces: pose.surfaces };
  });
  assert.equal(footprint.scene, 'scene-neighborhood');
  const shots = [
    { name: 'market-sidewalk', x: 12.2, y: 1.50, z: 16.68, tx: 16.2, ty: 0.09, tz: 17.05 },
    { name: 'main-street-north-sidewalk', x: 13.1, y: 1.57, z: 6.90, tx: 18.3, ty: 0.09, tz: 6.25 },
  ];
  const frames = [];
  for (const { name, ...pose } of shots) {
    const trials = [];
    let actual;
    for (let repeat = 0; repeat < 2; repeat++) {
      const trial = await page.evaluate((pose) => {
        const { session, graphics } = window.__TGG_WORLD__;
        // Rebuild the same disposable scene so both passes start with the
        // same traffic, culling and adaptive-budget history.
        session.applyDisplayProfile('mobile-low', { silent: true });
        session.enterScene('scene-neighborhood', { spawn: { x: 12, z: 8, heading: 0 } });
        session.debugSetHour(11);
        const actual = session.debugObserve(pose);
        return new Promise((resolve, reject) => {
          let previous = session.debugFrameStats().frames;
          let warmup = 2, callbacks = 0;
          const samples = [];
          const step = () => {
            if (++callbacks > 180) return reject(new Error('No new rendered frames at this pose'));
            const rendered = session.debugFrameStats().frames;
            if (rendered > previous) {
              previous = rendered;
              if (warmup) warmup--;
              else {
                const g = graphics();
                const { profile, renderer, webgl, pixelRatio, shadows, shadowMapSize, drawDistance,
                  post, ambientOcclusion, qualityStep, qualityLever } = g;
                samples.push({
                  rendered, scene: session.debugPose().scene, draws:g.render.calls, triangles:g.render.triangles, textures:g.render.textures,
                  config:{profile,renderer,webgl,pixelRatio,shadows,shadowMapSize,drawDistance,post,ambientOcclusion,qualityStep,qualityLever},
                });
                if (samples.length === 4) return resolve({ actual, samples });
              }
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }, pose);
      actual ??= trial.actual;
      assert.deepEqual(trial.actual, actual);
      for (const sample of trial.samples) {
        assert.equal(sample.scene, 'scene-neighborhood');
        assert.equal(sample.config.profile, 'mobile-low');
        assert.ok(sample.draws > 10, 'capture has no rendered world');
      }
      trials.push(trial.samples);
    }
    const path = join(out, prefix + '-' + name + '.png');
    await page.screenshot({ path, timeout: 60000, scale: 'css' });
    const surface = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPick().find(hit=>hit.name==='chester-cut-sidewalks') ?? null);
    assert.ok(surface, name + ': camera must actually hit the sidewalk');
    frames.push({ name, actual, surface, trials });
  }

  // Separate active render timing from the staged pictures. Start pose is QA,
  // but each measured step is generated by the normal on-screen touch stick.
  const walking = [];
  const cdp = await page.context().newCDPSession(page);
  for (let repeat = 0; repeat < 2; repeat++) {
    await page.evaluate(() => {
      const {session} = window.__TGG_WORLD__;
      session.applyDisplayProfile('mobile-low', {silent:true});
      session.enterScene('scene-neighborhood',{spawn:{x:13,z:6.3,heading:Math.PI/2}});
      session.debugSetHour(11);
      session.debugFace(Math.PI/2);
      session.debugSetCamera({yaw:0,pitch:0.14,distance:4});
    });
    // Let SwiftShader's adaptive warm-up finish before recording the route.
    await page.waitForTimeout(6500);
    const box = await page.locator('.w-stick').boundingBox();
    assert.ok(box && box.width > 20, 'normal touch movement control is unavailable');
    const touchPoints = [{id:1,x:box.x+box.width/2,y:box.y+box.height/2-box.width*0.25}];
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
      walking.push(await page.evaluate(() => new Promise((resolve,reject) => {
        const {session,graphics} = window.__TGG_WORLD__;
        const end = performance.now()+18000;
        const read = () => {
          const {player:{x,z},scene,mode} = session.debugPose();
          const { profile, renderer, pixelRatio, shadows, shadowMapSize, drawDistance, post, ambientOcclusion, qualityStep, stats } = graphics();
          return {x,z,scene,mode,config:{profile,renderer,pixelRatio,shadows,shadowMapSize,drawDistance,post,ambientOcclusion,qualityStep,farScale:stats.drawScale??1}};
        };
        const initial = read();
        let prior = session.debugFrameStats().frames, last = null;
        const samples = [];
        function step(now) {
          if (performance.now()>end) return reject(new Error('normal touch walk did not reach the sidewalk endpoint'));
          const frames = session.debugFrameStats().frames;
          if (frames!==prior) {
            if (frames!==prior+1) return reject(new Error('missing successive renderer frame timing'));
            prior=frames;
            const position = read();
            if (last!==null) samples.push({ms:now-last,...position});
            last=now;
            if (position.x>=17) return resolve({initial,end:position,samples,elapsedMs:samples.reduce((n,row)=>n+row.ms,0)});
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      })));
    } finally {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, input: 'emulated touch, Chromium SwiftShader', footprint, viewport: page.viewportSize(), frames, walking }, null, 2));
  console.log(JSON.stringify({frames,walking}));
} finally { await browser.close(); }
