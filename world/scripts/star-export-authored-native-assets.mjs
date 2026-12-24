/** Recover the existing authored TGG Family House and Meridian Horizon GLBs, never a substitute map. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { describeGLB } from '../src/world/studio/glb.js';
import { SWIFTSHADER_ARGS } from './lib/playtest-execution.mjs';

const url = new URL(process.argv[2]);
const out = process.argv[3];
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.pathname === '/world.html' && !url.username && !url.password);
await mkdir(out, { recursive: true });
const view = { width: 960, height: 640 };
const base = createCareerSave({
  profile: createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'GLB QA' }), backgroundId: 'graft', careerId: 'producer' }).profile,
}).save;
base.settings = {...base.settings, sound:false, reducedMotion:true};
const snapshot = save => {
  const data = new Map();
  assert.ok(writeSave(save, { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) }).ok);
  return data.get(SAVE_KEY);
};
const qaKey = 'tgg-world:qa:family-house:saves:v1';
const storageState = save => ({ cookies: [], origins: [{ origin: url.origin, localStorage: [
  { name: qaKey, value: snapshot(save) }, { name: SAVE_KEY, value: 'real-career-sentinel' },
] }] });
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME,
  args: [...SWIFTSHADER_ARGS, '--mute-audio'] });
const browserErrors = [];
const inspect = bytes => {
  const summary = describeGLB(bytes);
  assert.ok(summary.ok, summary.errors?.join(', '));
  const len = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len)));
  assert.ok(doc.nodes.length > 0 && summary.triangles > 0 && summary.materials > 0);
  return { names: doc.nodes.map(node => node.name), summary, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const readBlob = async (page, handle) => page.evaluate(async handle => {
  if (!handle.startsWith('blob:')) throw new Error('Expected a local generated blob');
  const file = await (await fetch(handle)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}, handle);
const receive = async (page, label, filename, evidenceName) => {
  await page.getByRole('button', { name: label, exact: true }).press('Enter');
  const link = page.getByRole('link', { name: 'Download ' + filename, exact: true });
  await link.waitFor({ timeout: 90000 });
  assert.equal(await link.getAttribute('download'), filename);
  const bytes = Buffer.from(await readBlob(page, await link.getAttribute('href')), 'base64');
  await writeFile(join(out, evidenceName || filename), bytes);
  return inspect(bytes);
};
const errorCheck = page => page.on('pageerror', e => browserErrors.push(e.message));

try {
  const context = await browser.newContext({acceptDownloads:true,viewport:view,serviceWorkers:'block',storageState:storageState(base)});
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    return target.origin===url.origin||['blob:','data:'].includes(target.protocol)
      ? route.continue():route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*',socket=>socket.close());
  await context.addInitScript(()=>{window.__TGG_GEO__=false;});
  const page=await context.newPage();
  page.setDefaultTimeout(90000);
  errorCheck(page);
  page.on('crash',()=>browserErrors.push('Chromium crashed'));
  const launcher=new URL(url);
  launcher.searchParams.set('unrealExport','1');
  await page.goto(launcher.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Export Scene / Car to Unreal (.glb)'}).waitFor();
  const before=await page.evaluate(key=>localStorage.getItem(key),qaKey);
  assert.equal(typeof before,'string');
  const house=await receive(page,'Export Chester Family House','chester-family-house.glb');
  assert.ok(house.names.includes('Chester Family House'));
  assert.ok(!house.names.includes('chester-connected-world'));
  const car=await receive(page,'Export Meridian Horizon','meridian-horizon.glb');
  for(const corner of ['lf','rf','lr','rr'])assert.ok(car.names.includes('performance-sedan-wheel-'+corner+'-spin'));
  assert.ok(car.names.includes('horizon-status-screen'));
  assert.ok(!car.names.includes('vehicle-contact-shadow'));
  assert.ok(!car.names.includes('brake-spill'));
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),qaKey),before);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'real-career-sentinel');
  assert.deepEqual(browserErrors,[]);
  const receipt={schema:1,commit:process.env.GITHUB_SHA??null,source:'existing authored TGG browser exporter; disposable default career',
    house:{filename:'chester-family-house.glb',sha256:house.sha256,summary:house.summary},
    car:{filename:'meridian-horizon.glb',sha256:car.sha256,summary:car.summary},
    unchangedQaSave:true,unchangedRegularSave:true,browserErrors,
    nativeImport:'UNTESTED',nativeMap:'NOT_GENERATED',nativeGameplay:'UNTESTED'};
  await writeFile(join(out,'export-receipt.json'),JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt,null,2));
  console.log('PASS: authored Family House and Meridian Horizon GLB export');
}finally{await browser.close();}
