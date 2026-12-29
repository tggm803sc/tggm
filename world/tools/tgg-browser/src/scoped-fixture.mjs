/** TGG Browser owner-operated disposable fixture workflow. Not a desktop or general browser controller. */
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PROFILE = 'tgg.browser.own-fixture.v1';
const ACTIONS = Object.freeze(['navigate','inspect','click','verify']);
const LIMIT = 30_000;
const deny=()=>new Error('Scoped browser fixture held');

// This is an explicit operator-launched QA fixture, not an AI-accessible grant API.
// All user/model-supplied selectors, URLs, data and arbitrary steps are excluded.
export function fixtureLease({ approved, clock=()=>performance.now() }={}) {
 if(approved!==true)throw deny();
 const started=clock();let position=0,active=true,reason='active';
 return Object.freeze({
  authorize(action){if(!active||clock()-started>=LIMIT||ACTIONS[position]!==action){if(clock()-started>=LIMIT){active=false;reason='expired';}throw deny();}position++;},
  check(){if(!active||clock()-started>=LIMIT){active=false;if(reason==='active')reason='expired';throw deny();}},
  takeBack(){active=false;reason='taken_back';},
  complete(){if(!active||position!==ACTIONS.length||clock()-started>=LIMIT)throw deny();active=false;reason='completed';},
  status(){return {state:reason,used:position,remaining:active?ACTIONS.length-position:0,expiresInMs:active?Math.max(0,Math.floor(LIMIT-(clock()-started))):0};},
 });
}
const html=`<!doctype html><meta charset="utf-8"><title>TGG Browser disposable fixture</title><h1 id="fixture-title">TGG Browser fixture</h1><button id="fixture-action">Review synthetic result</button><output id="fixture-status">Ready</output><script src="/fixture.js"></script>`;
const js=`const button=document.getElementById('fixture-action');button.addEventListener('click',()=>{if(button.disabled)return;button.disabled=true;document.getElementById('fixture-status').textContent='Verified';localStorage.setItem('tgg-browser-fixture-only','1');});`;
async function fixtureServer(){
 const requests=[];const server=createServer((req,res)=>{
  if(req.headers.host!==`127.0.0.1:${server.address().port}`||req.method!=='GET'||!['/fixture.html','/fixture.js'].includes(req.url)){res.writeHead(404).end();return;}
  requests.push(req.url);res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type',req.url==='/fixture.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8');res.end(req.url==='/fixture.html'?html:js);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {server,requests,origin:`http://127.0.0.1:${server.address().port}`};
}

export async function runScopedFixture({approved=false, takeBackSignal}={}) {
 if(approved!==true||takeBackSignal?.aborted)throw deny();
 const evidenceDir=await mkdtemp(join(tmpdir(),'tgg-scoped-browser-'));
 let engine,session,fixture,lease,timer,revoke;
 const runId=randomBytes(16).toString('hex'),started=Date.now();
 try{
  const {createEngine}=await import('./engine.mjs');
  fixture=await fixtureServer();
  // No owner storageState, credentials, browser profile, extension, or visible session.
  engine=await createEngine({evidenceDir,headless:true});
  session=await engine.session({name:'fixture',viewport:'desktop'});
  const exact=new Set([fixture.origin+'/fixture.html',fixture.origin+'/fixture.js']);
  let blocked=0;const steps=[];
  await session.context.route('**/*',route=>{
   const req=route.request();if(req.method()!=='GET'||!exact.has(req.url())){blocked++;return route.abort('blockedbyclient');}
   return route.continue();
  });
  lease=fixtureLease({approved});
  const close=()=>{void session.close();};
  revoke=()=>{lease.takeBack();close();};
  takeBackSignal?.addEventListener('abort',revoke,{once:true});
  if(takeBackSignal?.aborted){revoke();throw deny();}
  timer=setTimeout(()=>{close();},LIMIT);timer.unref?.();
  const act=async(id,work)=>{lease.authorize(id);if(takeBackSignal?.aborted)throw deny();const detail=await work();lease.check();steps.push({id,passed:true,detail});};
  await act('navigate',async()=>{const navigation=await session.goto(fixture.origin+'/fixture.html',{timeout:5000});if(navigation.status!==200||navigation.url!==fixture.origin+'/fixture.html')throw deny();return 'HTTP 200 exact synthetic fixture';});
  await act('inspect',async()=>{if(await session.page.locator('#fixture-title').textContent()!=='TGG Browser fixture'||await session.page.locator('#fixture-status').textContent()!=='Ready'||await session.evaluate(()=>localStorage.getItem('tgg-browser-fixture-only'))!==null)throw deny();return 'Exact own-page identity; fresh isolated storage';});
  await act('click',async()=>{await session.click('#fixture-action',{timeout:3000});return 'Known synthetic button only';});
  await act('verify',async()=>{if(await session.page.locator('#fixture-status').textContent()!=='Verified'||!await session.page.locator('#fixture-action').isDisabled()||await session.evaluate(()=>localStorage.getItem('tgg-browser-fixture-only'))!=='1'||session.page.url()!==fixture.origin+'/fixture.html')throw deny();return 'Synthetic result changed and button consumed';});
  const evidence=session.evidence();
  if(blocked||evidence.pageErrors.length||evidence.consoleErrors.length||evidence.failedRequests.length||evidence.badResponses.length||fixture.requests.length!==2||fixture.requests[0]!=='/fixture.html'||fixture.requests[1]!=='/fixture.js')throw deny();
  lease.complete();await session.close();
  return {schema:PROFILE,runId,state:'passed',started,completed:Date.now(),steps,lease:lease.status(),freshIsolatedContext:true,networkRequests:fixture.requests.length,blockedRequests:blocked,externalRequests:0,ownerFilesTouched:false,desktopInput:false,productionGame:false};
 }finally{
  clearTimeout(timer);takeBackSignal?.removeEventListener('abort',revoke);if(session)await session.close();if(engine)await engine.close();
  if(fixture)await new Promise(resolve=>{fixture.server.close(resolve);fixture.server.closeAllConnections?.();});
  await rm(evidenceDir,{recursive:true,force:true});
 }
}
