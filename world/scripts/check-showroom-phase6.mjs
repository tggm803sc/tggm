/**
 * Phase 6 showroom gate.
 *
 * The selector, the stage preview and the spec card are three surfaces driven by
 * one selection. This opens the real Vehicle Collection screen (through the same
 * function the main menu's Vehicle button calls), selects each class in turn,
 * captures the screen and reads `window.__SHOWROOM__`. A class is only claimed
 * re-enabled when all three agree on the page the player sees.
 *
 * Usage: `node scripts/check-showroom-phase6.mjs` with the dev server on 5181.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const ORIGIN = 'http://127.0.0.1:5181';
const BASE = `${ORIGIN}/gate.html`;
const OUT = 'screenshots/2027-phase6-bodies';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const classes = ['suv', 'pickup', 'sports-coupe', 'muscle-car', 'family-sedan'];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11'],
});
// A throwaway profile: the gate seeds its own career and never touches the player's.
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error' && !/404/.test(message.text())) errors.push(message.text());
});

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__TGG_GATE__?.seedCareer, null, { timeout: 90000, polling: 200 });
const seeded = await page.evaluate(() => window.__TGG_GATE__.seedCareer());
if (!seeded.ok) throw new Error(`could not seed a career: ${seeded.message}`);

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(
  () => window.__TGG_GATE__?.ready && !!document.querySelector('.w-screen'),
  null,
  { timeout: 90000, polling: 200 },
);
const career = await page.evaluate(() => window.__TGG_GATE__.careerOnScreen());
await page.evaluate(() => window.__TGG_GATE__.openCollection('change'));
await page.waitForFunction(() => window.__SHOWROOM__, null, { timeout: 60000, polling: 200 });
await page.waitForTimeout(700);

const rows = [];
for (const id of classes) {
  const actual = await page.evaluate((vehicleId) => window.__SHOWROOM__.select(vehicleId), id);
  await page.waitForTimeout(900);
  const state = await page.evaluate(() => ({
    selected: window.__SHOWROOM__.selectedId,
    stage: window.__SHOWROOM__.stageId,
    panel: window.__SHOWROOM__.panelId,
    coherent: window.__SHOWROOM__.coherent,
  }));
  const file = `${OUT}/showroom-${id}.png`;
  await page.screenshot({ path: file });
  rows.push({ id, actual, ...state });
  console.log(`${file} selected=${state.selected} stage=${state.stage} panel=${state.panel} coherent=${state.coherent}`);
}
const bad = rows.filter((row) => !row.coherent || row.stage !== row.id || row.panel !== row.id);
console.log(`CAREER ${JSON.stringify(career)}`);
console.log(`COHERENCE ${bad.length ? 'FAIL' : 'PASS'} ${JSON.stringify(bad)}`);
console.log(`ERRORS ${JSON.stringify(errors)}`);
await browser.close();
if (bad.length) process.exitCode = 1;
