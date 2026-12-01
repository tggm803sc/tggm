#!/usr/bin/env node
/**
 * Chapter 6 browser verification.
 *
 * Seeds a valid career save that has every earlier chapter finished, starts the
 * freight run through the debug acceptance hook, then actually drives it with
 * keyboard input: collect the van at curb three, load crate 808 at shed two,
 * hand the freight to dock four, and bring the van back. Steering is a
 * self-calibrating autopilot reading the session's own QA hooks, so it has to
 * be real driving, not a teleport.
 *
 *   node scripts/verify-freight-browser.mjs --base http://127.0.0.1:3003
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

import { createCareerSave, SAVE_KEY } from '../src/world/save.js';
import { MISSIONS } from '../src/world/data/story.js';

const MISSION_ID = 'm6-01-airport-freight';
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://127.0.0.1:3003';
const evidenceDir = resolve(`artifacts/freight-browser/${new Date().toISOString().replace(/[:.]/g, '-')}`);
const only = args.includes('--viewports') ? args[args.indexOf('--viewports') + 1].split(',') : ['desktop-1440', 'mobile-390'];

const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function seedSave() {
  const created = createCareerSave({
    profile: { id: 'freight-qa', name: 'Freight QA', careerId: 'artist', districtId: 'runway' },
    now: Date.now(),
  });
  if (!created.ok) throw new Error(created.message);
  const completed = MISSIONS
    .filter((mission) => mission.id !== MISSION_ID)
    .map((mission) => mission.id);
  const save = {
    ...created.save,
    progress: {
      ...created.save.progress,
      missionsCompleted: completed,
      missionsUnlocked: [...created.save.progress.missionsUnlocked, MISSION_ID],
      chapterId: 'ch6-freight',
    },
    settings: { ...created.save.settings, sound: false, weatherFx: false },
  };
  return { save, payload: { format: 'tgg-world-save', version: 1, slots: [{ ...save, revision: 1 }] } };
}

class Autopilot {
  constructor(page) {
    this.page = page;
    this.held = new Set();
    this.headingSign = null;
    this.turnSign = null;
    this.forwardSign = 1;
  }

  async key(name, down) {
    const has = this.held.has(name);
    if (down === has) return;
    if (down) {
      await this.page.keyboard.down(name);
      this.held.add(name);
    } else {
      await this.page.keyboard.up(name);
      this.held.delete(name);
    }
  }

  async releaseAll() {
    for (const name of [...this.held]) await this.key(name, false);
  }

  /**
   * Advance the real tick while keys are held. Headless tabs throttle
   * requestAnimationFrame to roughly one frame a second, so wall-clock driving
   * moves at ~0.3 m/s; stepping the same tick the browser runs keeps the
   * interaction real while the run finishes in a sensible time.
   */
  async step(frames = 6) {
    await this.page.evaluate((count) => {
      const session = window.__TGG_WORLD__.session;
      for (let index = 0; index < count; index += 1) session.debugTick(1 / 30);
    }, frames);
  }

  /** Walk the creation/menu surface until the runtime hook exists. */
  async enterGame() {
    if (await this.page.evaluate(() => Boolean(window.__TGG_WORLD__))) return 'already running';
    await this.page.getByRole('button', { name: /^(Continue|Play)/i }).first().click();
    await this.page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 45000 });
    return 'menu';
  }

  /** Click through any blocking dialogue so the simulation loop is free. */
  async dismissDialogue(attempts = 30) {
    for (let index = 0; index < attempts; index += 1) {
      const open = await this.page.evaluate(() => Boolean(window.__TGG_WORLD__?.hud?.dialogueOpen));
      if (!open) return index;
      const choice = this.page.locator('.w-dialogue-choices button').first();
      const next = this.page.locator('.w-dialogue .w-btn.primary').first();
      if (await choice.count()) await choice.click();
      else if (await next.count()) await next.click();
      else return index;
      await this.page.waitForTimeout(300);
    }
    return -1;
  }

  async state() {
    return this.page.evaluate(() => ({
      position: window.__TGG_WORLD__.session.debugPosition,
      mission: window.__TGG_WORLD__.session.debugState.objective,
      missionId: window.__TGG_WORLD__.session.debugState.missionId,
      triggers: window.__TGG_WORLD__.session.debugTriggers,
      speed: window.__TGG_WORLD__.session.debugState.van?.speed ?? null,
      dialogueOpen: window.__TGG_WORLD__.hud.dialogueOpen,
      complete: window.__TGG_WORLD__.hud.state.completeOpen,
    }));
  }

  /** Learn which way "forward" and the A/D keys move this build. */
  async calibrate() {
    const before = (await this.state()).position;
    await this.key('w', true);
    await this.step(16);
    const after = (await this.state()).position;
    await this.key('w', false);
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    if (Math.hypot(dx, dz) < 0.2) throw new Error('calibration: W did not move the player');
    // forward = (sin h, cos h) when dot > 0, otherwise the opposite.
    this.forwardSign = Math.sign(dx * Math.sin(after.heading) + dz * Math.cos(after.heading)) || 1;
    const h0 = (await this.state()).position.heading;
    await this.key('a', true);
    await this.step(8);
    await this.key('a', false);
    const h1 = (await this.state()).position.heading;
    this.turnSign = Math.sign(wrap(h1 - h0)) || -1;
    this.headingSign = this.forwardSign;
    return { forwardSign: this.forwardSign, turnSign: this.turnSign, moved: Number(Math.hypot(dx, dz).toFixed(2)) };
  }

  /** Drive to a point and stop inside `stopAt` metres of it. */
  async driveTo(target, { stopAt = 4, timeoutMs = 45000, label = 'target' } = {}) {
    const started = Date.now();
    let last = null;
    let best = Infinity;
    let stallSince = Date.now();
    let reverses = 0;
    while (Date.now() - started < timeoutMs) {
      const state = await this.state();
      if (state.dialogueOpen) {
        await this.releaseAll();
        await this.page.keyboard.press('Escape');
        await this.page.waitForTimeout(300);
        continue;
      }
      const { position } = state;
      const gap = distance(position, target);
      last = { gap: Number(gap.toFixed(2)), position };
      if (gap <= stopAt) {
        await this.releaseAll();
        await this.key('Space', true);
        await this.page.waitForTimeout(450);
        await this.key('Space', false);
        return { ok: true, gap, position };
      }
      // Bearing in this build's heading convention.
      const desired = this.headingSign >= 0
        ? Math.atan2(target.x - position.x, target.z - position.z)
        : Math.atan2(-(target.x - position.x), -(target.z - position.z));
      const error = wrap(desired - position.heading);
      const steer = Math.abs(error) > 0.06;
      if (steer) {
        const wantA = Math.sign(error) === this.turnSign;
        await this.key(wantA ? 'a' : 'd', true);
        await this.key(wantA ? 'd' : 'a', false);
      } else {
        await this.key('a', false);
        await this.key('d', false);
      }
      // Ease off the throttle through a hard turn, or the van orbits the point.
      if (Math.abs(error) > 0.9 && gap < 22) {
        await this.key('w', false);
        await this.key('s', gap > 6);
      } else {
        await this.key('s', false);
        await this.key('w', true);
      }
      await this.step(6);
      // A dock canopy or a container can pin the van; back out instead of grinding.
      if (gap < best - 0.4) {
        best = gap;
        stallSince = Date.now();
      } else if (Date.now() - stallSince > 2500) {
        await this.releaseAll();
        await this.key(reverses % 2 ? 'a' : 'd', true);
        await this.key('s', true);
        await this.step(24);
        await this.releaseAll();
        reverses += 1;
        if (reverses > 8) throw new Error(`${label}: wedged after ${reverses} reverse attempts at ${JSON.stringify(position)}`);
        best = gap;
        stallSince = Date.now();
      }
    }
    await this.releaseAll();
    throw new Error(`${label}: did not arrive in ${timeoutMs} ms (last gap ${last?.gap} m at ${JSON.stringify(last?.position)})`);
  }

  async waitForObjective(objectiveId, { timeoutMs = 20000 } = {}) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const state = await this.state();
      if (state.mission === objectiveId || state.complete) return state;
      await this.page.waitForTimeout(150);
    }
    throw new Error(`objective ${objectiveId} never became active`);
  }
}

