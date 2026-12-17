import { CHESTER_HOUSE_SETBACK, familyToChester, chesterToFamily } from '../src/world/life/chester-property-layout.js';
import { FAMILY_DRIVEWAY } from '../src/world/game/family-driveway-link.js';
const homeZToStreet=z=>familyToChester({z}).z, streetZToHome=z=>chesterToFamily({z}).z;
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2]||'http://127.0.0.1:4299/world.html';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const out=process.argv[3]||'artifacts/chester-property-continuity';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await browser.newContext({viewport:{width:970,height:600},hasTouch:true,isMobile:true,
  storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:'tgg-world:saves:v1',value:'regular-save-sentinel'}]}]}});
const page=await ctx.newPage();
await page.emulateMedia({reducedMotion:'reduce'});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('crash',()=>errors.push('Chromium page crashed'));
page.on('console',line=>{if(line.type()==='error'||/THREE.WebGLProgram|shader error|VALIDATE_STATUS|WebGL.*context lost/i.test(line.text()))errors.push(line.text());});
const shot=async(name)=>{
  const png = await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert(png?.startsWith('data:image/png;base64,'),'Missing real renderer image');
  await writeFile(out+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
};
try{
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next(); await page.locator('.w-card-choice').first().click();
  await next();await next();await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose().scene==='scene-family-home');
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.click();
  assert.ok(CHESTER_HOUSE_SETBACK>=14&&CHESTER_HOUSE_SETBACK<=18);
  // Stage at the inside front door once; E and walking drive all transitions.
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.debugTeleport(0,6.55,0);
  });
  const prompt=page.locator('.w-prompt-label');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugBody()?.visibleSkinnedMeshes>0);
  const rig=await page.evaluate(()=>window.__TGG_WORLD__.session.debugBody().rigId);
  const walkTo=async(x,z,tolerance=.25)=>{
    await page.evaluate(([x,z])=>{
      const s=window.__TGG_WORLD__.session,p=s.debugPose().player;
      s.debugSetCamera({yaw:0});
      s.debugFace(Math.atan2(x-p.x,z-p.z));
    },[x,z]);
    await page.keyboard.down('w');
    try{await page.waitForFunction(([x,z,n])=>{
      const p=window.__TGG_WORLD__.session.debugPose().player;
      return Math.hypot(p.x-x,p.z-z)<=n;
    },[x,z,tolerance],{timeout:35000});}
    finally{await page.keyboard.up('w');}
  };
  const crossings=[];
  for(let round=0;round<3;round++){
    if(round){
      await page.keyboard.down('s');
      try{await prompt.filter({hasText:/open the front door/i}).waitFor({timeout:45000});}
      finally{await page.keyboard.up('s');}
    } else await prompt.filter({hasText:/open the front door/i}).waitFor({timeout:45000});
    await page.keyboard.press('e');
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='neighborhood');
    await walkTo(0,homeZToStreet(12.6),.27);
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugFace(Math.PI));
    await page.keyboard.down('w');
    try{await prompt.filter({hasText:/enter family house/i}).waitFor({timeout:45000});}
    finally{await page.keyboard.up('w');}
    // Observe the handoff synchronously, before asset promises can hide a cut-out.
    await page.evaluate(()=>{
      const session=window.__TGG_WORLD__.session;
      window.__foyerHandoff=null;
      window.__stopFoyerWatch=session.onSceneChange(({sceneId})=>{
        if(sceneId==='scene-family-home')window.__foyerHandoff={pose:session.debugPose(),body:session.debugBody()};
      });
    });
    if(round===1) await page.getByRole('button',{name:/enter family house/i}).tap();
    else await page.keyboard.press('e');
    await page.waitForFunction(()=>!!window.__foyerHandoff);
    const handoff=await page.evaluate(()=>{
      window.__stopFoyerWatch();
      return window.__foyerHandoff;
    });
    assert.equal(handoff.body.rigId,rig,'no Jordan teardown or replacement on the porch');
    assert.ok(handoff.body.visibleSkinnedMeshes>0,'Jordan is already visible on the first indoor tick');
    assert.ok(Math.abs(handoff.pose.player.x)<.25&&handoff.pose.player.z>4.5&&handoff.pose.player.z<6);
    assert.ok(handoff.pose.camera.z>=-7&&handoff.pose.camera.z<7.1&&handoff.pose.camera.y<2.65,JSON.stringify(handoff.pose));
    crossings.push({input:round===1?'touch':'keyboard',player:handoff.pose.player,camera:handoff.pose.camera,continuousRig:true});
    console.log("Foyer crossing", round+1, handoff.pose.player, handoff.pose.camera);
  }
  const firstFoyerFrame=await page.evaluate(async()=>{
    const session=window.__TGG_WORLD__.session;
    const img=new Image();
    img.src=session.captureFrame();
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=40;canvas.height=28;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0,40,28);
    const data=ctx.getImageData(0,0,40,28).data;
    let lit=0;
    for(let i=0;i<data.length;i+=4)if(Math.max(data[i],data[i+1],data[i+2])>28)lit++;
    return lit/(40*28);
  });
  assert.ok(firstFoyerFrame>.25,'rendered foyer must not be black or empty');
  await shot('00-foyer-reentry');
  for(const [x,z,tolerance] of [[2.5,5.7,.30],[4,5.7,.25],[4.4,3.6,.47],[7.2,3,.80]]) await walkTo(x,z,tolerance);
  await page.getByRole('button',{name:/eat something/i}).tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('breakfast'));
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating().player),null);
  await shot('00-breakfast-after-reentry');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/front-door-reentry.json',JSON.stringify({crossings,firstFoyerFrame,walkedToKitchen:true,touchBreakfast:true,errors},null,2));
  console.log('PASS: three live porch re-entries with the same visible rig, indoor camera, and zero errors');
  await page.evaluate(roadZ=>{
    const s=window.__TGG_WORLD__.session;
    s.debugSetHour(10.25);
    s.debugObserve({x:20,y:4.1,z:roadZ,tx:3,ty:1.6,tz:4.7});
  },streetZToHome(14));
  await page.addStyleTag({content:'.w-hud,.w-overlay-host,.w-cinema,.w-touch,.w-radar,.w-map,.w-photo-overlay,.tgg-scene-card{visibility:hidden!important}'});
  await shot('01-original-side-boundary');
  const before=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve();
    s.debugEnterVehicle('driver');
    s.debugDrive({x:12.2,z:10.28,heading:0,speed:1.5});
    return s.debugVehicleCameraFrame();
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood');
  await page.keyboard.up('w');
  const after=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {frame:s.debugVehicleCameraFrame(),door:s.debugDoorStates().find(q=>q.id==='chester-garage-overhead'), drive:s.debugDriveState()};
  });
  assert(after.drive.z>11.85&&after.drive.canDrive);
  assert(after.frame.far>=300&&after.frame.fog.far>=260,JSON.stringify(after.frame));
  const lane=await page.evaluate(async()=>{
    const s=window.__TGG_WORLD__.session;
    let checked=0,frontStreet=0,bus=false;
    for(let i=0;i<16;i++){
      await new Promise(done=>requestAnimationFrame(done));
      const state=s.debugState;
      bus ||=state.vehicles.some(car=>car.kind==='bus');
      for(const b of state.chesterLaneBodies){
        checked++;
        if(b.maxX> -10&&b.minX<15){
          frontStreet++;
          if(b.minZ<7.48&&b.maxZ> -16)return {checked,frontStreet,bus,violation:b};
        }
      }
    }
    return {checked,frontStreet,bus,violation:null};
  });
  assert.ok(lane.checked&&lane.bus&&lane.violation===null,JSON.stringify(lane));
  const setCam=async([x,y,z,tx,ty,tz])=>page.evaluate(([x,y,z,tx,ty,tz])=>window.__TGG_WORLD__.session.debugObserve({x,y,z,tx,ty,tz}),[x,y,z,tx,ty,tz]);
  await setCam([20,4.1,14,3,1.6,homeZToStreet(4.7)]);await shot('02-chester-side-boundary');
  // Back through the same physical mouth using the live pedals. The save
  // retains house-local coordinates while the curb/chassis share world space.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.35);
  await page.keyboard.up('Space');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='family-home');
  await page.keyboard.up('s');
  const returned=await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  assert(returned.speed<0&&returned.canDrive&&returned.z>FAMILY_DRIVEWAY.homeZ-3&&returned.z<FAMILY_DRIVEWAY.homeZ);
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='neighborhood');
  await page.keyboard.up('w');
  // Isolate the eastbound test from steering around parked traffic. QA stages
  // once in-lane; the car only advances using normal accelerator and braking.
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve();
    s.debugDrive({x:19,z:11.95,heading:Math.PI/2,speed:0});
  });
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().x>=98);
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.6);
  await page.keyboard.up('Space');
  const away=await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  assert(away.x>=98 && away.x<162,'away from house but still in authored Chester');
  await setCam([away.x,3.2,away.z,4,1.6,homeZToStreet(1.8)]);await shot('03-after-real-driving-looking-back');
  await setCam([145,10,22,5,2,homeZToStreet(2)]);await shot('03-140m-look-back');
  await setCam([177,10,29,6,2,homeZToStreet(3)]);await shot('04-170m-look-back');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'regular-save-sentinel');
  assert.deepEqual(errors,[]);
  const curbSweep=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    let sampled=0,front=0,busAtFront=false,violation=null;
    for(let i=0;i<1240;i++){
      s.debugTick(.05);
      const state=s.debugState;
      busAtFront||=state.vehicles.some(v=>v.kind==='bus'&&v.x>=-10&&v.x<=15);
      for(const b of state.chesterLaneBodies??[]){
        sampled++;
        if(b.maxX<=-10||b.minX>=15)continue;
        front++;
        if(b.minZ<7.48&&b.maxZ>-17)violation=b;
      }
      if(violation||(busAtFront&&front>20))break;
    }
    return {sampled,front,busAtFront,violation};
  });
  assert.ok(curbSweep.sampled>20&&curbSweep.front>20&&curbSweep.busAtFront&&!curbSweep.violation,JSON.stringify(curbSweep));
  await writeFile(out+'/receipt.json',JSON.stringify({before,after,away,returned,lane,curbSweep,frontDoorReentry:true,setback:CHESTER_HOUSE_SETBACK,checks:['actual accelerator traversed deeper driveway, reverse returned to property','low profile camera distances','real eastbound drive from staged x19 past x98','staged 140m and 170m camera views','unchanged regular save'],errors},null,2));
  console.log(JSON.stringify({before,after,errors},null,2));
} finally {await browser.close();}
