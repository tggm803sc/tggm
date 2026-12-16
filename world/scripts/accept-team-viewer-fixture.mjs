import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({args:['--no-sandbox']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  await page.route('**/world.html?**', route => route.fulfill({contentType:'text/html',body:`<div class="w-canvas-host"><canvas width="96" height="54"></canvas></div><script>
const token = new URL(location.href).searchParams.get('beta-room');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
let tick = 0, armed = false, pending = null, timer;
window.acceptedInputs = 0;
const emit = data => parent.postMessage({ scope:'tgg-beta-room-v1', token, ...data }, location.origin);
const paint = () => {
  ctx.fillStyle = tick++ % 2 ? '#f1312a' : '#123eff';
  ctx.fillRect(0,0,96,54);
  emit({kind:'scene', mode:'foot', scene:'scene-family-home', armed});
};
window.resumeFeed = () => { clearInterval(timer); timer = setInterval(paint, 125); };
window.disableFeed = () => clearInterval(timer);
window.confirmGrant = () => { armed = true; emit({kind:'state', armed:true, grantId:pending}); };
window.addEventListener('message', event => {
  const m = event.data;
  if (event.origin !== location.origin || event.source !== parent || m?.scope !== 'tgg-beta-room-v1' || m.token !== token) return;
  if (m.kind === 'grant') { pending = m.grantId; emit({kind:'state', armed:true, grantId:'0'.repeat(32)}); }
  if (m.kind === 'revoke') { armed = false; pending = null; }
  if (m.kind === 'pulse' && armed) window.acceptedInputs++;
});
window.resumeFeed();
</script>`}));
  await page.goto(process.argv[2] || 'http://127.0.0.1:4187/game-studio/');
  const connection = page.locator('[data-studio-connection]');
  const expectState = async id => page.waitForFunction(code =>
    document.querySelector('[data-studio-connection]').dataset.state === code, id);
  await expectState('idle');
  await page.getByRole('button',{name:'Open disposable game'}).click();
  await expectState('ready');
  const start=page.getByRole('button',{name:'Start Live Share'});
  const stop=page.getByRole('button',{name:'Stop Live Share'});
  const target = () => document.querySelector('[data-team-viewer-picture]').shadowRoot.querySelector('iframe')?.contentDocument?.querySelector('video') ?? null;
  assert.equal(await page.evaluate(`(${target})() === null`), true);
  assert.equal(await page.locator('iframe').count(),1);
  await start.click();
  await page.locator('[data-team-viewer-status]').filter({hasText:'Live · game view only'}).waitFor();
  await expectState('view');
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
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]').locator('body');
  const interact = page.getByRole('button',{name:'Interact', exact:true});
  assert.equal(await interact.isDisabled(), true);
  await page.getByRole('button',{name:'Hand over game controls'}).click();
  // While viewing, a request and a wrong acknowledgement do not grant input.
  await expectState('view');
  assert.equal(await interact.isDisabled(), true);
  await game.evaluate(() => new Promise((resolve, reject) => {
    const until=performance.now()+1000;
    const wait=()=>pending?resolve():performance.now()>until?reject(Error('Missing grant')):setTimeout(wait,30);
    wait();
  }));
  assert.equal(await interact.isDisabled(), true);
  await game.evaluate(() => window.confirmGrant());
  await expectState('control');
  await interact.click();
  await game.evaluate(() => new Promise((resolve, reject) => {
    const until=performance.now()+1000;
    const wait=()=>window.acceptedInputs===1?resolve():performance.now()>until?reject(Error('Missing input')):setTimeout(wait,30);
    wait();
  }));
  await game.evaluate(() => window.disableFeed());
  await expectState('lost');
  await page.waitForFunction(`(${target})() === null`);
  assert.equal(await start.isDisabled(),true);
  assert.equal(await interact.isDisabled(), true);
  await game.evaluate(() => window.resumeFeed());
  await expectState('ready');
  assert.equal(await interact.isDisabled(), true);
  assert.equal(await game.evaluate(() => window.acceptedInputs), 1);
  await page.getByRole('button',{name:'Disconnect test room'}).click();
  await expectState('idle');
  assert.equal(await page.locator('iframe[title="TGG World beta gameplay"]').getAttribute('src'), null);
  assert.ok(await connection.textContent());
  console.log('PASS: actual Studio UI verifies live view, matching game acknowledgement, one input, connection loss, safe reconnect and disconnect.');
} finally { await browser.close(); }
