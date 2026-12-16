import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { createPrivateTeamViewer } from '../server/lib/private-team-viewer.mjs';

const ownerPage = `<!doctype html><title>Team Viewer owner fixture</title><canvas width="96" height="54"></canvas><script>
const rpc = (op, body) => fetch('/__tgg/team-view/'+op, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
window.postFrame = async (id, sequence, color) => {
  const canvas = document.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=color; ctx.fillRect(0,0,96,54);
  const jpeg=canvas.toDataURL('image/jpeg',0.6).split(',')[1];
  return (await rpc('frame',{id,sequence,jpeg})).status;
};
</script>`;
const watchPage = `<!doctype html><title>Team Viewer watch fixture</title><p id="status">Not paired</p><img alt="Shared game picture" hidden><script>
const picture=document.querySelector('img'),status=document.querySelector('#status');
const rpc = (op, body) => fetch('/__tgg/team-view/'+op,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const code=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
let id, previous;
function clear() {
  picture.hidden=true;picture.removeAttribute('src');
  if (previous) URL.revokeObjectURL(previous);
  previous=null;
}
window.poll = async () => {
  const res=await rpc('watch',{id});
  if(res.status!==200){clear();status.textContent=res.status===204?'Waiting for game':'Stopped';return res.status;}
  const next=URL.createObjectURL(await res.blob());
  picture.src=next;picture.hidden=false;status.textContent='Game view only';
  if(previous) URL.revokeObjectURL(previous);
  previous=next;
  return res.status;
};
(async()=>{
  const r=await rpc('claim',{code});
  if(!r.ok){status.textContent='Access denied';return;}
  ({id}=await r.json());status.textContent='Paired';
})();
</script>`;
const dist=resolve('dist');
const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
let now=1_000_000, studioFixture=false, frameRequests=0;
let handler;
const http = createServer(async (req,res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if(path==='/__tgg/team-view/frame')frameRequests++;
  if (await handler(req,res,path)) return;
  if (studioFixture && path!=='/owner' && path!=='/watch') {
    const entry=path==='/game-studio/'||path==='/game-studio/index.html';
    const file=resolve(dist,'.'+(entry?'/game-studio/index.html':path));
    if (!file.startsWith(dist+sep)) return void res.writeHead(404).end();
    try {
      let data=await readFile(file);
      if(entry&&req.headers.cookie)
        data=data.toString().replace('data-beta-room','data-beta-room data-private-team-viewer="enabled"');
      res.writeHead(200,{'content-type':contentTypes[extname(file)]||'application/octet-stream','cache-control':'no-store'}).end(data);
    } catch {res.writeHead(404).end();}
    return;
  }
  if (path !== '/owner' && path !== '/watch') {res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','referrer-policy':'no-referrer','cache-control':'no-store'})
    .end(path==='/owner'?ownerPage:watchPage);
});
await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve);});
const origin='http://127.0.0.1:'+http.address().port;
handler=createPrivateTeamViewer({ appOrigin:origin, now:()=>studioFixture?Date.now():now, authenticate(req) {
  const id = /^fixture=(host|viewer|stranger)$/.exec(req.headers.cookie ?? '')?.[1];
  if (!id) return null;
  return {
    subject:id==='stranger'?'different-account':'fixture-owner', sessionId:id, privateIngress:true, active:true, revoked:false,
    expiresAt:studioFixture?Date.now()+120_000:1_100_000, scopes:[id==='host'?'team-view:host':'team-view:watch'],
  };
}});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  async function open(role, path, beforeNavigation) {
    const context=await browser.newContext();
    if (role) await context.addCookies([{name:'fixture',value:role,url:origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await context.newPage();
    if(beforeNavigation)await beforeNavigation(page);
    await page.goto(origin+path);return page;
  }
  const owner=await open('host','/owner');
  const loggedOut=await open(null,'/owner');
  const call=(page,op,body)=>page.evaluate(async ({op,body})=>{
    const r=await fetch('/__tgg/team-view/'+op,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    return {status:r.status,result:await r.json()};
  },{op,body});
  assert.equal((await call(loggedOut,'offer',{})).status,401);
  const {result:{id,code}}=await call(owner,'offer',{});
  assert.match(code,/^[a-f0-9]{32}$/);
  const link='/watch#'+code;
  const stranger=await open('stranger',link);
  await stranger.getByText('Access denied').waitFor();
  const viewer=await open('viewer',link);
  await viewer.getByText('Paired',{exact:true}).waitFor();
  assert.equal(new URL(viewer.url()).hash,'');
  const replay=await open('viewer',link);
  await replay.getByText('Access denied').waitFor();
  const send = (sequence,color) => owner.evaluate(({id,sequence,color})=>window.postFrame(id,sequence,color),{id,sequence,color});
  const watched = () => viewer.evaluate(()=>window.poll());
  const pixel = () => viewer.locator('img').evaluate(async img=>{
    await img.decode();
    const c=document.createElement('canvas'); c.width=c.height=1;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];
  });
  assert.equal(await send(1,'#fa1222'),200);
  assert.equal(await watched(),200);
  const red=await pixel();assert.ok(red[0]>200&&red[2]<100);
  now+=250;
  assert.equal(await send(1,'#111111'),409);
  assert.equal(await send(2,'#203bff'),200);
  assert.equal(await watched(),200);
  const blue=await pixel();assert.ok(blue[2]>200&&blue[0]<100);
  now+=2050;
  assert.equal(await watched(),204);
  assert.equal(await viewer.locator('img').isVisible(),false);
  assert.equal(await send(3,'#129a33'),200);
  assert.equal((await call(viewer,'revoke',{id})).status,401);
  assert.equal((await call(owner,'revoke',{id})).status,200);
  now+=250;
  assert.equal(await watched(),409);
  assert.equal(await viewer.locator('img').isVisible(),false);
  assert.equal(await send(4,'#000000'),409);
  assert.equal((await call(viewer,'input',{id,direction:'north'})).status,404);
  console.log('PASS: private loopback view URL sent changing canvas images between separate Chromium profiles; different account, old invite, expired frame, control and post-revoke access denied.');

  const {result:idleInvite}=await call(owner,'offer',{});
  const idleWatcher=await open('viewer','/watch#'+idleInvite.code);
  await idleWatcher.getByText('Paired',{exact:true}).waitFor();
  now+=7999;
  assert.equal((await call(owner,'status',{id:idleInvite.id})).status,200);
  now+=1;
  assert.equal((await call(owner,'status',{id:idleInvite.id})).status,409,'idle viewer expires exactly at the deadline');
  assert.equal((await call(idleWatcher,'watch',{id:idleInvite.id})).status,409,'expired viewer cannot reconnect using the old room');
  console.log('PASS: paired private room expires when the viewer disappears; neither peer can reuse it.');

  studioFixture=true;
  const studio=await open('host','/game-studio/');
  studio.setDefaultTimeout(90_000);
  const noOptin=await open(null,'/game-studio/');
  assert.equal(await noOptin.locator('[data-private-view-host]').isVisible(),false,'normal Studio keeps private share disabled');
  await noOptin.getByText('Local viewer: this device only. Open the disposable game to use Live Share.',{exact:true}).waitFor();
  await noOptin.getByText(/Private watch: not configured on this connection/).waitFor();
  assert.equal(await noOptin.locator('[data-qa-preview-build]').textContent(),'Not reported');
  assert.equal(await noOptin.getByRole('button',{name:'Start Private Share'}).count(),0);
  await studio.getByText('Private watch: enabled on this approved connection. Sign-in is checked when you start.',{exact:true}).waitFor();
  await studio.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','private-picture-sentinel'));
  await studio.getByRole('button',{name:'Open disposable game'}).click();
  const game=studio.frameLocator('iframe[title="TGG World beta gameplay"]');
  const click=name=>game.getByRole('button',{name}).first().evaluate(x=>x.click());
  await click(/^start a new life/i);
  await game.getByLabel('Character name').fill('Private Viewer QA');
  await click(/^continue$/i);await game.locator('.w-card-choice').first().evaluate(x=>x.click());
  await click(/^continue$/i);await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({hasText:'Music Producer'}).evaluate(x=>x.click());
  await click(/^continue$/i);await click(/^start career$/i);
  await game.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x=>x.click());
  assert.equal(await studio.locator('[data-private-view-invite-label]').isVisible(),false,'no watch link prompt until the owner starts');
  const offerLink=async()=>{
    await studio.getByRole('button',{name:'Start Private Share'}).click();
    const invite=studio.getByLabel('One-use private watch link');
    await invite.waitFor();
    assert.equal(await studio.locator('[data-private-view-invite-label]').isVisible(),true);
    return invite.inputValue();
  };
  await studio.route('**/__tgg/team-view/offer',route=>route.abort('timedout'));
  await studio.getByRole('button',{name:'Start Private Share'}).click();
  await studio.getByText('Cannot reach the private Studio viewer. Check your approved private connection.',{exact:true}).waitFor();
  assert.equal(await studio.getByLabel('One-use private watch link').isVisible(),false);
  await studio.unroute('**/__tgg/team-view/offer');
  const stalledInvite=await offerLink();
  await studio.getByText(/Waiting for pairing \(up to one minute\)/).waitFor();
  const stalledViewer=await open('viewer',new URL(stalledInvite).pathname+new URL(stalledInvite).hash,
    page=>page.route('**/__tgg/team-view/watch',route=>route.fulfill({status:204})));
  await stalledViewer.getByText('Paired · waiting for a fresh game picture…',{exact:true}).waitFor();
  await stalledViewer.getByText(/Paired, but no fresh game picture arrived/).waitFor({timeout:12_000});
  assert.equal(await stalledViewer.getByRole('img',{name:'Shared disposable game picture'}).isVisible(),false);
  assert.equal(await stalledViewer.getByRole('button',{name:'Stop Watching'}).isDisabled(),true);
  await studio.getByText(/private viewing session ended/).waitFor({timeout:12_000});
  await studio.getByRole('button',{name:'Start Private Share'}).waitFor();
  const freshBaseline=frameRequests;
  const invite=await offerLink();
  assert.notEqual(invite,stalledInvite,'a fresh link requires explicit owner Start');
  console.log('PASS: unreachable and waiting are distinct; paired-without-picture times out, clears and requires an explicit new invitation.');
  assert.equal(frameRequests,freshBaseline,'no game frames before a successful viewer claim');
  const same=await open('host',new URL(invite).pathname+new URL(invite).hash);
  await same.getByText('Private Studio access is required. Sign in on the approved connection.',{exact:true}).waitFor({timeout:10_000});
  assert.equal(await same.getByRole('img',{name:'Shared disposable game picture'}).isVisible(),false);
  assert.equal(frameRequests,freshBaseline,'same owner session does not unlock frames');
  const newViewer=await open('viewer',new URL(invite).pathname+new URL(invite).hash);
  await newViewer.getByText('Viewing · game picture only.',{exact:true}).waitFor();
  assert.equal(new URL(newViewer.url()).hash,'','invite is no longer in the address bar');
  assert.equal(await studio.locator('[data-private-view-invite-label]').isVisible(),false,'claimed link prompt is removed');
  assert.equal(await newViewer.locator('[data-beta-room] canvas,[data-beta-room] iframe,[data-beta-room] audio,[data-beta-room] video, [data-beta-room] [data-beta-grant]').count(),0,'viewer never mounts the game, audio, or inputs');
  const decoded=await newViewer.getByRole('img',{name:'Shared disposable game picture'}).evaluate(async img=>{
    await img.decode();const canvas=document.createElement('canvas');canvas.width=64;canvas.height=36;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,64,36);
    return {width:img.naturalWidth,variation:new Set(ctx.getImageData(0,0,64,36).data).size};
  });
  assert.equal(decoded.width,320);assert.ok(decoded.variation>8,'decoded frame contains actual scene pixels');
  const duplicate=await open('viewer',new URL(invite).pathname+new URL(invite).hash);
  await duplicate.getByText(/Invitation unavailable/).waitFor();
  await studio.getByRole('button',{name:'Stop Private Share'}).click();
  await newViewer.getByText('Private share ended or is unavailable.',{exact:true}).waitFor();
  assert.equal(await newViewer.getByRole('img',{name:'Shared disposable game picture'}).isVisible(),false);
  const secondInvite=await offerLink();
  const secondViewer=await open('viewer',new URL(secondInvite).pathname+new URL(secondInvite).hash);
  await secondViewer.getByText('Viewing · game picture only.',{exact:true}).waitFor();
  await studio.getByRole('button',{name:'End test session'}).click();
  await secondViewer.getByText('Private share ended or is unavailable.',{exact:true}).waitFor();
  assert.equal(await secondViewer.getByRole('img',{name:'Shared disposable game picture'}).isVisible(),false);
  assert.equal(await studio.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'private-picture-sentinel');
  console.log('PASS: real disposable Shared Test Room sent private game picture to a separate loopback browser account session; opt-in/default, same-session denial, one-use, Stop, room End, nonblank image and regular-save isolation verified.');
} finally { await browser.close(); await new Promise(resolve=>http.close(resolve)); }
