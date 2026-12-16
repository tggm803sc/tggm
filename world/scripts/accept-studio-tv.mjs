import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  let loads = 0;
  await page.route('**/world.html?**', async route => {
    loads++;
    await route.fulfill({ contentType: 'text/html', body: `<script>
      const token = new URL(location.href).searchParams.get('beta-room');
      let armed = false;
      const instance='2'.repeat(32);document.documentElement.dataset.tggBetaRoomInstance=instance;
      let sequence=0;
      const emit=data=>parent.postMessage({scope:'tgg-beta-room-v1',token,instance,sequence:++sequence,sentAt:Date.now(),...data},location.origin);
      const scene=()=>emit({kind:'scene',mode:'foot',scene:'scene-family-home',armed});
      addEventListener('message', ({data}) => {
        if (data.token !== token) return;
        if (data.kind === 'grant' && data.instance===instance && /^[a-f0-9]{32}$/.test(data.grantId)) {
          armed = true;
          emit({kind:'state',armed,grantId:data.grantId});
          scene();
        }
        if (data.kind === 'revoke') {
          armed = false;
          emit({kind:'state',armed});
          scene();
        }
        if(data.kind==='pulse'&&data.instance===instance)window.pulse=data.key;
      });
      scene(); setInterval(scene,125);
    </script>` });
  });
  await page.goto('http://127.0.0.1:4173/game-studio/');
  await page.getByRole('button', { name: 'Open disposable game' }).click();
  const status = page.locator('[data-beta-status]');
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]');
  await page.getByRole('button', { name: 'Hand over game controls' }).click();
  await page.waitForFunction(() => document.querySelector('[data-beta-status]').textContent.includes('Handoff active'));
  const frame = await page.locator('iframe[title="TGG World beta gameplay"]').elementHandle();
  const source = await frame.getAttribute('src');
  await page.getByRole('button', { name: 'TV fullscreen', exact:true }).click();
  await page.waitForFunction(() => document.fullscreenElement === document.querySelector('.beta-game'));
  assert.match(await status.textContent(), /Handoff active/);
  assert.equal(await page.locator('[data-key="w"]').isVisible(), false);
  await page.getByRole('button', { name: 'Show game controls' }).click();
  await page.getByRole('button', { name: 'Forward', exact:true }).press('Enter');
  await game.locator('body').evaluate(() => new Promise((res, rej) => {
    const limit = Date.now() + 1500;
    const tick = () => window.pulse === 'w' ? res() : Date.now() > limit ? rej(new Error('No handoff pulse')) : setTimeout(tick, 20);
    tick();
  }));
  await page.getByRole('button', { name: 'Exit TV fullscreen' }).click();
  await page.waitForFunction(() => !document.fullscreenElement);
  assert.match(await status.textContent(), /Handoff active/);
  await page.getByRole('button', { name: 'TV fullscreen', exact:true }).click();
  await page.getByRole('button', { name: 'Take back controls', exact:true }).click();
  await page.waitForFunction(() => document.querySelector('[data-beta-status]').textContent.includes('Your controls'));
  assert.equal(await frame.getAttribute('src'), source);
  assert.equal(loads, 1);
  console.log('Fullscreen entered and exited with one unchanged game iframe, handoff input and visible take-back verified.');
} finally { await browser.close(); }
