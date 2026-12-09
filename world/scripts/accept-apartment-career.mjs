/**
 * Focused real-input apartment acceptance. Starts from two disposable 2B
 * checkpoints so the sofa and bed are independently repeatable.
 *
 * node scripts/accept-apartment-career.mjs [worldUrl] [evidenceDirectory]
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { SAVE_KEY } from '../src/world/save.js';
import { APARTMENT_BED_REST } from '../src/world/game/furniture-seating.js';
import { chromiumArgs, chromiumExecutable } from '../tools/tgg-browser/src/runtime.mjs';
import { worldStorageState } from './lib/world-browser-fixture.mjs';

const [base = 'http://127.0.0.1:5173/world.html', output = 'screenshots/apartment-career'] = process.argv.slice(2);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: chromiumExecutable(), args: chromiumArgs() });
const evidence = [];
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.15;
const read = page => page.evaluate(() => {
  const world = window.__TGG_WORLD__;
  return { position: world.pose().player, body: world.session.debugBody() };
});

async function open(checkpoint, apartment) {
  const context = await browser.newContext({
    viewport: { width: 640, height: 400 },
    storageState: worldStorageState(base, {
      stage: 'first-apartment', scene: 'apartments', player: checkpoint,
      apartment: { lease: { unitId: '2b' }, keys: true, ...apartment },
    }),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  await page.goto(base);
  await resume(page, checkpoint);
  return { context, page };
}

async function resume(page, checkpoint) {
  await page.getByRole('button', { name: /^continue\b/i }).first().click();
  await page.waitForFunction(({ x, z }) => {
    const pose = window.__TGG_WORLD__?.pose();
    return pose?.scene === 'scene-apartments' && Math.hypot(pose.player.x - x, pose.player.z - z) < 0.15;
  }, checkpoint);
}
const prompt = (page, text) => page.locator('.w-prompt-label').filter({ hasText: text }).waitFor();
const saveEvidence = async (page, step) => {
  const screenshot = join(output, step + '.png');
  await page.screenshot({ path: screenshot });
  evidence.push({ step, screenshot, ...await read(page) });
  console.log('PASS', step);
};

try {
  const sofa = { x: 9.9, y: 0, z: 3.95, heading: Math.PI };
  const seat = await open(sofa);
  await prompt(seat.page, /sit on the sofa/i);
  await seat.page.keyboard.press('e');
  await seat.page.waitForFunction(() => {
    const body = window.__TGG_WORLD__?.session.debugBody();
    return body && Math.hypot(body.x - 9.18, body.z - 4.9) < 0.08;
  });
  assert.ok(near((await read(seat.page)).position, sofa), 'The sitting pose must leave the walking capsule in the aisle.');
  await saveEvidence(seat.page, 'sofa-sit');
  await seat.page.keyboard.press('e');
  await seat.page.waitForFunction(point => {
    const body = window.__TGG_WORLD__?.session.debugBody();
    return body && Math.hypot(body.x - point.x, body.z - point.z) < 0.05;
  }, sofa);
  await prompt(seat.page, /sit on the sofa/i);
  await saveEvidence(seat.page, 'sofa-stand');
  await seat.context.close();

  const anchor = APARTMENT_BED_REST;
  const bed = { x: anchor.approachX, y: 0, z: anchor.approachZ, heading: -Math.PI / 2 };
  const rest = await open(bed);
  const { page } = rest;
  await prompt(page, /set up the bed/i);
  await page.keyboard.press('e');
  await prompt(page, /sleep in your bed/i);
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.__TGG_WORLD__?.session.debugBody()?.rx < -1.55);
  const sleeping = await read(page);
  assert.ok(near(sleeping.position, bed), 'The mattress must leave the capsule in the aisle.');
  assert.ok(Math.abs(sleeping.body.bounds.min[1] - anchor.y) < 0.10, 'The rendered body must rest on the bedding.');
  await saveEvidence(page, 'bed-sleep');
  await page.keyboard.press('e');
  await prompt(page, /sleep in your bed/i);
  assert.ok(near((await read(page)).body, bed), 'Getting up must return to the original clear aisle.');
  await saveEvidence(page, 'bed-get-up');

  await page.keyboard.down('w');
  try {
    await page.waitForFunction(start => window.__TGG_WORLD__?.pose()?.player.x < start - 0.5, bed.x);
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /save career/i }).click();
  const savedPosition = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).slots[0].world.position.player, SAVE_KEY);
  assert.ok(savedPosition.x < bed.x - 0.5, 'Save Career must write the new location.');
  await page.reload();
  await resume(page, savedPosition);
  const saved = await page.evaluate(() => window.__TGG_WORLD__.save.world.life.apartment);
  assert.ok(saved.keys && saved.movedIn.includes('bed'));
  await saveEvidence(page, 'career-reload-continue');
  await rest.context.close();
} finally {
  await browser.close();
  await writeFile(join(output, 'apartment-career.json'), JSON.stringify(evidence, null, 2) + '\n');
}
