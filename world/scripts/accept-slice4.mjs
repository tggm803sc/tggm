import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:43674/world.html');
assert.equal(url.hostname, '127.0.0.1', 'Use isolated localhost only');
assert.equal(url.protocol, 'http:');
const browser = await chromium.launch({ chromiumSandbox:true, args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport:{width:1024,height:680},serviceWorkers:'block' });
  await context.route('**/*', r => {
    const target = new URL(r.request().url());
    return target.origin === url.origin || ['blob:','data:'].includes(target.protocol) ? r.continue() : r.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => console.error(error.message));
  page.setDefaultTimeout(40000);
  const click = name=>page.getByRole('button',{name}).first().click();
  const stage=(scene,x,z,heading)=>page.evaluate(({scene,x,z,heading})=>{
    const {session}=window.__TGG_WORLD__;
    session.enterScene(scene,{spawn:{x,z,heading}});
    session.debugSetHour(12);
  },{scene,x,z,heading});
  async function settleLoad() {
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.save?.profile,null,{timeout:90000});
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  }
  async function approach(scene, x, z, heading, targetX, targetZ, prompt, dialogName) {
    await stage(scene,x,z,heading);
    // Start on the sidewalk, outside interaction range; use game's own walk.
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({prompt,targetX,targetZ})=>{
        const actor=window.__TGG_WORLD__.session.debugPose().player;
        return Math.hypot(actor.x-targetX,actor.z-targetZ)<1.12 && document.querySelector('.w-prompt-label')?.textContent.includes(prompt);
      },{prompt,targetX,targetZ},{timeout:30000,polling:75});
    } finally { await page.keyboard.up('w'); }
    console.log('Walked into ' + dialogName + ' approach', await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player));
    await page.keyboard.press('e',{delay:100});
    const dialog=page.getByRole('dialog',{name:dialogName});
    await dialog.waitFor();
    return dialog;
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','fake-regular-career'));
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Streetball Disposable');
  await click(/^continue$/i);
  await page.locator('.w-card-choice').first().click();
  await click(/^continue$/i); await click(/^continue$/i);
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await click(/^continue$/i); await click(/^start career$/i);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().press('Enter');
  await settleLoad();
  console.log('New Life booted in isolated Chromium');

  const chester = await approach('scene-neighborhood',54,17.9,0,54,25.2,'Play Chester Park Pickup','Chester Park Pickup');
  await page.evaluate(()=>{
    const real=crypto.getRandomValues;
    crypto.getRandomValues=function once(values){crypto.getRandomValues=real;values[0]=2027;return values;};
  });
  await chester.getByRole('button',{name:'Play 1v1'}).click();
  await chester.locator('[data-actor="jordan"]').waitFor();
  assert.equal(await chester.locator('[data-actor]').count(),2);
  console.log('Chester 1v1 tipoff');

  // Run a deterministic player input strategy against the rendered positions.
  // Only DOM keyboard input is sent; no score, wallet or save is patched.
  await page.evaluate(()=>{
    const dialog=document.querySelector('.s4-court');
    const board=dialog.querySelector('[data-streetball-board]');
    const keys=new Set();
    const press=(k,on)=>{
      if(keys.has(k)===on)return;
      if(on)keys.add(k);else keys.delete(k);
      board.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k,bubbles:true,cancelable:true}));
    };
    function play(){
      if(!dialog.isConnected || dialog.querySelector('[data-streetball-status]').textContent.includes('Match saved')) {
        for(const key of [...keys])press(key,false);
        return;
      }
      const player=board.querySelector('[data-actor=jordan]')?.dataset;
      const defender=board.querySelector('[data-team=away]')?.dataset;
      const mine=board.dataset.ballOwner==='jordan' && board.dataset.possession==='home';
      const x=Number(player?.x),z=Number(player?.z);
      const dx=5.8-x,dz=-10-z;
      const meter=dialog.querySelector('progress');
      const onTarget=Math.abs(dx)<.32 && Math.abs(dz)<.32;
      press('ArrowDown',mine && dx>.25);
      press('ArrowUp',mine && dx<-.25);
      press('ArrowLeft',mine && dz<-.25);
      press('ArrowRight',mine && dz>.25);
      press('j',mine && Number(board.dataset.dribbleCooldown)<=0 &&
        Math.hypot(x-Number(defender?.x),z-Number(defender?.z))<2.22);
      if (meter.value>=.66) press(' ',false);
      else if(mine && (onTarget || keys.has(' '))) press(' ',true);
      else press(' ',false);
      requestAnimationFrame(play);
    }
    requestAnimationFrame(play);
  });
  await chester.getByText(/Match saved/).waitFor({timeout:170000});
  const first=await page.evaluate(()=>window.__TGG_WORLD__.save.world.streetball);
  assert.equal(first.games,1);
  assert.equal(first.settled.length,1);
  assert.ok(first.rep>=2,JSON.stringify(first));
  assert.ok(first.badges.includes('corner-specialist'),JSON.stringify(first));
  assert.ok(first.carryover.remainingSeconds>0);
  await chester.getByRole('button',{name:'Leave court'}).click();
  console.log('Chester walk-up and scored AI match passed; badge and carryover saved');

  const west=await approach('scene-district',-82.1,23,Math.PI/2,-79,23,'Play West End Pickup','West End Pickup');
  await west.getByRole('button',{name:'Play 3v3'}).click();
  await west.locator('[data-actor="jordan"]').waitFor();
  assert.equal(await west.locator('[data-actor]').count(),6);
  await page.keyboard.press('k');
  await west.getByText(/Pass underway|Pass to teammate|Pass intercepted|caught the pass|passes to|Ball swung|Good ball movement|Clean catch/i).waitFor({timeout:14000});
  await west.getByRole('button',{name:'Leave court'}).click();
  console.log('West End walk-up, six-player formation and team pass passed');

  const boutique=await approach('scene-district',-103,31.7,0,-103,34,'Enter TGG Boutique','TGG Boutique');
  await boutique.getByRole('button',{name:'Equip Chester Court Lows'}).click();
  await boutique.getByRole('button',{name:'Unequip Chester Court Lows'}).waitFor();
  await boutique.getByRole('button',{name:'Close',exact:true}).click();
  await page.reload({waitUntil:'domcontentloaded'});
  await click(/^continue(?:\s|$)/i);
  await settleLoad();
  const saved=await page.evaluate(()=>{
    const {save}=window.__TGG_WORLD__;
    return {stats:save.world.streetball,gear:save.world.streetballMerch,regular:localStorage.getItem('tgg-world:saves:v1')};
  });
  assert.equal(saved.stats.games,1,'Unfinished 3v3 did not settle');
  assert.deepEqual(saved.stats.badges,first.badges);
  assert.equal(saved.stats.rep,first.rep);
  assert.ok(new Set(saved.stats.badges).size===saved.stats.badges.length);
  assert.equal(saved.gear.equipped.sneakers,'chester-court-lows');
  assert.equal(saved.regular,'fake-regular-career');
  console.log(JSON.stringify({result:'PASS',checks:['New Life → Continue','Chester and West End walk approaches','1v1 scoring and earned badge','3v3 and pass','boutique gear, payout and badge persistence','regular save untouched']}));
} finally { await browser.close(); }
