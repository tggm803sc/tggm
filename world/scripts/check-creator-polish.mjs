import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [entry, evidence] = process.argv.slice(2);
const url = new URL(entry);
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Use an isolated loopback QA build.');
if (evidence) await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
async function verify({ id, width, height, mobile }) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [], warnings = [], external = [];
  page.setDefaultTimeout(45000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/sigmaRadians.*(?:too large|clip)/i.test(message.text())) warnings.push(message.text());
  });
  await context.route('**/*', route => {
    const request = new URL(route.request().url());
    if (['http:', 'https:'].includes(request.protocol) && request.origin !== url.origin) {
      external.push(request.origin);
      return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole('button', {name, exact: true});
  const tap = locator => mobile ? locator.tap() : locator.click();
  const stage = page.getByRole('region', {name: 'Character stage', exact: true});
  const canvas = stage.getByLabel('3D avatar preview', {exact: true});
  const colourway = page.getByRole('combobox', {name: 'Outfit colourway'});
  const styles = page.getByRole('combobox', {name: 'Style Presets'});
  const lighting = page.getByRole('combobox', {name: 'Lighting Preview'});
  const noPageOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const settleRender = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const rendered = () => page.waitForFunction(() => {
    const container = document.querySelector('.w-create-preview-card');
    const status = container?.querySelector('[role=status]');
    const canvas = container?.querySelector('canvas');
    return canvas?.width > 1 && status?.textContent === '';
  });
  async function avatarSwatch() {
    await settleRender();
    const bounds = await canvas.boundingBox();
    assert.ok(bounds.width > 100 && bounds.height > 100);
    const swatch = await page.screenshot({clip: {
      x: Math.round(bounds.x + bounds.width * .41), y: Math.round(bounds.y + bounds.height * .30),
      width: Math.round(bounds.width * .18), height: Math.round(bounds.height * .42),
    }});
    return createHash('sha256').update(swatch).digest('hex');
  }

  try {
    await page.goto(url.href, {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'regular save untouched'));
    await tap(button('Start a New Life'));
    await page.getByLabel('Character name', {exact: true}).fill('Jordan Creator QA');
    await rendered();
    // Batch D addresses the already-existing PMREM initialization warning on
    // its own branch. Verify these controls do not cause another PMREM pass.
    const startupPMREMWarnings = warnings.length;
    assert.ok(await noPageOverflow());
    assert.equal(await styles.inputValue(), 'casual');
    assert.equal(await lighting.inputValue(), 'sunlight');
    const order = await page.locator('.w-create-form select').evaluateAll(items => items.map(node => node.getAttribute('aria-label')));
    assert.deepEqual(order.slice(0,2), ['Style Presets', 'Outfit colourway']);
    const initialCanvas = await canvas.elementHandle();
    const defaultSwatch = await avatarSwatch();
    for (const [preset, outfit] of [['stage-studio','stage-cream'], ['executive','suit'], ['casual','street']]) {
      await styles.selectOption(preset);
      assert.equal(await colourway.inputValue(), outfit);
      assert.equal(await page.getByLabel('Character name', {exact:true}).inputValue(), 'Jordan Creator QA');
      await settleRender();
      await rendered();
      if (preset === 'stage-studio') assert.notEqual(await avatarSwatch(), defaultSwatch, 'preset changed the visible outfit');
    }
    await colourway.selectOption('workwear');
    assert.equal(await styles.inputValue(), 'custom');
    await settleRender();
    await rendered();

    const swatches = [];
    for (const mode of ['sunlight','neon-city','studio-dark-alley']) {
      await lighting.selectOption(mode);
      await page.locator(`.w-create-preview[data-lighting="${mode}"]`).waitFor();
      assert.equal(await colourway.inputValue(), 'workwear');
      assert.equal(await canvas.count(), 1);
      assert.equal(await initialCanvas.evaluate(el => el === document.querySelector('.w-create-preview canvas')), true);
      swatches.push(await avatarSwatch());
      if (evidence) await page.screenshot({path: `${evidence}/${id}-${mode}.png`});
    }
    assert.equal(new Set(swatches).size, 3, 'distinct visible lighting on the rendered avatar');
    if (mobile) {
      const bounds = await lighting.boundingBox();
      const framing = await page.getByRole('group', {name:'Camera framing'}).boundingBox();
      assert.ok(bounds.height >= 44 && bounds.x >= 0 && bounds.x + bounds.width <= width * .45,
        'lighting fits to the left of the avatar’s face at center');
      assert.ok(bounds.x+bounds.width <= framing.x || bounds.y >= framing.y+framing.height, 'controls do not overlap');
    }
    await tap(button('Face Close-Up'));
    assert.equal(await button('Face Close-Up').getAttribute('aria-pressed'), 'true');
    assert.equal(await lighting.isVisible(), false);
    await tap(button('Full Outfit'));
    assert.equal(await lighting.inputValue(), 'studio-dark-alley');
    assert.equal(warnings.length, startupPMREMWarnings);

    // Play the normal five-step opening. Layout/advance checks use real controls;
    // there are no game-state overrides and this context owns its disposable save.
    const nav = page.getByRole('navigation', {name: 'Character creation steps'});
    async function checkStep(current) {
      const selected = nav.locator('[aria-current="step"]');
      assert.equal(await selected.locator('i').textContent(), current.slice(0,2));
      assert.equal(await selected.locator('span').textContent(), current.slice(3));
      const metrics = await nav.locator('.w-step').evaluateAll(rows => rows.map(row => {
        const r = row.getBoundingClientRect();
        const n = row.querySelector('i').getBoundingClientRect();
        return [n.x, n.y, n.width, n.x-r.x];
      }));
      assert.equal(metrics.length, 5);
      const indices = [0,2,3];
      for (const ix of indices) assert.ok(Math.max(...metrics.map(row=>row[ix])) - Math.min(...metrics.map(row=>row[ix])) <= 1.5, JSON.stringify(metrics));
      assert.ok(metrics.every((row, i) => !i || row[1] > metrics[i - 1][1]));
      assert.ok(await noPageOverflow());
      if (mobile) {
        assert.equal(await selected.evaluate(el => {
          const bounds=el.getBoundingClientRect(), rail=el.parentElement.getBoundingClientRect();
          return bounds.left >= rail.left - 1 && bounds.right <= rail.right + 1;
        }), true, 'current step stays visible in the portrait rail');
      }
      return metrics[0][0];
    }
    const firstX = await checkStep('01\nAppearance');
    await tap(button('Continue'));
    const bgX = await checkStep('02\nBackground');
    if (!mobile) assert.ok(Math.abs(firstX-bgX) <= 1.5, 'desktop progress rail stays anchored after Appearance');
    assert.equal(await button('Continue').isDisabled(), true);
    await tap(button('Back'));
    await checkStep('01\nAppearance');
    assert.equal(await lighting.inputValue(), 'studio-dark-alley');
    assert.equal(await colourway.inputValue(), 'workwear');
    await tap(button('Continue'));
    await tap(page.getByRole('group',{name:'Background options'}).getByRole('button').first());
    await tap(button('Continue'));
    await checkStep('03\nOrigin');
    await tap(button('Continue'));
    await checkStep('04\nCareer');
    await tap(page.getByRole('group',{name:'Career options'}).getByRole('button',{name:/Music Producer/}).first());
    await tap(button('Continue'));
    await checkStep('05\nProfile');
    await tap(button('Start career'));
    await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
    const saveProof=await page.evaluate(()=>{
      const slot=JSON.parse(localStorage.getItem('tgg-world:qa:act2-batch-a:saves:v1')||'null')?.slots?.[0];
      return {name:slot?.profile?.name,outfit:slot?.profile?.avatar?.outfit,
        avatarKeys:Object.keys(slot?.profile?.avatar||{}),settingsKeys:Object.keys(slot?.settings||{}),
        regular:localStorage.getItem('tgg-world:saves:v1')};
    });
    assert.equal(saveProof.name,'Jordan Creator QA');
    assert.equal(saveProof.outfit,'workwear');
    assert.ok(![...saveProof.avatarKeys,...saveProof.settingsKeys].some(key=>/lighting/i.test(key)));
    assert.equal(saveProof.regular,'regular save untouched');
    await tap(page.locator('.w-menu-entry:not(.is-disabled)').first());
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-family-home');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('CREATOR_POLISH_PROOF '+JSON.stringify({id,width,height,steps:5,styles:3,lighting:3,manualSaved:true,regularSaveUntouched:true,opening:'family-home'}));
  } catch (error) {
    console.error('CREATOR_POLISH_FAILURE', JSON.stringify({id,errors,warnings,external,step:await page.locator('.w-creation').getAttribute('data-step',{timeout:800}).catch(()=>null)}));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await verify({id:'desktop',width:1280,height:800,mobile:false});
  await verify({id:'portrait',width:390,height:844,mobile:true});
} finally {
  await browser.close();
}
