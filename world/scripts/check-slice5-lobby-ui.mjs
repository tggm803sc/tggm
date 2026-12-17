// Browser-level lobby verification using the shipped panel module and real Vite
// relay. A lightweight on-foot fixture keeps the isolated CPU/browser test fast;
// run check-private-coop.mjs separately for rendered game and actual careers.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cacheDir=await mkdtemp(join(tmpdir(),'slice5-lobby-ui-'));
process.env.TGG_COOP='1';
const server=await createServer({cacheDir,server:{host:'127.0.0.1',port:0,hmr:false}});
await server.listen();
const origin = 'http://127.0.0.1:'+server.httpServer.address().port;
const fixture = origin+'/slice5-lobby-fixture.html';
const browser = await chromium.launch({
  executablePath:process.env.TGG_CHROMIUM,
  args:['--no-sandbox'],
});
const makePage = () => browser.newPage({viewport:{width:390,height:844}});
const roomPanel = page => page.locator('.w-coop-panel');
const button = (page, name) => roomPanel(page).getByRole('button',{name,exact:true});
const boot = async (page, alias) => {
  await page.route(fixture,route=>route.fulfill({contentType:'text/html',body:`
    <!doctype html><style>body{background:#111;color:white}</style>
    <main></main>
    <script type="module">
      import { mountCoopPanel } from '/src/world/game/coop-session.js';
      window.audioNotes=0;
      const realOsc=AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator=function () { window.audioNotes++; return realOsc.call(this); };
      window.peerPoses=[];
      localStorage.setItem('tgg-fake-career', ${JSON.stringify(alias)});
      mountCoopPanel(document.querySelector('main'),{
        coopPose:()=>({scene:'scene-venue-studio-808',x:1,y:2,z:3,heading:0,speed:0,onFoot:true}),
        coopGuests:peers=>window.peerPoses=peers,
      });
    </script>`}));
  page.on('pageerror',error=>console.error('Slice 5 panel:',error.message));
  await page.goto(fixture);
  await roomPanel(page).locator('summary').click();
  await roomPanel(page).getByRole('textbox',{name:'Room nickname (optional)'}).fill(alias);
};
try {
  const [a,b] = await Promise.all([makePage(),makePage()]);
  await Promise.all([boot(a,'Host'),boot(b,'Guest')]);
  await roomPanel(a).getByLabel('Room type').selectOption('jam');
  await roomPanel(a).getByLabel('Room seats').selectOption('2');
  await button(a,'Create room').click();
  await a.waitForFunction(()=>document.querySelector('[data-room-code]').value.length===32);
  const invite=await roomPanel(a).getByLabel('Invite code').inputValue();
  await roomPanel(b).getByLabel('Invite code').fill(invite);
  await button(b,'Join room').click();
  for (const page of [a,b]) {
    await roomPanel(page).getByText('In room · 2 / 2',{exact:true}).waitFor();
    await page.waitForFunction(()=>window.peerPoses.length===1);
    assert.equal(await button(page,'Enable jam sound').getAttribute('aria-pressed'),'false');
  }
  await button(a,'Low pad').click();
  await roomPanel(b).getByText('Host: Low pad',{exact:true}).waitFor();
  assert.equal(await b.evaluate(()=>window.audioNotes),0);
  await button(b,'Enable jam sound').click();
  await button(b,'Mute jam sound').waitFor();
  await button(a,'High pad').click();
  // Wait for the first pad's rate window if the browser is fast enough to hit it.
  if (!await b.waitForFunction(()=>window.audioNotes===1,null,{timeout:1000}).then(()=>true,()=>false)) {
    await button(a,'High pad').click();
    await b.waitForFunction(()=>window.audioNotes===1);
  }
  await button(b,'Mute Host').click();
  await button(b,'Unmute Host').waitFor();
  await button(a,'Mid pad').click();
  await b.waitForTimeout(800);
  assert.equal(await b.evaluate(()=>window.audioNotes),1);
  await button(b,'Block Host').click();
  await button(b,'Unblock Host').waitFor();
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.peerPoses.length===0)));
  await button(b,'Unblock Host').click();
  await b.waitForFunction(()=>window.peerPoses.length===1);
  await button(a,'Start show round').click();
  await roomPanel(a).getByText('Round settled by the room server.',{exact:true}).waitFor();
  const resume=b.waitForResponse(response=>response.url().endsWith('/__tgg/coop/resume'));
  await b.route('**/__tgg/coop/pulse',route=>route.abort('internetdisconnected'),{times:1});
  assert.ok((await resume).ok(),'real interrupted room poll resumes with new credentials');
  await b.waitForFunction(()=>document.querySelector('.w-coop-panel output')?.textContent==='In room · 2 / 2');
  assert.equal(await b.evaluate(()=>localStorage.getItem('tgg-fake-career')),'Guest');
  assert.equal(await a.evaluate(()=>localStorage.getItem('tgg-fake-career')),'Host');
  await button(b,'Leave room').click();
  await roomPanel(a).getByText('In room · 1 / 2',{exact:true}).waitFor();
  console.log('SLICE5_LOBBY_UI_PASS: separate browser storage, 2-seat jam, explicit pad sound, room mute/block, server settlement, resume and leave');
} finally {
  await browser.close();
  await server.close();
  await rm(cacheDir,{recursive:true,force:true});
}
