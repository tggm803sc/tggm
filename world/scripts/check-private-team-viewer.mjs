import assert from 'node:assert/strict';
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
let now=1_000_000;
let handler;
const http = createServer(async (req,res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (await handler(req,res,path)) return;
  if (path !== '/owner' && path !== '/watch') {res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','referrer-policy':'no-referrer','cache-control':'no-store'})
    .end(path==='/owner'?ownerPage:watchPage);
});
await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve);});
const origin='http://127.0.0.1:'+http.address().port;
handler=createPrivateTeamViewer({ appOrigin:origin, now:()=>now, authenticate(req) {
  const id = /^fixture=(host|viewer|stranger)$/.exec(req.headers.cookie ?? '')?.[1];
  if (!id) return null;
  return {
    subject:id==='stranger'?'different-account':'fixture-owner', sessionId:id, privateIngress:true, active:true, revoked:false,
    expiresAt:1_100_000, scopes:[id==='host'?'team-view:host':'team-view:watch'],
  };
}});
const browser=await chromium.launch({args:['--no-sandbox']});
try {
  async function open(role, path) {
    const context=await browser.newContext();
    if (role) await context.addCookies([{name:'fixture',value:role,url:origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await context.newPage();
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
} finally { await browser.close(); await new Promise(resolve=>http.close(resolve)); }
