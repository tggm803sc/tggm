import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({args:['--no-sandbox']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  await page.route('**/world.html?**', route => route.fulfill({contentType:'text/html',body:`<div class="w-canvas-host"><canvas width="96" height="54"></canvas></div><script>
const token = new URL(location.href).searchParams.get('beta-room');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
let tick = 0;
const timer = setInterval(() => {
  ctx.fillStyle = tick++ % 2 ? '#f1312a' : '#123eff';
  ctx.fillRect(0,0,96,54);
  parent.postMessage({scope:'tgg-beta-room-v1', token, kind:'scene', mode:'foot', scene:'scene-family-home'},location.origin);
}, 125);
window.disableFeed = () => clearInterval(timer);
</script>`}));
  await page.goto(process.argv[2] || 'http://127.0.0.1:4187/game-studio/');
  await page.getByRole('button',{name:'Open disposable game'}).click();
  const start=page.getByRole('button',{name:'Start Live Share'});
  const stop=page.getByRole('button',{name:'Stop Live Share'});
  const target = () => document.querySelector('[data-team-viewer-picture]').shadowRoot.querySelector('iframe')?.contentDocument?.querySelector('video') ?? null;
  assert.equal(await page.evaluate(`(${target})() === null`), true);
  assert.equal(await page.locator('iframe').count(),1);
  await start.click();
  await page.locator('[data-team-viewer-status]').filter({hasText:'Live · game view only'}).waitFor();
  const changes=await page.evaluate(`(async () => {
    const v=(${target})(); const c=document.createElement('canvas');c.width=c.height=1;
    const ctx=c.getContext('2d'); const start=performance.now();const pixels=new Set();
    while(performance.now()-start<1200){ctx.drawImage(v,0,0,1,1);pixels.add([...ctx.getImageData(0,0,1,1).data].join(','));await new Promise(r=>setTimeout(r,50));}
    window.oldTrack=v.srcObject.getVideoTracks()[0];
    return {colors:pixels.size,audio:v.srcObject.getAudioTracks().length};
  })()`);
  assert.ok(changes.colors >= 2); assert.equal(changes.audio,0);
  await stop.click();
  assert.equal(await page.evaluate(`(${target})() === null && window.oldTrack.readyState === 'ended'`),true);
  await start.click();
  await page.locator('[data-team-viewer-status]').filter({hasText:'Live · game view only'}).waitFor();
  await page.frameLocator('iframe[title="TGG World beta gameplay"]').locator('body').evaluate(() => window.disableFeed());
  await page.waitForFunction(`(${target})() === null`);
  assert.equal(await start.isDisabled(),true);
  console.log('PASS: actual Studio UI forwards changing fixture frames; silent; Stop releases track and stale source revokes without restart.');
} finally { await browser.close(); }
