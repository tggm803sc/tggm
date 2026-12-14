#!/usr/bin/env node
/** Built-bundle gate, not a physical Android measurement.
 * node scripts/check-player-identity-release.mjs http://127.0.0.1:4173 [evidence-dir]
 */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173');
if (base.pathname.endsWith('/world.html')) base.pathname = base.pathname.slice(0, -'world.html'.length);
if (!base.pathname.endsWith('/')) base.pathname += '/';
const game = new URL('world.html', base).href;
const evidenceDir = path.resolve(process.argv[3] || process.env.TGG_WORLD_EVIDENCE || 'artifacts/player-identity');
const expected = 'casual-man-cc0';
const networkAsset = /\/casual-man-(mobile|rigged)(?:-[\w-]+)?\.glb$/i;
const variantOf = (url) => {
  const parsed = new URL(url);
  return parsed.searchParams.has('import') ? null : networkAsset.exec(parsed.pathname)?.[1] || null;
};
const full = 'rigged';
await mkdir(evidenceDir, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const report = { url: game, revision: process.env.GITHUB_SHA || null, viewport: { width: 390, height: 844 }, emulatedTouch: true, cases: [] };

async function createLife(page, intercept) {
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().tap();
  await page.getByLabel('Character name').first().fill('Release QA');
  const advance = () => page.getByRole('button', { name: /^continue$/i }).first().tap();
  await advance();
  await page.locator('.w-card-choice').first().tap();
  await advance();
  await advance();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).tap();
  await advance();
  await page.getByRole('button', { name: /^start career$/i }).first().tap();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  intercept();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap({ noWaitAfter: true });
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene === 'scene-family-home', null, { timeout: 90000 });
}

async function checkGameAssets(page) {
  const saved=()=>page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1'));
  await page.keyboard.press('p');
  const phone=page.locator('.w-phone');
  await phone.getByRole('button',{name:'Phone home',exact:true}).tap();
  await phone.getByRole('button',{name:/^Profile( |$)/i}).first().tap();
  await phone.getByRole('button',{name:'Change look',exact:true}).tap();
  await page.getByRole('button',{name:'3D Builder',exact:true}).tap();
  const builder=page.getByRole('dialog',{name:'TGG 3D World Builder'});
  const before=await saved();
  const stats=builder.locator('.w-builder-stat').first();
  const workshop=await stats.innerText();
  await builder.getByRole('tab',{name:/Game Assets/}).tap();
  await builder.getByRole('button',{name:'Preview Meridian Horizon',exact:true}).tap();
  await builder.locator('[data-game-preview="world-horizon"]').waitFor();
  await builder.locator('.w-builder-viewport canvas').waitFor({state:'visible'});
  const measured=await stats.innerText();
  assert.match(measured,/^[1-9][\d,]* meshes · [1-9][\d,]* triangles · [1-9][\d,]* materials$/);
  assert.notEqual(measured,workshop,'preview must replace the Workshop mesh counts');
  assert.equal(await builder.getByRole('button',{name:/save current scene|approve for world|export glb/i}).count(),0);
  await page.screenshot({path:path.join(evidenceDir,'builder-meridian-horizon.png'),timeout:15000});
  await builder.getByRole('button',{name:'Preview Family Bedroom Studio',exact:true}).tap();
  await builder.locator('[data-game-preview="family-bedroom-studio"]').waitFor();
  const intensity=builder.getByRole('slider',{name:'Bedside light'});
  await intensity.focus();
  await intensity.press('End');
  const [revisionDownload]=await Promise.all([
    page.waitForEvent('download'),
    builder.getByRole('button',{name:'Export bedroom revision JSON'}).tap(),
  ]);
  const revision=JSON.parse(await readFile(await revisionDownload.path(),'utf8'));
  assert.equal(revision.schema,'tgg.family-bedroom-study.v1');
  assert.equal(revision.intensity,6);
  await writeFile(path.join(evidenceDir,'bedroom-revision.json'), JSON.stringify(revision));
  await page.screenshot({path:path.join(evidenceDir,'builder-family-bedroom-study.png'),timeout:15000});
  await builder.getByRole('tab',{name:/Workshop/}).tap();
  assert.equal(await stats.innerText(),workshop,'leaving restores the editable Workshop subject');
  assert.equal(await saved(),before,'asset review must not write the career save');
  return {asset:'Meridian Horizon',stats:measured,bedroomRevision:revision,workshopRestored:true,careerUnchanged:true};
}

