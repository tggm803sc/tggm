import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { bedroomRevision } from '../src/world/builder/bedroom-studio.js';

// This script edits an Actions scratch checkout only; it is not a game entry point.
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.TGG_GUARDED_PLAY, '1');
const raw = JSON.parse(await readFile(process.argv[2], 'utf8'));
assert.deepEqual(Object.keys(raw).sort(), ['color', 'intensity', 'lampX', 'schema']);
assert.deepEqual(bedroomRevision(raw), raw);
assert.notEqual(raw.intensity, 3, 'expected the real editor export to contain a visible change');

async function replace(path, find, withText) {
  const text = await readFile(path, 'utf8');
  assert.equal(text.split(find).length, 2, 'expected one patch point in ' + path);
  await writeFile(path, text.replace(find, () => withText));
}

await replace('src/world/save.js', "export const SAVE_KEY = 'tgg-world:saves:v1';",
  "export const SAVE_KEY = 'tgg-studio-play:disposable:v1';");
const hook = `
  if (location.origin !== 'http://127.0.0.1:4174' || window.__TGG_STUDIO_QA__?.guard !== true) {
    throw new Error('Guarded Studio Play requires an isolated test context');
  }
  applyBedroomRevision(root, ${JSON.stringify(raw)});
  const appliedShade = root.getObjectByName('studio-bedside-shade');
  const appliedLight = root.getObjectByName('studio-bedside-light');
  window.__TGG_STUDIO_QA__.applied = {
    color: '#' + appliedShade.material.color.getHexString(),
    lampX: Math.round((appliedShade.position.x + 7.6) * 100) / 100,
    intensity: appliedLight.intensity,
    schema: 'tgg.family-bedroom-study.v1',
  };
  appliedShade.onAfterRender = () => { window.__TGG_STUDIO_QA__.drawn = true; };
`;
await replace('src/world/game/family-home.js', "import * as THREE from 'three';", "import * as THREE from 'three';\nimport { applyBedroomRevision } from '../builder/bedroom-studio.js';");
await replace('src/world/game/family-home.js', '  bedroom(root, colliders, withPracticals);',
  '  bedroom(root, colliders, true);\n' + hook);

await replace('scripts/check-player-identity-release.mjs', '  const page = await browser.newPage({ viewport: report.viewport, isMobile: true, hasTouch: true, serviceWorkers: \'block\' });', `
  assert.equal(new URL(game).origin, 'http://127.0.0.1:4174');
  const page = await browser.newPage({ viewport: report.viewport, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4174' ? route.continue() : route.abort());
  await page.addInitScript(() => {
    if (location.origin !== 'http://127.0.0.1:4174') throw new Error('Wrong test origin');
    const qa = window.__TGG_STUDIO_QA__ = { guard: true, canonicalAttempts: 0, drawn: false };
    for (const key of ['getItem', 'setItem', 'removeItem']) {
      const original = Storage.prototype[key];
      Storage.prototype[key] = function (name, ...args) {
        if (String(name).startsWith('tgg-world:saves:')) {
          qa.canonicalAttempts++;
          throw new Error('Canonical career access blocked');
        }
        return original.call(this, name, ...args);
      };
    }
  });
`);
await replace('scripts/check-player-identity-release.mjs', "    if(mode==='normal') entry.builderGameAssets=await checkGameAssets(page);", `
    await page.waitForFunction(() => window.__TGG_STUDIO_QA__?.drawn === true);
    entry.play = await page.evaluate(() => ({
      ...window.__TGG_STUDIO_QA__,
      disposableSavePresent: !!localStorage.getItem('tgg-studio-play:disposable:v1'),
      canonicalSavePresent: Object.keys(localStorage).some(key => key.startsWith('tgg-world:saves:')),
    }));
    assert.deepEqual(entry.play.applied, ${JSON.stringify(raw)});
    assert.equal(entry.play.canonicalAttempts, 0);
    assert.equal(entry.play.canonicalSavePresent, false);
    assert.equal(entry.play.disposableSavePresent, true);
    await page.screenshot({path:path.join(evidenceDir,'guarded-play-bedroom.png'),timeout:15000});
`);
