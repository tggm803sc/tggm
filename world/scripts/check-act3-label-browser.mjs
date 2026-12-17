/** Exercises the real boardroom DOM, a touch counteroffer, and both signatures
 * without starting another rendering-intensive World scene. */
import assert from 'node:assert/strict';
import { createServer as httpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer as viteServer } from 'vite';

const host = '127.0.0.1';
const fixture = '/act3-distribution-fixture';
const vite = await viteServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  server: { host, hmr: false, middlewareMode: true }, appType: 'custom',
});
const server = httpServer(async (req, res) => {
  if (req.url !== fixture) return vite.middlewares(req, res);
  const value = await vite.transformIndexHtml(fixture, `<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas House boardroom</title>
    </head><body><main style="pointer-events:none"></main><script type="module">
      import '/src/world/act3-label-boardroom.css';
      import { mountAct3LabelBoardroom } from '/src/world/act3-label-boardroom.js';
      import { applyAct3Label } from '/src/world/act3-label.js';
      import { releaseTrack } from '/src/world/releases.js';
      import { createCareerSave } from '/src/world/save.js';
      const { save } = createCareerSave({
        profile: { id:'red-carpet-qa', name:'Jordan', careerId:'producer', cash:420, reputation:12 },
      });
      window.career = save;
      window.openDistribution = (withMaster) => {
        if (withMaster) window.career.world.music = { tracks: [
          { id:'master-001', title:'Blue Orbit', status:'unreleased', percent:93, quality:3 }
        ] };
        const commit = (result) => {
          if (result.ok) window.career = result.save;
          return { ...result, save:window.career };
        };
        mountAct3LabelBoardroom({
          root:document.querySelector('main'), save:window.career,
          onAction: (payload) => commit(applyAct3Label(window.career,payload)),
          onRelease: (payload) => commit(releaseTrack(window.career,payload)),
        });
      };
    </script></body></html>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(value);
});
await new Promise((done) => server.listen(0, host, done));
const target = `http://${host}:${server.address().port}${fixture}`;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const makePage = async () => {
    const page = await browser.newPage({ viewport: { width:390,height:844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(target);
    await page.waitForFunction(() => typeof window.openDistribution === 'function');
    return { page, errors, dialog: page.getByRole('dialog', { name: 'Label distribution boardroom' }) };
  };
  const major = await makePage();
  await major.page.evaluate(() => window.openDistribution(true));
  await major.dialog.getByLabel('Artist royalty').selectOption('60');
  await major.dialog.getByLabel('Creative control').selectOption('artist-final-cut');
  await major.dialog.getByLabel('In-game advance').selectOption('150');
  await major.dialog.getByRole('button', { name: 'Send counteroffer' }).tap();
  assert.equal(await major.dialog.getAttribute('data-round'), '1');
  assert.equal(await major.page.evaluate(() => window.career.profile.cash), 420);
  await major.dialog.getByRole('button', { name: 'Accept Major Partnership' }).tap();
  await major.dialog.getByRole('heading', { name: 'Confirm Major Partnership' }).waitFor();
  assert.equal(await major.page.evaluate(() => window.career.profile.cash), 420);
  await major.dialog.getByRole('button', { name: 'Sign Major Partnership' }).tap();
  assert.equal(await major.dialog.getAttribute('data-label-status'), 'major');
  assert.equal(await major.page.evaluate(() => window.career.profile.cash), 570);
  await major.dialog.getByRole('button', { name: 'Release selected master' }).tap();
  await major.dialog.getByText('No unreleased masters', { exact: false }).waitFor();
  const track = await major.page.evaluate(() => window.career.world.music.tracks[0]);
  assert.equal(track.status, 'released');
  assert.equal(track.release.rate, 60);
  assert.equal(track.release.creativeControl, 'artist-final-cut');
  assert.equal(track.release.channel, 'major-partnership');
  await major.dialog.getByRole('button', { name: 'Leave boardroom' }).tap();
  assert.equal(await major.dialog.count(), 0);
  assert.deepEqual(major.errors, []);

  const indie = await makePage();
  await indie.page.evaluate(() => window.openDistribution(false));
  assert.equal(await indie.dialog.getByRole('button', { name: 'Accept Major Partnership' }).isEnabled(), false);
  await indie.dialog.getByRole('button', { name: 'Choose 100% Independent' }).tap();
  await indie.dialog.getByRole('button', { name: 'Confirm Independent' }).tap();
  assert.equal(await indie.dialog.getAttribute('data-label-status'), 'independent');
  const independent = await indie.page.evaluate(() => ({ deal: window.career.world.act3Label.deal, cash: window.career.profile.cash }));
  assert.equal(independent.deal.royaltyPct, 100);
  assert.equal(independent.cash, 420);
  assert.deepEqual(indie.errors, []);
  console.log('ACT3_LABEL_BROWSER', JSON.stringify({ major: track.release, independent, touchViewport: '390×844' }));
} finally {
  await browser?.close();
  await vite.close();
  await new Promise((done) => server.close(done));
}
