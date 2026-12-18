import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const [base, track] = process.argv.slice(2);
if (!base || !track) throw new Error('Pass a local World URL and the approved private MP3.');
const url = new URL(base);
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('Private recording tests must use a loopback build.');
url.searchParams.set('mission-preview', 'digital-mindset');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(30000);
const tap = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).first().tap();
const status = (text) => page.getByRole('status').filter({ hasText: text }).first().waitFor();
const scope = 'tgg-world:qa:digital-mindset:saves:v1';
try {
  await page.goto(url.href);
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'unchanged-live-save-sentinel'));
  await tap(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Digital Mindset QA');
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').first().tap();
  await tap(/^continue$/i);
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).tap();
  await tap(/^continue$/i);
  await tap(/^start career$/i);
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
  await tap('Studio text · Digital Mindset');
  await tap('Accept studio invite');
  await tap('Close');
  console.log('PASS: fresh career and Chester invite; live slot preserved');
  const stageStudio = () => page.evaluate(() => {
    const session = window.__TGG_WORLD__.session;
    session.enterScene('scene-venue-studio-808');
    session.debugTeleport(0, -6.2);
    return session.digitalMindsetContext();
  });
  // Fixture stages the desk to isolate mission verification. This is not a road acceptance run.
  assert.equal((await stageStudio()).atDesk, true);
  await tap('Digital Mindset · open desk');
  await tap('Sit at the desk');
  await page.getByLabel('Select your Digital Mindset MP3').setInputFiles(track);
  await status('Track matched.');
  await tap('Play Digital Mindset');
  await status('Playing your recording.');
  await tap('Let the record answer');
  console.log('PASS: in-game desk played approved master and accepted the producer response');
  await page.reload();
  await tap(/^continue(?: career)?$/i);
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
  assert.equal((await stageStudio()).atDesk, true);
  await tap('Digital Mindset · open desk');
  await page.getByLabel('Select your Digital Mindset MP3').setInputFiles(track);
  await status('Track matched.');
  await tap('Play Digital Mindset');
  await status('Playing your recording.');
  await page.getByRole('slider', { name: 'Low EQ' }).fill('4');
  await tap('Mark this cue');
  await tap('Save mix');
  await page.getByText(/Mix saved · (Studio 808 practice|Maya Osei added to your phone)/).waitFor();
  await page.reload();
  await tap(/^continue(?: career)?$/i);
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
  await tap('Digital Mindset · saved');
  await page.getByText(/Low EQ 4 dB/).waitFor();
  const state = await page.evaluate((key) => ({
    live: localStorage.getItem('tgg-world:saves:v1'),
    qa: JSON.parse(localStorage.getItem(key)).slots[0].world,
  }), scope);
  assert.equal(state.live, 'unchanged-live-save-sentinel');
  assert.equal(state.qa.musicMissions['digital-mindset'].mix.lowDb, 4);
  assert.equal(state.qa.phone.threads.find(t => t.contactId === 'maya-osei').messages.filter(m => m.text.includes('I saved your number')).length, 1);
  assert.deepEqual(errors, []);
  console.log('PASS: halfway reload, EQ persisted on Continue, single producer follow-up, live slot unchanged');
} finally {
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT }).catch(() => {});
  await browser.close();
}
