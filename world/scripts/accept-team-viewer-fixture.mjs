import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({args:['--no-sandbox']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  await page.route('**/world.html?**', route => route.fulfill({contentType:'text/html',body:`<div class="w-canvas-host"><canvas width="96" height="54"></canvas></div><script>
const token = new URL(location.href).searchParams.get('beta-room');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const instance='1'.repeat(32);document.documentElement.dataset.tggBetaRoomInstance=instance;
let tick=0,armed=false,pending=null,timer,sequence=0,prior=null;
window.grants=0;window.revocations=0;
window.acceptedInputs = 0;
const emit=(data,overrides={})=>parent.postMessage({scope:'tgg-beta-room-v1',token,instance,sequence:++sequence,sentAt:Date.now(),...data,...overrides},location.origin);
const paint = () => {
  ctx.fillStyle = tick++ % 2 ? '#f1312a' : '#123eff';
  ctx.fillRect(0,0,96,54);
  emit({kind:'scene', mode:'foot', scene:'scene-family-home', armed});
};
window.resumeFeed = () => { clearInterval(timer); timer = setInterval(paint, 125); };
window.disableFeed = () => clearInterval(timer);
window.confirmGrant=()=>{armed=true;emit({kind:'state',armed:true,grantId:pending});};
window.delayedGrant=()=>emit({kind:'state',armed:true,grantId:prior});
window.replayScene=()=>emit({kind:'scene',mode:'foot',scene:'scene-family-home',armed:true},{sequence:1});
window.expiredScene=()=>emit({kind:'scene',mode:'foot',scene:'scene-family-home',armed:true},{sentAt:Date.now()-10000});
window.wrongDocument=()=>emit({kind:'scene',mode:'vehicle',scene:'wrong-doc',armed:true},{instance:'f'.repeat(32)});
window.addEventListener('message', event => {
  const m = event.data;
  if (event.origin !== location.origin || event.source !== parent || m?.scope !== 'tgg-beta-room-v1' || m.token !== token) return;
  if(m.kind==='grant'&&m.instance===instance){window.grants++;pending = m.grantId; emit({kind:'state', armed:true, grantId:'0'.repeat(32)}); }
  if(m.kind==='revoke'){window.revocations++;armed=false;if(pending)prior=pending;pending=null;}
  if(m.kind==='pulse'&&armed&&pending===m.grantId&&m.instance===instance)window.acceptedInputs++;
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
  const grant=page.getByRole('button',{name:'Hand over game controls'});
  await grant.evaluate(btn=>{btn.click();btn.click();});
  // While viewing, a request and a wrong acknowledgement do not grant input.
  await expectState('view');
  assert.equal(await interact.isDisabled(), true);
  await game.evaluate(() => new Promise((resolve, reject) => {
    const until=performance.now()+1000;
    const wait=()=>pending?resolve():performance.now()>until?reject(Error('Missing grant')):setTimeout(wait,30);
    wait();
  }));
  assert.equal(await interact.isDisabled(),true);
  assert.equal(await game.evaluate(()=>window.grants),1,'rapid clicks create one pending grant');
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
  await game.evaluate(()=>{window.replayScene();window.expiredScene();window.wrongDocument();window.delayedGrant();});
  await expectState('lost');
  await game.evaluate(() => window.resumeFeed());
  await expectState('ready');
  assert.equal(await interact.isDisabled(), true);
  assert.equal(await game.evaluate(() => window.acceptedInputs), 1);
  await start.click();
  await expectState('view');
  await grant.click();
  await game.evaluate(()=>window.delayedGrant());
  await expectState('view');
  assert.equal(await interact.isDisabled(),true,'old grant does not control reconnected game');
  await game.evaluate(()=>window.confirmGrant());
  await expectState('control');
  await interact.click();
  await game.evaluate(()=>new Promise((resolve,reject)=>{
    const until=performance.now()+1000;
    const wait=()=>window.acceptedInputs===2?resolve():performance.now()>until?reject(Error('Missing renewed input')):setTimeout(wait,25);wait();
  }));
  // A healthy, acknowledged grant has no fixed 3.5s lifetime. It keeps working as new scene packets arrive.
  await page.waitForTimeout(3800);
  await expectState('control');
  await interact.click();
  await game.evaluate(()=>new Promise((resolve,reject)=>{
    const until=performance.now()+1000;
    const wait=()=>window.acceptedInputs===3?resolve():performance.now()>until?reject(Error('Healthy grant expired')):setTimeout(wait,25);wait();
  }));
  const frame=page.locator('iframe[title="TGG World beta gameplay"]');
  const src=await frame.getAttribute('src');
  await page.locator('[data-beta-stop]').evaluate(btn=>{btn.click();btn.click();});
  await expectState('view');
  assert.equal(await frame.getAttribute('src'),src,'Take Back does not close or navigate the game');
  assert.equal(await interact.isDisabled(),true);
  assert.equal(await page.evaluate(`(${target})() !== null`),true,'Take Back leaves view-only picture running');
  await game.evaluate(()=>window.delayedGrant());
  await expectState('view');
  await page.getByRole('button',{name:'Disconnect test room'}).evaluate(btn=>{btn.click();btn.click();});
  await expectState('idle');
  assert.equal(await page.locator('iframe[title="TGG World beta gameplay"]').getAttribute('src'), null);
  assert.ok(await connection.textContent());
  assert.equal(await page.evaluate(`(${target})() === null`),true,'Disconnect ends picture, not only authority');
  console.log('PASS: actual Studio UI verifies live view, matching game acknowledgement, repeated input under a healthy grant and two separate confirmations, replay/stale denial, safe reconnect, Take Back leaves the view, and disconnect.');
} finally { await browser.close(); }
