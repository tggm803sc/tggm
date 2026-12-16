/** Disposable Continue + licensed-avatar load: verify real seat and ACT door. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
const origin=new URL(url).origin;
const template=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
const key='tgg-world:saves:v1';
const testPose={x:11.24,z:2.55,heading:.12};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const receipt={};
async function check(seat,action){
  const label=action+'-'+seat;
  const fs=structuredClone(template),slot=fs.slots[0],w=slot.world;
  Object.assign(w.position,{sceneId:'scene-family-home',mode:'vehicle',seatId:seat,
    player:{...testPose,y:0},vehicle:{...testPose,id:'family-sedan'}});
  Object.assign(w.entry,{vehicleId:'family-sedan'});delete w.entry.starterGaragePending;
  w.garage.vehicles[0].id='family-sedan';w.garage.activeVehicleId='family-sedan';
  slot.settings.weatherFx=false;
  const page=await browser.newPage({viewport:{width:640,height:420},hasTouch:true,isMobile:true,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:JSON.stringify(fs)}]}]}});
  page.setDefaultTimeout(50000);
  const errors=[],held=[],snapshots={};
  receipt[label]={snapshots,held,errors};
  const release=()=>page.evaluate(()=>window.__q006ReleaseAvatar?.());
  const take=async name=>{
    const state=await page.evaluate(key=>{
      const s=window.__TGG_WORLD__.session;
      return {identity:s.playerIdentity.status,drive:s.debugDriveState(),foot:s.debugFoot(),doors:s.debugDoors(),
        position:s.worldPosition(), cash:JSON.parse(localStorage.getItem(key))?.slots?.[0]?.profile?.cash,
        colliders:JSON.stringify(s.debugColliders)};
    },key);
    snapshots[name]=state;
    await writeFile(join(out,'browser-receipt.json'),JSON.stringify(receipt,null,2));
    console.log('Q006_SEAT',label,name,JSON.stringify({identity:state.identity,drive:state.drive,
       x:state.foot.x,z:state.foot.z,cash:state.cash,doors:state.doors}));
    return state;
  };
  const egress=async (expected,liveSeat)=>{
    await page.waitForFunction(()=>/get out/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
    await page.evaluate(()=>{
      window.__q006SeatReads=[];
      const sample=()=>{
        const s=window.__TGG_WORLD__.session,d=s.debugDriveState();
        if(d.exiting||d.mode==='foot')window.__q006SeatReads.push({d,doors:s.debugDoors()});
        if(d.mode!=='foot')requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
    const reads=await page.evaluate(()=>window.__q006SeatReads);
    const swings=reads.filter(r=>r.d.exiting);
    assert.ok(swings.length,'capture the actual exit animation, not just endpoint');
    assert.ok(swings.every(r=>r.d.seat===liveSeat),'the live seat during ACT stays the intended seat');
    const active=[...new Set(swings.flatMap(r=>Object.keys(r.doors).filter(id=>r.doors[id].target===1)))];
    assert.deepEqual(active,[expected]);
    receipt[label].hinge={door:expected,max:Math.max(...swings.map(r=>r.doors[expected].open))};
    assert.ok(receipt[label].hinge.max>.05);
  };
  try{
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.__q006AvatarGate=new Promise(resolve=>{window.__q006ReleaseAvatar=resolve;});
      window.__q006AvatarReady=0;
    });
    await page.route('**/*',async r=>{
      const target=new URL(r.request().url());
      if(target.origin!==origin)return r.abort();
      if(target.pathname!=='/src/world/game/session.js')return r.continue();
      // Gate the loaded figure's delivery to session only. The real asset is
      // loaded normally and the release does not replace avatar or save logic.
      const response=await r.fetch(),body=await response.text();
      const marker='    request.then((figure) => {';
      const hook='    debugDriveState() {';
      assert.equal(body.split(marker).length,2);
      assert.equal(body.split(hook).length,2);
      return r.fulfill({response,body:body.replace(marker,
        '    request.then(async figure => { window.__q006AvatarReady++; await window.__q006AvatarGate; return figure; }).then((figure) => {'
      ).replace(hook,`
        debugQ006StagePendingTransition(nextSeat) {
          const started = exitVehicle();
          const door = seatExit?.door;
          // The real initial loading screen blocks frames. Step only the real
          // seat animation here to stage the concurrent fresh model handoff.
          for (let i=0; seatExit && i<60; i++) {
            updateVehicleDoors(vanMesh,1/60);
            advanceSeatTransition(1/60);
          }
          const exited = mode==='foot';
          if (exited && nextSeat) enterVehicle(nextSeat,{continuing:true});
          return {started,door,exited,mode,seat:playerSeatId};
        },
      `+hook)});
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue\b/i}).first().tap();
    await page.waitForFunction(seat=>{
      const s=window.__TGG_WORLD__?.session,d=s?.debugDriveState();
      return s?.debugState.sceneId==='scene-family-home'&&d.mode==='vehicle'&&d.seated&&d.seat===seat&&!d.entering;
    },seat);
    await page.waitForFunction(()=>window.__q006AvatarReady===1);
    held.push('licensed figure loaded; session callback gated');
    const prior=await take('continued-before-avatar');
    assert.equal(prior.identity,'loading');
    assert.equal(prior.position.seatId,seat);
    assert.equal(prior.drive.canDrive,seat==='driver');
    assert.deepEqual([prior.drive.x,prior.drive.z,prior.drive.speed],[testPose.x,testPose.z,0]);
    const activeSeat=action==='switch-before-avatar'?'passenger':seat;
    const expected=activeSeat==='passenger'?'front-right':'front-left';
    if(action!=='keep-seat'){
      const stage=await page.evaluate((nextSeat)=>window.__TGG_WORLD__.session.debugQ006StagePendingTransition(nextSeat),
        action==='switch-before-avatar'?'passenger':null);
      assert.deepEqual(stage,{started:true,door:seat==='passenger'?'front-right':'front-left',
        exited:true,mode:action==='switch-before-avatar'?'vehicle':'foot',
        seat:action==='switch-before-avatar'?'passenger':'driver'});
      receipt[label].pendingTransition=stage;
      const afterStage=await take('state-changed-while-avatar-pending');
      assert.equal(afterStage.identity,'loading');
    }
    await release();
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity.status==='licensed');
    const ready=await take('after-licensed-avatar');
    assert.ok(held.length,'the real loaded figure is gated before the session upgrade');
    assert.equal(ready.drive.mode,action==='exit-before-avatar'?'foot':'vehicle');
    if(action!=='exit-before-avatar'){
      assert.equal(ready.drive.seat,activeSeat);
      assert.equal(ready.position.seatId,activeSeat);
      assert.equal(ready.drive.canDrive,activeSeat==='driver');
      const groundedBefore=await page.evaluate(()=>window.__TGG_WORLD__.session.debugGroundAt(13.332,2.298));
      assert.ok(groundedBefore);
      await page.waitForFunction(()=>Object.values(window.__TGG_WORLD__.session.debugDoors()).every(d=>d.open===0&&d.target===0));
      await egress(expected,activeSeat);
    }
    await page.waitForFunction(()=>Object.values(window.__TGG_WORLD__.session.debugDoors()).every(d=>d.open===0&&d.target===0));
    const end=await take('after-exit-and-close');
    assert.equal(end.drive.mode,'foot');
    assert.ok(end.foot.grounded&&!end.foot.blocked);
    assert.equal(Math.sign(end.foot.x-testPose.x),activeSeat==='passenger'?1:-1);
    assert.ok(Math.abs(end.drive.x-testPose.x)<.005&&Math.abs(end.drive.z-testPose.z)<.005);
    assert.equal(end.cash,prior.cash);
    assert.equal(end.colliders,prior.colliders);
    assert.deepEqual(errors,[]);
    await page.screenshot({path:join(out,label+'.png')});
  }catch(e){
    if(await page.evaluate(()=>!!window.__TGG_WORLD__?.session).catch(()=>false)) await take('failure').catch(()=>{});
    await page.screenshot({path:join(out,label+'-failed.png')}).catch(()=>{});
    throw e;
  }finally{
    await release().catch(()=>{});await page.close();
  }
}
try{
  await check('passenger','keep-seat');
  await check('driver','keep-seat');
  await check('passenger','exit-before-avatar');
  await check('driver','switch-before-avatar');
  console.log('PASS_Q006_CONTINUE_SEAT_STAYS_CURRENT_THROUGH_LICENSED_RIG');
}finally{await browser.close();}
