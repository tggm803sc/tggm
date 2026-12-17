import assert from 'node:assert/strict';
import { chromium } from 'playwright';

export const QA_SAVE_KEY = 'tgg-world:qa:act3-batch-b:saves:v1';
export const REGULAR_SAVE_KEY = 'tgg-world:saves:v1';
const sentinel = 'unrelated fake regular career';

export async function withAct3Game(address, scenario, { touch = false, fakeMicrophone = false } = {}) {
  const entry = new URL(address);
  assert.ok(entry.protocol === 'http:' && entry.hostname === '127.0.0.1', 'Disposable loopback only.');
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    chromiumSandbox: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
      ...(fakeMicrophone ? ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] : [])],
  });
  try {
    const context = await browser.newContext({
      viewport: touch ? { width: 390, height: 844 } : { width: 900, height: 650 },
      deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    if (fakeMicrophone) await context.grantPermissions(['microphone'], { origin: entry.origin });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(60000);
    const button = (name, owner = page) => owner.getByRole('button', { name, exact: typeof name === 'string' }).first();
    const tap = locator => touch ? locator.tap() : locator.click();
    const ready = async () => {
      await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.save?.profile), null, { timeout: 90000 });
      await page.evaluate(() => {
        const { session } = window.__TGG_WORLD__;
        if (session.cinematicActive) session.skipCinematic();
        session.applyDisplayProfile('mobile-low', { silent: true });
      });
    };
    const resume = async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await tap(button(/^continue(?:\s|$)/i));
      await ready();
    };
    const phone = async name => {
      await tap(button(/^Phone(?:, [0-9]+ unread)?$/));
      const dialog = page.getByRole('dialog', { name: 'Phone' });
      await tap(button('Phone home', dialog));
      await tap(button(name, dialog));
      return dialog;
    };
    const stage = async (scene, x, z, heading = 0) => {
      await page.evaluate(({ scene, x, z, heading }) => {
        const game = window.__TGG_WORLD__;
        game.session.enterScene(scene, { spawn: { x, z, heading } });
        game.session.debugSetHour(12);
      }, { scene, x, z, heading });
    };
    await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: REGULAR_SAVE_KEY, value: sentinel });
    await tap(button(/^start a new life/i));
    await page.getByLabel('Character name').fill('Jordan Act III QA');
    await tap(button(/^continue$/i));
    await tap(page.locator('.w-card-choice').first());
    await tap(button(/^continue$/i));
    await tap(button(/^continue$/i));
    await tap(page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).first());
    await tap(button(/^continue$/i));
    await tap(button(/^start career$/i));
    await tap(page.locator('.w-menu-entry:not(.is-disabled)').first());
    await ready();
    assert.ok(await page.evaluate(key => !!localStorage.getItem(key), QA_SAVE_KEY), 'The dedicated QA save must exist.');
    try {
      await scenario({ page, button, tap, resume, phone, stage, ready });
    } catch (error) {
      console.error('Act III game checkpoint', await page.evaluate(() => ({
        scene: window.__TGG_WORLD__?.session?.debugPose()?.scene,
        player: window.__TGG_WORLD__?.session?.debugPose()?.player,
        prompt: document.querySelector('.w-prompt-label')?.textContent,
        dialogs: [...document.querySelectorAll('[role="dialog"],dialog[open]')]
          .filter(element => element.getClientRects().length)
          .map(element => element.getAttribute('aria-label')),
      })).catch(() => null));
      throw error;
    }
    assert.equal(await page.evaluate(key => localStorage.getItem(key), REGULAR_SAVE_KEY), sentinel);
    assert.deepEqual(errors, [], 'Browser exceptions');
  } finally {
    await browser.close();
  }
}
