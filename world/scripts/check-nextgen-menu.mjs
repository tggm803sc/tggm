/** Play the exact new-life / save / continue menu through Chromium, not mocks. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry, out, only] = process.argv.slice(2);
const url = new URL(entry);
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
assert.equal(url.protocol, 'http:');
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA, '1', 'Use the isolated family QA build');
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  for (const mobile of only === 'portrait' ? [true] : only === 'desktop' ? [false] : [false, true]) {
    const view = mobile ? { width: 390, height: 844 } : { width: 1280, height: 780 };
    const label = mobile ? 'portrait' : 'desktop';
    const context = await browser.newContext({
      viewport: view, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(85000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const start = page.getByRole('button', { name: 'Start a New Life', exact: true });
      const showMenu = () => page.locator('.w-menu.w-nextgen-front').waitFor();
      const press = button => mobile ? button.tap() : button.click();
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await showMenu();
      assert.equal(await page.getByRole('button', { name: /^Continue/ }).isDisabled(), true);
      assert.match(await start.textContent(), /New Game.*New Chapter/);
      if (!mobile) {
        assert.equal(await start.evaluate(node => node === document.activeElement), true);
        await start.press('ArrowDown');
        assert.match(await page.evaluate(() => document.activeElement?.textContent), /^Load Game/);
        await page.keyboard.press('Home');
        assert.equal(await start.evaluate(node => node === document.activeElement), true);
      }
      await page.waitForFunction(() => document.querySelectorAll('.tgg-city-canvas').length === 1);
      assert.equal(await page.locator('.tgg-city.is-flat').count(), 0, 'WebGL district fallback would not count as live');
      if (!mobile) {
        const skyline = page.getByRole('button', { name: 'Skyline', exact: true });
        await press(skyline);
        assert.equal(await skyline.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.tgg-city').getAttribute('data-view'), 'skyline');
        assert.equal(await page.locator('.tgg-city-canvas').count(), 1, 'Changing the live view must reuse WebGL');
      }
      for (const card of await page.locator('.tgg-nav .tgg-nav-item, .tgg-studio-shortcut button').all()) {
        assert.ok((await card.boundingBox()).height >= 44);
      }
      assert.equal(await page.locator('.tgg-main').evaluate(main => main.scrollWidth <= main.clientWidth + 1), true);
      if (out) await page.screenshot({ path: `${out}/${label}-fresh-menu.png`, animations: 'disabled' });

      await press(page.getByRole('button', { name: /^Studio 2027/ }));
      await page.locator('.w-dash').waitFor();
      assert.equal(await page.locator('.w-menu.w-nextgen-front').count(), 0);
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await showMenu();
      await press(start);
      await page.locator('.w-creation.w-create-2027').waitFor();
      console.log('NEXTGEN_MENU_NEW_GAME_AND_STUDIO', label);

      const base = createCareerSave({ profile: { id: 'menu-qa', name: 'Menu Proof', careerId: 'music-producer', cash: 5000 } }).save;
      base.settings = { ...base.settings, profile: 'mobile-low', displayProfile: mobile ? 'mobile' : 'desktop', touchControls: mobile, sound: false };
      const record = new Map();
      const saved = writeSave(withWorldPosition(base, {
        version: 1, sceneId: 'scene-family-home', mode: 'foot',
        player: { x: -1, y: 0, z: 4.55, heading: Math.PI }, vehicle: null, seatId: null,
      }), {
        getItem: key => record.get(key) || null, setItem: (key,value) => record.set(key,value),
      });
      assert.ok(saved.ok, saved.message);
      await context.addInitScript(({ game, storage }) => {
        localStorage.setItem('tgg-world:saves:v1', 'non-QA save sentinel');
        if (!localStorage.getItem(game)) localStorage.setItem(game, storage);
      }, { game: 'tgg-world:qa:family-house:saves:v1', storage: record.get(SAVE_KEY) });
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await showMenu();
      await press(page.getByRole('button', { name: /^Load Game/ }));
      const drawer = page.getByRole('dialog', { name: 'TGG World panel' });
      await drawer.waitFor();
      assert.match(await drawer.locator('.tgg-slot').textContent(), /Menu Proof.*Resume point/);
      assert.equal(await drawer.getByRole('button', { name: 'Load', exact: true }).isEnabled(), true);
      if (out) await page.screenshot({ path: `${out}/${label}-saved-menu.png`, animations: 'disabled' });
      if (mobile) await press(drawer.locator('.tgg-drawer-close'));
      else await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
      console.log('NEXTGEN_MENU_SAVED_CARD', label);

      const resume = page.getByRole('button', { name: /^Continue/ });
      await press(resume);
      console.log('NEXTGEN_MENU_CONTINUE_PRESSED', label);
      await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session?.debugPose()));
      await page.locator('#world-loading').waitFor({ state: 'detached' });
      const oldPose = await page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
      assert.equal(oldPose.scene, 'scene-family-home');
      console.log('NEXTGEN_MENU_PLAY_SCENE', label, oldPose.scene);
      if (mobile) await press(page.getByRole('button', { name: 'Pause', exact: true }));
      else await page.keyboard.press('Escape');
      const pause = page.getByRole('dialog', { name: 'Paused', exact: true });
      await pause.waitFor();
      const panel = await pause.locator('.tgg-pause-panel').boundingBox();
      assert.ok(panel.width <= view.width && panel.height <= view.height);
      assert.equal(await pause.locator('.tgg-pause-panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      if (out) await page.screenshot({ path: `${out}/${label}-pause.png`, animations: 'disabled' });
      await press(pause.getByRole('button', { name: /\bResume\s+Back to the street/i }).first());
      await pause.waitFor({ state: 'hidden' });
      const currentPose = await page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
      assert.equal(currentPose.scene, oldPose.scene);
      assert.deepEqual(currentPose.player, oldPose.player);
      assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'non-QA save sentinel');
      assert.deepEqual(errors, []);
      console.log('NEXTGEN_MENU_PASS', label, JSON.stringify({ scene: currentPose.scene, errors: errors.length }));
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
