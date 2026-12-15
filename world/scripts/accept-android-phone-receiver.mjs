import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import { createTggServer } from '../server/lib/tgg-server.mjs';
import { createStudioConnector } from '../server/lib/studio-connector.mjs';
import { deployZip } from '../server/lib/deploy-zip.mjs';
import { createControllerPadClient } from '../src/world/game/private-controller-client.mjs';

const exec=promisify(execFile);
const origin='http://127.0.0.1:4173';
const host='127.0.0.1:4173';
const claim='/__tgg/connector/claim';
const api='/__tgg/controller/';
const url=origin+'/apps/studio/game-studio/index.html#shared-test-room';
const step = name => console.log('ANDROID_RECEIVER_CHECKPOINT '+name);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const dir=await mkdtemp(join(tmpdir(),'tgg-android-receiver-'));
const proof={androidChrome:false,physicalDevice:false,started:Date.now(),fixtureSetup:true};
const connector=createStudioConnector({origin});
let server, browser, frame;
const responses=[];
let phase='server setup';
try {
  server=await createTggServer({dataDir:dir,port:4173,host:'127.0.0.1',appHost:host,appOrigin:origin,
    controlHost:'localhost:4173',controlOrigin:'http://localhost:4173',
    adminToken:randomBytes(24).toString('hex'),studioConnector:connector});
  await server.deploy.createApp({id:'studio',name:'Disposable Android receiver QA'});
  await deployZip({deploy:server.deploy,storage:server.storage,dataDir:dir,appId:'studio',
    archive:await readFile(process.env.RUNNER_TEMP+'/tgg-android-receiver-dist.zip'),version:'receiver-qa'});
  const call=(path,data,cookie)=>fetch(origin+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/json',...(cookie?{cookie}:{})},
    body:JSON.stringify(data)});
  assert.equal((await call(api+'start',{})).status,401,'anonymous relay must be denied');
  phase='native Chrome boot';
  await exec('python3',[process.env.RUNNER_TEMP+'/open-receiver-chrome.py',url,dir],{timeout:105000});
  browser=await chromium.connectOverCDP('http://127.0.0.1:9223');
  const context=browser.contexts()[0];
  const page=context.pages().find(p=>p.url()===url);
  assert.ok(page,'native Android Chrome tab not found');
  page.setDefaultTimeout(50000);
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path===claim||path.startsWith(api))responses.push([path,response.status()]);
  });
  assert.match(await page.evaluate(()=>navigator.userAgent),/Android/);
  assert.equal(await page.evaluate(()=>window.isSecureContext),true);
  proof.androidChrome=true;
  step('native Android Chrome reached runner loopback Studio; anonymous relay denied');

  phase='create disposable game';
  const touch=async loc=>{
    await loc.scrollIntoViewIfNeeded();
    const rect=await loc.boundingBox();
    if(!rect)throw Error('Visible Android touch target unavailable');
    const cdp=await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally {await cdp.detach();}
  };
  await page.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','android-receiver-sentinel'));
  await page.getByRole('button',{name:'Open disposable game'}).click();
  const selector='iframe[title="TGG World beta gameplay"]';
  const game=page.frameLocator(selector);
  const click=name=>game.getByRole('button',{name}).first().evaluate(x=>x.click());
  await click(/^start a new life/i);
  await game.getByLabel('Character name').fill('Android Receiver QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x=>x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({hasText:'Music Producer'}).evaluate(x=>x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x=>x.click());
  frame=await (await page.locator(selector).elementHandle()).contentFrame();
  await frame.waitForFunction(()=>window.__TGG_WORLD__?.session?.betaReadout().scene==='scene-family-home');
  // Setup only: wake Jordan through the actual game action, with no pose or input overrides.
  await frame.evaluate(()=>window.__TGG_WORLD__.session.tapInteract());
  await frame.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.entry?.movingDay?.done?.includes('wake'));

  phase='explicit consent and scoped claims';
  await touch(page.getByRole('button',{name:'Hand over game controls',exact:true}));
  await page.getByText(/^Handoff active · scene-family-home · foot/).waitFor();
  const phone=game.getByRole('region',{name:'TGG Phone Remote'});
  const start=phone.getByRole('button',{name:'Allow private TGG game control'});
  const stop=phone.getByRole('button',{name:'Stop phone remote'});
  assert.equal(await stop.isDisabled(),true,'parent grant alone cannot activate phone receiver');
  const invitation=connector.issuePair();
  // Only runner-local one-use claims. No URL fields, owner auth, printed codes or stored logs.
  assert.equal(await page.evaluate(async code=>{
    const r=await fetch('/__tgg/connector/claim',{method:'POST',credentials:'same-origin',
      headers:{'content-type':'application/json'},body:JSON.stringify({code,role:'host'})});
    return r.status;
  },invitation.host),200,'Android browser host claim denied');
  const padClaim=await call(claim,{code:invitation.pad,role:'pad'});
  assert.equal(padClaim.status,200);
  const c=padClaim.headers.get('set-cookie');
  assert.ok(c,'missing scoped pad cookie');
  const padCookie=c.split(';',1)[0];
  assert.equal((await call(api+'start',{},padCookie)).status,401,'pad role cannot arm host');
  await frame.waitForFunction(()=>document.visibilityState==='visible'&&!document.querySelector('dialog[open]'));
  await start.evaluate(button=>{
    const samples=window.__tggAndroidReceiverProbe=[];
    const target=e=>e.target===button||button.contains(e.target);
    for(const type of ['pointerdown','pointerup','click']) document.addEventListener(type,e=>{
      if(samples.length<12)samples.push({type,receiver:target(e),trusted:e.isTrusted,disabled:button.disabled});
    },true);
  });
  // Ask Chromium to verify the inner-frame target actually receives input first.
  await start.click({trial:true,timeout:12000});
  await touch(start);
  await delay(550);
  const clicked=()=>frame.evaluate(()=>window.__tggAndroidReceiverProbe.some(e=>e.type==='click'&&e.receiver&&e.trusted));
  proof.phoneConsentInput='native Android touch';
  if(!await clicked() && await start.isEnabled()){
    // Native Android Chrome is still the actual receiver. Report a trusted browser
    // pointer separately if the emulator's CDP touch did not enter the iframe.
    proof.phoneConsentInput='trusted browser pointer on native Android Chrome (touch did not hit)';
    await start.click({timeout:12000});
  }
  assert.ok(await clicked(),'Android receiver did not observe a trusted consent click');
  const prompt=phone.locator('[role="status"]');
  await prompt.evaluate(x=>new Promise((resolve,reject)=>{
    const ready=()=>x.textContent.startsWith('Private pairing code:');
    if(ready())return resolve();
    const observer=new MutationObserver(()=>{if(ready()){observer.disconnect();clearTimeout(timer);resolve();}});
    const timer=setTimeout(()=>{observer.disconnect();reject(Error('Phone consent did not open private pairing'));},10000);
    observer.observe(x,{childList:true,subtree:true,characterData:true});
  }));
  const code=await prompt.evaluate(x=>x.textContent.match(/[a-f0-9]{20}/)?.[0]);
  assert.ok(code,'no game pairing code after phone consent');
  let pairId=null;
  const pad=createControllerPadClient({fetchImpl:async(path,opts)=>{
    const response=await call(path,JSON.parse(opts.body),padCookie);
    if(path===api+'join'&&response.ok)pairId=(await response.clone().json()).pairId;
    return response;
  }});
  await pad.join(code);
  await prompt.filter({hasText:'Private game control active'}).waitFor();
  step('separate host/pad, explicit parent grant and real Android touch consent required');

  phase='observed game motion';
  const pose=()=>frame.evaluate(()=>{
    const {scene,mode,player}=window.__TGG_WORLD__.session.debugPose();
    return {scene,mode,x:player.x,z:player.z};
  });
  const displacement=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const before=await pose();
  assert.equal(before.scene,'scene-family-home');assert.equal(before.mode,'foot');
  const moveAt=Date.now();
  let moved=false;
  for(const direction of ['east','north','west','south']){
    for(let i=0;i<5;i++){
      assert.equal(await pad.send(direction),true);
      await delay(110);
      if(displacement(before,await pose())>=0.12){moved=true;break;}
    }
    if(moved)break;
  }
  const afterMotion=await pose();
  assert.ok(moved,'no displacement observed from authorized game-only direction packets');
  assert.equal(afterMotion.scene,before.scene);
  assert.equal(afterMotion.mode,before.mode);
  proof.motionDistance=Number(displacement(before,afterMotion).toFixed(3));
  proof.sendToObservedMs=Date.now()-moveAt;
  step('trackable foot displacement inside the same disposable in-game room');

  phase='Stop and old-session rejection';
  const stopAt=Date.now();
  await stop.click({trial:true,timeout:12000});
  await touch(stop);
  await delay(350);
  proof.phoneStopInput='native Android touch';
  if(!await stop.isDisabled()){
    proof.phoneStopInput='trusted browser pointer on native Android Chrome (touch did not hit)';
    await stop.click({timeout:12000});
  }
  await prompt.filter({hasText:'Off · game only'}).waitFor();
  assert.equal(await stop.isDisabled(),true);
  proof.stopUiMs=Date.now()-stopAt;
  let denied=false;
  for(let i=0;i<15;i++){
    const result=await call(api+'input',{pairId,seq:100+i,direction:'east',interact:false},padCookie);
    if(result.status>=400){denied=true;break;}
    await delay(60);
  }
  assert.ok(denied,'post-Stop sender still allowed');
  assert.ok((await call(api+'join',{code},padCookie)).status>=400,'consumed code accepted after Stop');
  await delay(600);
  const settled=await pose();
  await delay(900);
  assert.ok(displacement(settled,await pose())<=0.05,'input replay or motion after Stop');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'android-receiver-sentinel');
  Object.assign(proof,{stopNeutral:true,oldPairDenied:true,replayMotion:false,saveSentinelPreserved:true,elapsedMs:Date.now()-proof.started});
  step('phone Stop took back control, denied old session and code, remained neutral, preserved real-save sentinel');
  console.log('ANDROID_RECEIVER_RECEIPT '+JSON.stringify(proof));
} catch (error) {
  // Avoid printing transient pair credentials from page-level selector stacks.
  console.error('ANDROID_RECEIVER_BLOCKED '+phase+' :: '+String(error?.message??error).replace(/[a-f0-9]{20,}/g,'[redacted]').split('\n')[0]);
  if(frame) console.error('ANDROID_RECEIVER_DIAGNOSTICS '+JSON.stringify(await frame.evaluate(()=>({
    events:window.__tggAndroidReceiverProbe??[],
    visible:document.visibilityState==='visible', dialogOpen:!!document.querySelector('dialog[open]'),
    mode:window.__TGG_WORLD__?.session?.betaReadout().mode,
    phoneStatus:(document.querySelector('[aria-label="TGG Phone Remote"] [role="status"]')?.textContent??'').split(':',1)[0],
  })).catch(()=>null)));
  console.error('ANDROID_RECEIVER_SCOPED_HTTP '+JSON.stringify(responses.slice(-16)));
  process.exitCode=1;
} finally {
  connector.revoke();
  if(browser) await browser.close().catch(()=>{});
  await server?.close();
  await rm(dir,{recursive:true,force:true});
}
