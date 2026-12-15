import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4173/game-studio/index.html?android-reconnect-test=1';
const dir=process.env.TGG_EVIDENCE_DIR;
async function capture(name){
  const png=execFileSync('adb',['-s','emulator-5554','exec-out','screencap','-p'],{timeout:10000,maxBuffer:10*1024*1024});
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a','capture is an Android PNG');
  await writeFile(dir+'/'+name+'.png',png);
}
const b=await chromium.connectOverCDP('http://127.0.0.1:9223');
try {
  const ctx=b.contexts()[0];
  const page=ctx.pages().find(x=>x.url()===url);
  assert.ok(page,'existing native Android Chrome tab');
  const ua=await page.evaluate(()=>navigator.userAgent);
  assert.match(ua,/Android/);
  const events=()=>page.evaluate(()=>window.__tggReconnectEvidence);
  await page.evaluate(()=>{
    localStorage.setItem('tgg-world:saves:v1','emulator-only-sentinel');
    const state=window.__tggReconnectEvidence={input:0,scenes:0,lastArmed:null};
    window.addEventListener('message',e=>{
      if(e.origin!==location.origin || e.source!==document.querySelector('iframe[title="TGG World beta gameplay"]')?.contentWindow || e.data?.scope!=='tgg-beta-room-v1')return;
      if(e.data.kind==='input')state.input++;
      if(e.data.kind==='scene'){state.scenes++;state.lastArmed=e.data.armed;}
    });
  });
  await page.getByRole('button',{name:'Open disposable game'}).click();
  const game=page.frameLocator('iframe[title="TGG World beta gameplay"]');
  const click=name=>game.getByRole('button',{name}).first().evaluate(x=>x.click());
  await click(/^start a new life/i);
  await game.getByLabel('Character name').fill('Reconnect Emulator QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x=>x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({hasText:'Music Producer'}).evaluate(x=>x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x=>x.click());
  await game.locator('body').evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-corridor');
    s.debugEnterVehicle('driver');
  });
  const frame=await (await page.locator('iframe').elementHandle()).contentFrame();
  await frame.waitForFunction(()=>window.__TGG_WORLD__?.session?.betaParkedForUpdate());
  assert.equal(await frame.evaluate(()=>window.__TGG_WORLD__.session.worldPosition().mode),'vehicle');
  const touch=async loc=>{await loc.scrollIntoViewIfNeeded();const r=await loc.boundingBox();assert.ok(r);const cdp=await ctx.newCDPSession(page);try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}finally{await cdp.detach()}};
  const auto=page.getByRole('checkbox',{name:'Auto-approve game control for this room'});
  const drive=page.getByRole('button',{name:'Drive straight',exact:true});
  await touch(auto);
  await page.getByText(/^Handoff active · scene-corridor · vehicle/).waitFor();
  await touch(drive);
  await page.waitForFunction(()=>window.__tggReconnectEvidence.input>0);
  await touch(page.getByRole('button',{name:'Brake',exact:true}));
  await frame.waitForFunction(()=>window.__TGG_WORLD__?.session?.betaParkedForUpdate());
  const input=(await events()).input;
  await touch(page.getByRole('button',{name:'Pause game feed',exact:true}));
  await page.getByText(/^Driving controls off/).waitFor();
  assert.equal(await drive.isDisabled(),true);
  console.log('Android checkpoint: stale feed disabled the driving controls.');
  await capture('01-controls-off');
  await touch(page.getByRole('button',{name:'Take back controls',exact:true}));
  await page.getByText(/Take Back confirmed/).waitFor();
  assert.equal(await auto.isChecked(),false);
  console.log('Android checkpoint: Take Back cleared auto-approval.');
  await capture('02-take-back');
  await touch(page.getByRole('button',{name:'Resume game feed',exact:true}));
  await page.getByText('Feed returned. Driving handoff stayed off.',{exact:true}).waitFor();
  const restored=await events();
  await page.waitForFunction(count=>window.__tggReconnectEvidence.scenes>=count+3,restored.scenes);
  const end=await events();
  assert.equal(end.lastArmed,false);
  assert.equal(end.input,input,'no input replays after the feed returns');
  assert.equal(await drive.isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'emulator-only-sentinel');
  console.log('Android checkpoint: fresh updates did not replay driving input.');
  await capture('03-resumed-controls-remain-off');
  await writeFile(dir+'/receipt.json',JSON.stringify({platform:'Android emulator',nativeChrome:true,physicalAndroid:false,ua,stagedVehicle:true,inputBeforePause:input,inputAfterResume:end.input,liveSaveSentinelUnchanged:true},null,2));
  console.log('PASS: native Android Chrome emulator revoked the parked vehicle handoff, Take Back survived reconnect with no replay, and the save sentinel stayed untouched.');
} finally {await b.close()}
