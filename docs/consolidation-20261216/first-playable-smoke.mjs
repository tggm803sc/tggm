/** Disposable built-World boot only; no navigation into a career, saves, or PWA install. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep, extname } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');

const [dist, carrierSha, patchedTree, receipt, executablePath, browserProduct, runnerBrowserVersion, variant] = process.argv.slice(2);
const trustedBinaries = new Map([
  ['/usr/local/share/chromium/chrome-linux/chrome','Chromium'],
  ['/opt/google/chrome/google-chrome','Google Chrome'],
]);
assert.equal(trustedBinaries.get(executablePath), browserProduct);
assert.ok(trustedBinaries.has(executablePath) && /^\d+\.\d+\.\d+\.\d+$/.test(runnerBrowserVersion ?? ''));
const playwrightVersion = createRequire(join(process.cwd(), 'package.json'))('playwright/package.json').version;
assert.ok(dist && /^[0-9a-f]{40}$/.test(carrierSha ?? '') && /^[0-9a-f]{40}$/.test(patchedTree ?? '') && receipt,
  'usage: smoke <dist> <carrier-sha> <tested-tree> <receipt>');
const { networkInterfaces } = await import('node:os');
assert.deepEqual(Object.keys(networkInterfaces()).sort(), ['lo'], 'refuse smoke outside loopback-only namespace');
const root = await realpath(resolve(dist));
assert.equal(root, join(await realpath(process.cwd()), 'dist'), 'refuse to serve outside the built World directory');
const worldHtml = await readFile(join(root, 'world.html'));
const worldHtmlSha256 = createHash('sha256').update(worldHtml).digest('hex');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4',
};
const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(s => s.startsWith('.'))) {
      res.writeHead(400).end(); return;
    }
    const target = await realpath(resolve(root, '.' + pathname));
    const inside = relative(root, target);
    if (inside === '..' || inside.startsWith('..' + sep) || isAbsolute(inside)) {
      res.writeHead(403).end(); return;
    }
    const info = await stat(target);
    if (!info.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'Content-Type': mime[extname(target)] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(target).on('error', () => res.destroy()).pipe(res);
  } catch { if (!res.headersSent) res.writeHead(404).end(); else res.destroy(); }
});
await new Promise((ok, fail) => {
  server.once('error', fail);
  server.listen(0, '127.0.0.1', ok);
});
const origin = 'http://127.0.0.1:' + server.address().port;
const worldUrl = origin + '/world.html';
const storage='tgg-world:qa:digital-mindset:saves:v1';
const normal='tgg-world:saves:v1';
const sentinel='ordinary-save-sentinel-do-not-touch';
const exactDigital={step:'complete',choice:'tell',session:{title:'Jordan · Digital Mindset',artist:'Yung Superstar',cue:36,direction:'raw'},producer:'maya-osei'};
const continueCareer=async page=>{
  await page.getByRole('button',{name:/^Continue\b/i}).first().click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session),null,{timeout:90000});
};
async function fresh(page) {
  const initial=await page.goto(playUrl,{waitUntil:'domcontentloaded'});
  assert.equal(initial?.status(),200);
  assert.equal(page.url(),playUrl);
  assert.equal(await page.title(),'TGG World');
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session),null,{timeout:90000});
}
const read=page=>page.evaluate(({storage,normal})=>{
  const s=JSON.parse(localStorage.getItem(storage))?.slots?.[0];
  return {normal:localStorage.getItem(normal),cash:s?.profile?.cash,id:s?.profile?.id,
    career:s?.world?.career,receipt:s?.world?.musicMissions?.['got-the-time'],
    digital:s?.world?.musicMissions?.['digital-mindset'],
    releases:s?.releases,music:s?.world?.music,
    attempts:window.__mediaPlays||[]};
},{storage,normal});
const verifyUnrelated=(before,after)=>{
  for(const key of ['normal','cash','id','career','digital','releases','music'])assert.deepEqual(after[key],before[key],key);
};

// Independent local fake production origin. Never connect to a real site.
const fake = createServer((req,res) => {
  if (req.method !== 'GET' || req.url !== '/sentinel') { res.writeHead(404).end(); return; }
  res.writeHead(200, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
  res.end('<!doctype html><title>Fictional production origin fixture</title>');
});
await new Promise((ok, fail) => { fake.once('error', fail); fake.listen(0, '127.0.0.1', ok); });
const fakeOrigin = 'http://127.0.0.1:' + fake.address().port;
const fakeUrl = fakeOrigin + '/sentinel';
const fakeSave = 'fictional-production-save-never-access-real-saves';
const playUrl = worldUrl + '?mission-preview=digital-mindset';
assert.ok(['studio','callback'].includes(variant), 'Choose exactly one approved Chapter 2 path');
const plan = variant === 'studio'
  ? {code:'studio',plan:'Save the studio hour',mix:'Keep the rough take',choice:'raw',width:1024,height:680,touch:false}
  : {code:'callback',plan:'Schedule a callback after the session',mix:'Clean up the vocal',choice:'clean',width:390,height:844,touch:true};
const blocked=[], errors=[], audio=[];
let chapterActive=false, browser;
try {
  browser = await chromium.launch({executablePath,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update']});
  assert.equal(browser.version(), runnerBrowserVersion, 'selected browser version differs from Playwright handshake');
  const context=await browser.newContext({
    viewport:{width:plan.width,height:plan.height},hasTouch:plan.touch,serviceWorkers:'block',
    storageState:{cookies:[],origins:[
      {origin,localStorage:[{name:normal,value:sentinel}]},
      {origin:fakeOrigin,localStorage:[{name:normal,value:fakeSave}]}
    ]}
  });
  await context.addInitScript(()=>{
    window.__mediaPlays=[];
    const original=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      window.__mediaPlays.push(this.getAttribute('src')||'no-source');
      return original.apply(this,args);
    };
  });
  await context.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url());
    if(u.protocol==='data:' || u.protocol==='blob:')return route.continue();
    if((u.origin!==origin && req.url()!==fakeUrl)||!['GET','HEAD'].includes(req.method())){
      blocked.push('http');return route.abort();
    }
    if(req.resourceType()==='media'||/\.(mp3|wav|ogg|m4a|flac)$/i.test(u.pathname)){
      if(chapterActive)audio.push('media');
      return route.abort();
    }
    return route.continue();
  });
  await context.routeWebSocket('**/*',ws=>{blocked.push('websocket');ws.close();});
  const fakePage=await context.newPage();
  const fakeStatus=await fakePage.goto(fakeUrl);
  assert.equal(fakeStatus?.status(),200);
  const readFake=()=>fakePage.evaluate(({normal,storage})=>({
    normal:localStorage.getItem(normal),qa:localStorage.getItem(storage),
  }),{normal,storage});
  assert.deepEqual(await readFake(),{normal:fakeSave,qa:null});
  const page=await context.newPage();
  page.setDefaultTimeout(40000);
  page.on('pageerror',error=>errors.push(error.name));
  await fresh(page);
  const freshCash=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  const fixtures=await page.evaluate(({storage,exactDigital})=>{
    const env=JSON.parse(localStorage.getItem(storage));
    if(!env?.slots?.[0])throw Error('Fresh QA career did not persist');
    const s=env.slots[0];
    return {id:s.profile.id, cash:s.profile.cash};
  },{storage,exactDigital});
  assert.equal(fixtures.cash,freshCash);
  await context.addInitScript(({storage,exactDigital})=>{
    if(sessionStorage.getItem('fixture865'))return;
    const env=JSON.parse(localStorage.getItem(storage));
    const s=env?.slots?.[0];
    if(!s)return;
    s.settings.sound=false;
    s.world.musicMissions={'digital-mindset':exactDigital};
    localStorage.setItem(storage,JSON.stringify(env));
    sessionStorage.setItem('fixture865','yes');
  },{storage,exactDigital});
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer(page);
  const outsideBefore=await read(page);
  assert.equal(outsideBefore.normal,sentinel);assert.equal(outsideBefore.receipt,undefined);assert.deepEqual(outsideBefore.digital,exactDigital);
  await page.evaluate(()=>window.__TGG_WORLD__.session.enterScene('scene-venue-studio-808',{spawn:{x:0,z:-4.55,heading:0}}));
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.digitalMindsetContext().atDesk);
  console.log('AT-DESK-FIXTURE',plan.code,'started standing at Maya desk; no arrival drive');
  chapterActive=true;
  await page.evaluate(()=>{window.__mediaPlays=[]});
  const use=async name=>{
    const button=page.getByRole('button',{name,exact:true});
    if(plan.touch)await button.tap();else {await button.focus();await page.keyboard.press('Enter');}
  };
  await use('Digital Mindset · saved');
  await page.getByRole('heading',{name:'Chapter 02 · Got the Time'}).waitFor();
  await use(plan.plan);
  let state=await read(page);
  assert.deepEqual(state.receipt,{step:'mix',plan:plan.code});
  verifyUnrelated(outsideBefore,state);
  await use(plan.mix);
  const expected={step:'complete',plan:plan.code,mix:plan.choice};
  await page.getByText('Session note saved: '+plan.mix+'.',{exact:true}).waitFor();
  const finalized=await read(page);
  assert.deepEqual(finalized.receipt,expected);
  assert.deepEqual(finalized.attempts,[]);verifyUnrelated(outsideBefore,finalized);
  assert.equal(await page.getByRole('button',{name:plan.mix,exact:true}).count(),0);
  await use('Close');
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer(page);
  await use('Digital Mindset · saved');
  await page.getByText('Session note saved: '+plan.mix+'.',{exact:true}).waitFor();
  const restored=await read(page);
  assert.deepEqual(restored.receipt,expected);verifyUnrelated(outsideBefore,restored);assert.deepEqual(restored.attempts,[]);

  assert.deepEqual(audio,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
  await fakePage.reload();
  assert.deepEqual(await readFake(),{normal:fakeSave,qa:null});
  await context.close();
  await writeFile(receipt, JSON.stringify({
    status:'passed',scope:'synthetic_career_and_studio_desk_fixture_no_route_or_visual_review',
    input:plan.touch?'emulated-touch':'keyboard',carrier_sha:carrierSha,tested_tree:patchedTree,world_html_sha256:worldHtmlSha256,
    chapter_2_actual_save_continue:true,reload_receipt:restored.receipt,
    ordinary_save_sentinel_preserved:true,distinct_fake_production_origin_unchanged:true,
    prior_chapter_cash_career_music_releases_unchanged:true,chapter_media_attempts:0,
    external_requests_and_websockets:0,
    browser_executable:executablePath,browser_product:browserProduct,
    browser_version:browser.version(),playwright_version:playwrightVersion,
  },null,2)+'\n',{flag:'wx',mode:0o600});
} finally {
  try { if(browser) await browser.close(); }
  finally { await Promise.all([server,fake].map(s=>new Promise(ok=>s.close(ok)))); }
}