async function readState(page) {
  return page.evaluate(() => {
    const session = window.__TGG_WORLD__?.session;
    if (!session) return null;
    const state = session.debugState;
    return {
      pose: session.debugPose(),
      identity: session.playerIdentity,
      body: session.debugBody(),
      state: { body: state.body, role: state.bodyRole, visible: state.bodyVisible },
      exposure: window.__TGG_QA_WRONG_PLAYER__.exposure,
      sampledFrames: window.__TGG_QA_WRONG_PLAYER__.frames,
    };
  });
}

function assertVisibleLicensed(snapshot) {
  assert.equal(snapshot.identity.status, 'licensed', JSON.stringify(snapshot.identity));
  assert.equal(snapshot.identity.asset, expected);
  assert.equal(snapshot.state.body, expected);
  assert.equal(snapshot.state.visible, true);
  assert.equal(snapshot.body.visible, true);
  assert.ok(snapshot.body.visibleSkinnedMeshes > 0, 'no visible skinned player mesh in active level');
  assert.ok(snapshot.body.visibleTriangles >= 1000, 'active player is empty or a placeholder detail level');
  assert.ok(snapshot.sampledFrames > 0, 'no player frames were sampled');
  assert.deepEqual(snapshot.exposure, [], 'a visible non-Casual-Man player was exposed during loading');
}

async function waitLicensed(page) {
  await page.waitForFunction(() => {
    const session = window.__TGG_WORLD__?.session;
    return session?.playerIdentity.status === 'licensed' && session.debugState.bodyVisible;
  }, null, { timeout: 45000 });
}

async function wake(page) {
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  await page.waitForFunction(() => /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || '')
    || Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip')), null, { timeout: 30000 });
  if (await skip.isVisible()) await skip.tap();
  await page.waitForFunction(() => /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''), null, { timeout: 30000 });
  await page.locator('.w-touch-btn.interact').tap();
  await page.waitForFunction(() => {
    const game = window.__TGG_WORLD__;
    return game.save.world.entry.movingDay.done.includes('wake') && !game.session.debugBody()?.cinematic;
  }, null, { timeout: 30000 });
}

async function walk(page, evidencePath) {
  const cdp = await page.context().newCDPSession(page);
  const stick = await page.locator('.w-stick').boundingBox();
  assert.ok(stick, 'missing touchscreen thumbstick');
  const before = await readState(page);
  const x = stick.x + stick.width / 2, y = stick.y + stick.height / 2;
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [{ x, y, id: 1 }]);
  try {
    await send('touchMove', [{ x, y: y - stick.height * 0.38, id: 1 }]);
    await page.waitForFunction(({ x, z }) => {
      const session = window.__TGG_WORLD__.session;
      const { player } = session.debugPose();
      const role = session.debugState.bodyRole;
      return Math.hypot(player.x - x, player.z - z) >= 0.45 && (role === 'walk' || role === 'jog');
    }, before.pose.player, { timeout: 12000 });
    const walking = await readState(page);
    await page.screenshot({ path: evidencePath, timeout: 15000 });
    return walking;
  } finally {
    await send('touchEnd', []);
    await cdp.detach();
  }
}

