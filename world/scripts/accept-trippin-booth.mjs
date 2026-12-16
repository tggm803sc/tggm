import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [source,out]=process.argv.slice(2);
assert.match(source??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
await mkdir(out,{recursive:true});
const base=new URL(source);
base.searchParams.set('music-prototype','trippin-booth-check');
const key='tgg-world:qa:trippin-booth-check:saves:v1';
const normal='tgg-world:saves:v1',old='tgg-world:qa:digital-mindset:saves:v1';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:650,height:500},hasTouch:true,isMobile:true,serviceWorkers:'block'});
page.setDefaultTimeout(60000);
const cdp=await page.context().newCDPSession(page);
const receipts={},errors=[],media=[];
const tap=x=>page.getByRole('button',{name:x,exact:typeof x==='string'}).first().tap();
const wait=(f,a)=>page.waitForFunction(f,a,{timeout:60000});
const snapshot=()=>page.evaluate(({key,normal,old})=>{
  const game=window.__TGG_WORLD__,slot=JSON.parse(localStorage.getItem(key))?.slots?.[0];
  return {id:slot?.profile?.id,cash:slot?.profile?.cash,room:game?.session?.digitalMindsetContext(),
    pos:game?.session?.debugPose(),checkpoint:slot?.world?.position,
    run:slot?.world?.musicMissions?.['trippin-booth-check'],
    otherMusic:slot?.world?.musicMissions?.['digital-mindset']??null,
    trackCount:slot?.world?.music?.tracks?.length??0,
    normalUnchanged:localStorage.getItem(normal)==='test-normal-sentinel',
    mindsetUnchanged:localStorage.getItem(old)==='test-mindset-sentinel'};
},{key,normal,old});
const keep=async name=>{
  const value=await snapshot();
  receipts[name]=value;
  console.log('BOOTH_STEP',name,JSON.stringify(value));
  await writeFile(join(out,'browser-receipt.json'),JSON.stringify({receipts,errors,media},null,2));
  return value;
};
let active=false;
const stick=async(x=0,y=0)=>{
  if(!x&&!y){if(active)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;return;}
  const r=await page.locator('.w-stick').boundingBox();assert.ok(r);
  await cdp.send('Input.dispatchTouchEvent',{type:active?'touchMove':'touchStart',
    touchPoints:[{id:1,x:r.x+r.width/2+x*r.width*.42,y:r.y+r.height/2+y*r.width*.42}]});
  active=true;
};
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(/\.(?:mp3|wav|ogg|aac|m4a)$/i.test(u.pathname)||r.request().resourceType()==='media'){media.push(u.pathname);return r.abort();}
    return u.origin===base.origin?r.continue():r.abort();
  });
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await page.evaluate(([normal,old])=>{
    localStorage.setItem(normal,'test-normal-sentinel');localStorage.setItem(old,'test-mindset-sentinel');
  },[normal,old]);
  await tap(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Booth QA');
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').first().tap();
  await tap(/^continue$/i);
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
  await tap(/^continue$/i);
  await tap(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
  await wait(()=>window.__TGG_WORLD__?.session?.digitalMindsetContext().inChester);
  await tap('Maya’s call · Trippin’');
  assert.ok(await page.getByText(/booth feed is down/).isVisible());
  await tap('Accept booth call');
  await tap('Close');
  const accepted=await keep('accepted-in-Chester');
  assert.deepEqual(accepted.run,{step:'travel',cues:[]});
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyDisplayProfile('mobile-low',{silent:true});
    s.enterScene('scene-district',{spawn:{x:-124,z:-115,heading:0}});
    s.debugSetHour(20);
  });
  await wait(()=>/enter Studio 808 · Trippin’ booth check/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await page.locator('.w-touch-btn.interact').tap();
  await wait(()=>window.__TGG_WORLD__.session.digitalMindsetContext().insideStudio);
  const door=await keep('normal-front-door');
  assert.equal(door.room.atDesk,false);
  try {
    const timeout=Date.now()+55000;
    while(Date.now()<timeout){
      const p=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;
        return {body:s.debugPose().player,atDesk:s.digitalMindsetContext().atDesk};});
      if(p.atDesk)break;
      const x=-p.body.x,z=-4.04-p.body.z,d=Math.hypot(x,z);
      const h=p.body.yaw+p.body.orbitYaw,k=Math.min(.60,Math.max(.20,d*.8));
      await stick((-x*Math.cos(h)+z*Math.sin(h))*k/d,-(x*Math.sin(h)+z*Math.cos(h))*k/d);
      await page.waitForTimeout(64);
    }
  }finally{await stick();}
  const desk=await keep('native-walk-to-desk');
  assert.equal(desk.room.atDesk,true);
  assert.ok(door.pos.player.z-desk.pos.player.z>8);
  await tap('Trippin’ · Open booth desk');
  await tap('Start booth check');
  await tap('Call the booth ready');
  await page.getByRole('status').filter({hasText:/next cue: check the input/i}).waitFor();
  await tap('Open room speakers');
  await page.getByRole('status').filter({hasText:/keep the room speakers off/i}).waitFor();
  assert.deepEqual((await keep('blocked-unsafe-and-out-of-order')).run,{step:'check',cues:[]});
  await tap('Check the input');
  assert.deepEqual((await keep('input-checked')).run,{step:'check',cues:['input']});
  await tap('Send to headphones');
  await tap('Call the booth ready');
  await page.getByText(/review: three checks clear/i).waitFor();
  await page.screenshot({path:join(out,'booth-review.png')});
  await tap('File run sheet');
  await page.getByText('Run sheet filed',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'File run sheet',exact:true}).count(),0);
  const filed=await keep('filed-once');
  assert.deepEqual(filed.run,{step:'complete',cues:['input','headphones','ready']});
  assert.equal(filed.cash,accepted.cash);assert.equal(filed.trackCount,0);
  assert.equal(filed.otherMusic,null);assert.ok(filed.normalUnchanged&&filed.mindsetUnchanged);
  await page.reload({waitUntil:'domcontentloaded'});
  await tap(/^continue\b/i);await wait(()=>Boolean(window.__TGG_WORLD__?.session));
  await tap('Trippin’ · Run sheet filed');
  await page.getByText('Run sheet filed',{exact:true}).waitFor();
  await page.getByText(/quiet room and a clean handoff/i).waitFor();
  const continued=await keep('real-continue');
  assert.deepEqual(continued.run,filed.run);assert.equal(continued.cash,accepted.cash);
  assert.equal(continued.id,filed.id);assert.ok(continued.normalUnchanged&&continued.mindsetUnchanged);
  assert.deepEqual(errors,[]);assert.deepEqual(media,[]);
  await page.screenshot({path:join(out,'booth-continue.png')});
  console.log('PASS_TRIPPIN_BOOTH_CHECK_DISPOSABLE_REAL_GAME');
} catch(e) {
  await keep('failed').catch(()=>{});await page.screenshot({path:join(out,'booth-failed.png')}).catch(()=>{});throw e;
} finally {await browser.close();}
