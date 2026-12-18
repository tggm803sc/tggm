/** Production-mode QA entry, synthetic career only, served on loopback. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, SAVE_KEY, SAVE_FORMAT, SAVE_VERSION } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { validateUniverseProfile } from '../src/world/universe-profile-export.js';

const url = new URL(process.argv[2]);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
const qaKey='tgg-world:qa:family-house:saves:v1';
const regularSentinel='universe-regular-career-sentinel';
const name='Universe QA Only';
const avatar=defaultAvatarConfig({name});
avatar.faceRig={...avatar.faceRig,jawWidth:1.11};
avatar.hair='locs';
const {profile}=createPlayerProfile({avatar,backgroundId:'graft',careerId:'producer'});
const initial=skipMovingDay(createCareerSave({profile}).save).save;
initial.settings.profile='mobile-low';
initial.settings.displayProfile='mobile-low';
initial.settings.reducedMotion=true;
initial.settings.sound=false;
const value=JSON.stringify({format:SAVE_FORMAT,version:SAVE_VERSION,slots:[{...initial,revision:1}]});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1100,height:760},reducedMotion:'reduce',
  serviceWorkers:'block',acceptDownloads:true,
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value},{name:SAVE_KEY,value:regularSentinel}]}]}});
const errors=[],outside=[];
await context.route('**/*',route=>{
  const request=new URL(route.request().url());
  if(request.origin===url.origin||['data:','blob:'].includes(request.protocol))return route.continue();
  outside.push(request.origin);return route.abort();
});
await context.addInitScript(()=>{
  globalThis.__universeCameraRequests=0;
  if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    globalThis.__universeCameraRequests++;
    throw new DOMException('Camera is disabled in this QA fixture','NotAllowedError');
  }});
});
const page=await context.newPage();
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(60_000);
const exact=(name,root=page)=>root.getByRole('button',{name,exact:true});
const save=()=>page.evaluate(key=>localStorage.getItem(key),qaKey);
const mode=(name,root=page)=>root.locator('[data-universe-mode="'+name+'"]');
async function checkDownload(scope) {
  const button=exact('Export Universe Cosmetic Profile',scope);
  const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
  assert.equal(download.suggestedFilename(),'tgg-universe-profile.json');
  const raw=await readFile(await download.path(),'utf8');
  const exported=JSON.parse(raw);
  assert.equal(validateUniverseProfile(exported),true);
  assert.equal(exported.appearance.faceRig.jawWidth,1.11);
  assert.equal(exported.appearance.styleIds.hair,'locs');
  assert.ok(!raw.includes(name));
  assert.ok(!raw.includes(profile.id));
  assert.ok(!/data:image|https?:\/\//i.test(raw));
  return exported;
}
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Game Modes/}).click();
  const area=page.getByRole('region',{name:'TGG Universe Modes'});
  await area.waitFor();
  for(const slug of ['world','studio-808','motors','goldline','pro-pickup','active-fit','lost-heir']) {
    assert.equal(await mode(slug,area).count(),1,slug);
  }
  const before=await save();
  const first=await checkDownload(area);
  assert.equal(await save(),before,'Export never rewrites career storage');
  await mode('world',area).click();
  await page.waitForFunction(id=>window.__TGG_WORLD__?.session&&window.__TGG_WORLD__?.save?.profile?.id===id,profile.id);
  await page.keyboard.press('p');
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  await phone.waitFor();
  const disclosure=phone.locator('details.tgg-universe-modes summary');
  if(!await mode('studio-808',phone).isVisible())await disclosure.click();
  const second=await checkDownload(phone);
  assert.deepEqual(second,first,'Menu and phone share the same appearance and garage');
  await mode('lost-heir',phone).click();
  await page.getByRole('dialog',{name:'The Lost Heir Bonus Episode',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__?.save?.profile?.id),profile.id);
  await exact('Back to Career').click();
  await phone.waitFor();
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__?.save?.profile?.id),profile.id);
  assert.equal(await page.evaluate(()=>globalThis.__universeCameraRequests),0);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regularSentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log('PASS Universe Main Menu and Phone use the same unmodified private profile');
} finally {
  await browser.close();
}