async function runCase(name, mode) {
  const entry = { name, mode, requests: [], errors: [] };
  report.cases.push(entry);
  console.log(`CHECK ${name}`);
  const page = await browser.newPage({ viewport: report.viewport, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(45000);
  let armed = false;
  let blocked = true;
  const clock = Date.now();
  page.on('pageerror', error => entry.errors.push(String(error.message)));
  page.on('response', response => {
    const variant = variantOf(response.url());
    if (variant) entry.requests.push({ variant, outcome: response.status(), armed, ms: Date.now() - clock });
  });
  await page.route(url => Boolean(variantOf(url.href)), async route => {
    const variant = variantOf(route.request().url());
    if (blocked && (mode === 'both-down' || (mode === 'alternate' && variant === 'mobile'))) {
      entry.requests.push({ variant, outcome: 'test-abort', armed, ms: Date.now() - clock });
      await route.abort('connectionreset');
      return;
    }
    await route.continue();
  });
  await page.addInitScript(() => {
    // Read only session evidence, without debug movement, spawned actors, or
    // an asset warmed by the test. Sample from first published session frame.
    const observation = window.__TGG_QA_WRONG_PLAYER__ = { frames: 0, exposure: [] };
    function frame() {
      const session = window.__TGG_WORLD__?.session;
      if (session) {
        const identity = session.playerIdentity;
        const state = session.debugState;
        observation.frames++;
        if (state.bodyVisible && (identity?.status !== 'licensed' || state.body !== 'casual-man-cc0') && observation.exposure.length < 20) {
          observation.exposure.push({ status: identity?.status ?? null, body: state.body, visible: state.bodyVisible });
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  try {
    await createLife(page, () => { armed = true; });
    const career = () => page.evaluate(() => ({
      id: window.__TGG_WORLD__.save.profile.id,
      createdAt: window.__TGG_WORLD__.save.createdAt,
      documentStart: performance.timeOrigin,
    }));
    if (mode === 'both-down') {
      const retry = page.getByRole('button', { name: /try again/i });
      await page.getByText(/the 3d player could not load/i).waitFor({ timeout: 45000 });
      await retry.waitFor({ timeout: 15000 });
      entry.unavailable = await readState(page);
      assert.equal(entry.unavailable.state.visible, false, 'a body was rendered with both assets blocked');
      assert.deepEqual(entry.unavailable.exposure, [], 'the blocked load exposed a substitute player');
      for (const variant of ['mobile', full]) {
        assert.ok(entry.requests.some(row => row.variant === variant && row.outcome === 'test-abort'),
          `the blocked-load case never exercised ${variant}`);
      }
      await page.screenshot({ path: path.join(evidenceDir, `${name}-blocked.png`), timeout: 15000 });
      const previousCareer = await career();
      blocked = false;
      await retry.tap();
      await waitLicensed(page);
      assert.deepEqual(await career(), previousCareer, 'retry changed the career or reloaded the page');
    } else {
      await waitLicensed(page);
    }
    entry.loaded = await readState(page);
    assertVisibleLicensed(entry.loaded);
    if (mode === 'alternate') {
      assert.ok(entry.requests.filter(row => row.armed && row.variant === 'mobile' && row.outcome === 'test-abort').length >= 2,
        'did not exercise both mobile attempts');
      assert.equal(entry.loaded.identity.variant, 'full', 'expected the alternate full-size Grab3D asset');
      assert.ok(entry.requests.some(row => row.variant === full && row.outcome === 200), 'no full Grab3D asset downloaded');
    } else {
      assert.equal(entry.loaded.identity.variant, 'mobile', 'default phone launch did not use the reduced asset');
      assert.ok(entry.requests.some(row => row.variant === 'mobile' && row.outcome === 200), 'no mobile Grab3D asset downloaded');
    }
    await wake(page);
    entry.walk = await walk(page, path.join(evidenceDir, `${name}.png`));
    assertVisibleLicensed(entry.walk);
    if(mode==='normal') entry.builderGameAssets=await checkGameAssets(page);
    assert.deepEqual(entry.errors, [], 'uncaught browser exceptions');
    entry.ok = true;
    console.log(`PASS ${name}: ${entry.loaded.identity.variant} Casual Man, touchscreen walk, ${entry.walk.body.visibleTriangles} visible skinned triangles`);
  } catch (error) {
    entry.ok = false;
    entry.failure = String(error.stack || error);
    entry.final = await readState(page).catch(() => null);
    await page.screenshot({ path: path.join(evidenceDir, `${name}-failure.png`), timeout: 15000 }).catch(() => {});
    console.error(`FAIL ${name}: ${error.message}`);
  } finally {
    await page.close();
    await writeReport();
  }
}

const writeReport = () => writeFile(path.join(evidenceDir, 'player-identity-release.json'), JSON.stringify(report, null, 2) + '\n');
try {
  await runCase('phone-default-player', 'normal');
  if (process.env.TGG_QA_BUILDER_ONLY !== '1') {
    await runCase('phone-mobile-asset-outage', 'alternate');
    await runCase('phone-both-assets-outage', 'both-down');
  }
} finally {
  await browser.close();
  await writeReport();
}
if (report.cases.some(row => !row.ok)) process.exitCode = 1;