async function run(viewport, name) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const { payload } = await seedSave();
  await context.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, value);
  }, [SAVE_KEY, JSON.stringify(payload)]);

  const steps = [];
  const record = (label, detail) => steps.push({ label, ...detail });

  await page.goto(`${base}/world.html#debug`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session, null, { timeout: 45000 });
  record('app booted', { url: page.url() });

  // The #debug hook only exists once a session is running, so enter through the
  // menu first, clear the opening dialogue, then jump to the freight run.
  const boot = new Autopilot(page);
  record('entered game', { via: await boot.enterGame() });
  await boot.dismissDialogue();
  const started = await page.evaluate(async (id) => {
    window.__TGG_WORLD__.debugStartMission(id);
    return window.__TGG_WORLD__.save?.progress?.chapterId || null;
  }, MISSION_ID);
  await boot.dismissDialogue();
  await page.waitForFunction((id) => window.__TGG_WORLD__.session.debugState.missionId === id, MISSION_ID, { timeout: 20000 });
  record('mission started', { chapter: started });

  const hudTitle = await page.locator('.w-objective-title').first().textContent();
  const objectiveText = await page.locator('.w-objective-list').first().innerText();
  if (!/Freight Run/.test(hudTitle || '')) throw new Error(`HUD title is "${hudTitle}"`);
  if (!/curb three/i.test(objectiveText)) throw new Error(`first objective is "${objectiveText}"`);
  record('HUD', { title: hudTitle.trim(), firstObjective: objectiveText.split('\n')[1]?.trim() || objectiveText.trim() });

  const autopilot = new Autopilot(page);
  await page.waitForTimeout(600);
  record('calibration', await autopilot.calibrate());

  const triggers = (await autopilot.state()).triggers;
  for (const key of ['curb', 'pickup', 'hall']) {
    if (!triggers[key]) throw new Error(`the live scene has no "${key}" trigger`);
  }

  // Leg 1 — collect the van at curb three.
  await autopilot.driveTo(triggers.curb, { stopAt: 3.2, label: 'van' });
  await page.keyboard.press('e');
  const seated = await autopilot.waitForObjective('cf-load-cargo');
  record('van collected', { mode: seated.position.mode, objective: seated.mission });

  // Leg 2 — park at shed two and hold to load crate 808.
  await autopilot.driveTo({ x: -53.5, z: 53 }, { stopAt: 6.4, timeoutMs: 60000, label: 'cargo shed' });
  await page.keyboard.down('e');
  const loaded = await autopilot.waitForObjective('cf-deliver-airport', { timeoutMs: 8000 }).catch(() => null);
  await page.keyboard.up('e');
  if (!loaded) throw new Error('holding E at the crate did not load it');
  record('crate loaded', { objective: loaded.mission });

  // Leg 3 — dock four at the air-cargo hall.
  await autopilot.driveTo(triggers.hall, { stopAt: 6.5, timeoutMs: 60000, label: 'air-cargo hall' });
  const delivered = await autopilot.waitForObjective('cf-return-van', { timeoutMs: 10000 });
  record('freight delivered', { objective: delivered.mission });
  await page.screenshot({ path: join(evidenceDir, `${name}-freight-hall.png`) });

  // Leg 4 — the empty van back to curb three.
  await autopilot.driveTo(triggers.curb, { stopAt: 4.6, timeoutMs: 60000, label: 'curb three' });
  let complete = null;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const state = await autopilot.state();
    if (state.complete) { complete = state; break; }
    await page.waitForTimeout(200);
  }
  if (!complete) throw new Error('the run did not close after the van returned');
  const overlay = await page.locator('.w-overlay.w-complete').first().innerText();
  if (!/Freight Run/.test(overlay)) throw new Error(`completion card reads "${overlay.slice(0, 120)}"`);
  record('run complete', { overlay: overlay.split('\n').filter(Boolean).slice(0, 3) });
  await page.screenshot({ path: join(evidenceDir, `${name}-complete.png`) });

  // Persistence: the career save carries the finished run, and a reload keeps it.
  const savedNow = await page.evaluate((id) => {
    window.__TGG_WORLD__.persistSave();
    return {
      completed: window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),
      stored: JSON.parse(window.localStorage.getItem('tgg-world:saves:v1')).slots[0].progress.missionsCompleted.includes(id),
    };
  }, MISSION_ID);
  if (!savedNow.completed || !savedNow.stored) throw new Error(`save persistence failed: ${JSON.stringify(savedNow)}`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__TGG_WORLD__, null, { timeout: 45000 });
  const afterReload = await page.evaluate((id) => ({
    completed: !!window.__TGG_WORLD__.save?.progress?.missionsCompleted?.includes(id),
    stored: JSON.parse(window.localStorage.getItem('tgg-world:saves:v1')).slots[0].progress.missionsCompleted.includes(id),
  }), MISSION_ID);
  if (!afterReload.stored) throw new Error(`the run did not survive a reload: ${JSON.stringify(afterReload)}`);
  record('reload persistence', afterReload);

  await browser.close();
  return { name, viewport, steps, errors };
}

await mkdir(evidenceDir, { recursive: true });
const results = [];
let failure = null;
for (const [viewport, name] of [
  [{ width: 1440, height: 900 }, 'desktop-1440'],
  [{ width: 390, height: 844 }, 'mobile-390'],
].filter(([, name]) => only.includes(name))) {
  try {
    results.push(await run(viewport, name));
  } catch (error) {
    failure = { name, error: String(error?.message || error) };
    break;
  }
}
await writeFile(join(evidenceDir, 'report.json'), JSON.stringify({ base, results, failure }, null, 2));
console.log(JSON.stringify({ evidenceDir, results, failure }, null, 2));
if (failure) process.exit(1);
