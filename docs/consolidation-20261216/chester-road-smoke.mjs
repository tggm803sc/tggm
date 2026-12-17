import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');
const { resolveVehicleFootprint } = await import(join(process.cwd(), 'src/world/driving.js'));
const { vehicleConfig } = await import(join(process.cwd(), 'src/world/game/vehicle-config.js'));

const [base,out,executablePath]=process.argv.slice(2),u=new URL(base);
assert.deepEqual(Object.keys(networkInterfaces()).sort(), ['lo'], 'refuse road smoke outside loopback-only namespace');
assert.ok(['/usr/local/share/chromium/chrome-linux/chrome','/opt/google/chrome/google-chrome'].includes(executablePath));
assert.ok(out&&u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/world.html'&&!u.search&&!u.hash&&!u.username&&!u.password);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-component-update']});
const ctx=await browser.newContext({viewport:{width:1140,height:730},serviceWorkers:'block',reducedMotion:'reduce'});
await ctx.route('**/*',route=>{
  const req=route.request(), target=new URL(req.url());
  if (target.protocol==='data:'||target.protocol==='blob:') return route.continue();
  if (target.origin!==u.origin || !['GET','HEAD'].includes(req.method()) ||
      req.resourceType()==='media' || /\.(mp3|wav|ogg|m4a|flac)$/i.test(target.pathname)) return route.abort();
  return route.continue();
});
await ctx.routeWebSocket('**/*',ws=>ws.close());
const page=await ctx.newPage(),errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(65000);
const norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
const held=new Set();
const set=async keys=>{
  for(const k of held)if(!keys.has(k)){await page.keyboard.up(k);held.delete(k);}
  for(const k of keys)if(!held.has(k)){await page.keyboard.down(k);held.add(k);}
};
const markers=[];
const c=vehicleConfig('family-sedan').collision;
const stock={radius:c.halfWidth??c.radius,halfLength:c.halfLength??1.3};
function inspectTarget(d,b) {
  const corrected=resolveVehicleFootprint(d,[b],stock);
  const correction=Math.hypot(corrected.x-d.x,corrected.z-d.z);
  const sin=Math.sin(d.heading),cos=Math.cos(d.heading);
  const gap=Math.min(...[stock.halfLength,0,-stock.halfLength].map(offset=>{
    const x=d.x+sin*offset,z=d.z+cos*offset;
    const dx=Math.max(b.minX-x,0,x-b.maxX),dz=Math.max(b.minZ-z,0,z-b.maxZ);
    return Math.hypot(dx,dz)-stock.radius;
  }));
  return {correction,gap,impact:corrected.impact};
}
try{
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  const click=name=>page.getByRole('button',{name}).first().click(), next=()=>click(/^continue$/i);
  await click(/^start a new life/i);await page.getByLabel('Character name').first().fill('Chester Southbound QA');
  await next();await page.locator('.w-card-choice').first().click();await next();await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();await next();await click(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click();
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session);
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.click();
  await page.evaluate(()=>{
    const {save,session}=window.__TGG_WORLD__;
    if(save.world.garage.activeVehicleId!=='family-sedan')throw new Error('Expected the one original family sedan');
    delete save.world.entry.starterGaragePending;
    session.syncSave(save);
    session.applyProfile('mobile-low');
    session.setJourney('charlotte');
    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
    // The only pose fixture; all remaining metres are keyboard input through the game.
    // The sign is at z=225; there is no rest-area or Market segment here.
    session.debugDrive({x:25.4,z:248,speed:0,heading:Math.PI});
    session.debugSetHour(12);
    session.debugSetVehicleCamera('hood');
  });
  await page.waitForFunction(()=>{
    const s=window.__TGG_WORLD__.session;return s.debugState.sceneId==='scene-corridor'&&s.debugDriveState().canDrive;
  });
  await page.keyboard.press('p');
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  await phone.waitFor({state:'visible'});
  await phone.getByRole('group',{name:'World apps',exact:true}).getByRole('button',{name:'Map',exact:true}).click();
  const dest=phone.locator('.w-destination-row').filter({hasText:/Chester · family home/i});
  await dest.getByRole('button',{name:'Drive',exact:true}).click();
  await phone.waitFor({state:'hidden'});
  // Open the phone after choosing the destination to record real, pinned UI
  // instead of emulating the map command in the QA fixture.
  await page.keyboard.press('p');
  await phone.waitFor({state:'visible'});
  const mapped=phone.locator('.w-destination-row.is-active').filter({hasText:/Chester · family home/i});
  await mapped.waitFor();
  const phoneRow=await mapped.innerText();
  await page.screenshot({path:join(out,'00-phone-chester-live-route.png')});
  await phone.getByRole('button',{name:'Close phone',exact:true}).click();

  await page.evaluate(()=>{
    const qa=window.__q011={trace:[],frames:[],active:true,finished:false};
    qa.row=(ts=performance.now())=>{
      const {session,save}=window.__TGG_WORLD__,s=session.debugState,d=session.debugDriveState(),g=session.guidance();
      const p=session.debugVehicleCameraFrame();
      const rx=Math.abs(Math.sin(d.heading))*2.45+Math.abs(Math.cos(d.heading))*.93;
      const rz=Math.abs(Math.cos(d.heading))*2.45+Math.abs(Math.sin(d.heading))*.93;
      // Corridor traffic is stored in live collision boxes, separate from the
      // generic city signal/traffic QA. Preserve actual box order as stable IDs.
      const targets=session.debugColliders.filter(b=>b.tag==='traffic').map((b,i)=>{
        const dx=Math.max(0,b.minX-(d.x+rx),(d.x-rx)-b.maxX);
        const dz=Math.max(0,b.minZ-(d.z+rz),(d.z-rz)-b.maxZ);
        const overlap=(d.x+rx>b.minX&&d.x-rx<b.maxX&&d.z+rz>b.minZ&&d.z-rz<b.maxZ);
        return {id:i,x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,gap:Math.hypot(dx,dz),overlap,
          minX:b.minX,minZ:b.minZ,maxX:b.maxX,maxZ:b.maxZ};
      });
      return {ms:Math.round(ts),scene:s.sceneId,vehicle:s.vehicle,drive:d,camera:p,guide:g,
        hits:s.trafficHits,violations:s.violations,cash:save.profile.cash,
        condition:save.world.garage.vehicles.find(v=>v.id==='family-sedan').condition,targets};
    };
    const points=[[245,'01-advance-board'],[171,'02-exit-board'],[138,'03-split-mouth'],[100,'04-marked-ramp'],[46,'05-sc9-connector']];
    const step=ts=>{
      if(qa.finished)return;
      const r=qa.row(ts),last=qa.trace.at(-1);
      if(!last||r.drive.z!==last.drive.z||r.drive.x!==last.drive.x||r.scene!==last.scene||r.ms-last.ms>=180)qa.trace.push(r);
      if(points.length&&r.scene==='scene-corridor'&&r.drive.z<=points[0][0]){
        const [z,name]=points.shift();qa.frames.push({name,z,frame:r,png:window.__TGG_WORLD__.session.captureFrame()});
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const read=()=>page.evaluate(()=>window.__q011.row());
  const start=await read();
  assert.ok(start.drive.z>246&&start.drive.speed<.1&&/Chester/i.test(start.guide?.destination??'')&&start.targets.length>=3,JSON.stringify(start));
  console.log('Q011 start phone '+JSON.stringify(phoneRow),JSON.stringify(start));
  // Center on the published SC-9 deck as the diagonal ends, rather than
  // carrying a diagonal line down the shared straight to the gate.
  const points=[[25.4,248],[25,190],[25,130],[2,58],[0,48],[0,22],[0,5]];
  let segment=0, last, crossing, yieldObservations=0;
  const yieldEvents=[];
  let priorYield=false;
  let prevLog=Date.now(),deadline=Date.now()+300000;
  while(Date.now()<deadline){
    const r=await read();last=r;
    const c=r.drive;
    if(r.scene==='scene-neighborhood'){crossing=r;break;}
    assert.ok(r.scene==='scene-corridor'&&c.canDrive,JSON.stringify(r));
    const [x0,z0]=points[segment],[x1,z1]=points[segment+1];
    const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz);
    const along=((c.x-x0)*dx+(c.z-z0)*dz)/len;
    const side=Math.abs((c.x-x0)*dz-(c.z-z0)*dx)/len;
    const remain=len-along;
    if(segment<points.length-2&&remain<=1.6&&side<=2.8){segment++;continue;}
    const look=Math.max(4,Math.min(9,Math.abs(c.speed)*.7));
    const t=Math.min(1,Math.max(0,(along+look)/len));
    let tx=x0+dx*t,tz=z0+dz*t;
    if(segment<points.length-2&&remain<look){
      const [x2,z2]=points[segment+2],len2=Math.hypot(x2-x1,z2-z1);
      const lt=Math.min(.5,(look-Math.max(0,remain))/len2);
      tx=x1+(x2-x1)*lt;tz=z1+(z2-z1)*lt;
    }
    if(segment===points.length-2&&remain<3){tx=x1+3*dx/len;tz=z1+3*dz/len;}
    const angle=norm(Math.atan2(tx-c.x,tz-c.z)-c.heading), keys=new Set();
    if(Math.abs(angle)>.085)keys.add(angle>0?'a':'d');
    const shared = c.z < 109 && c.z > 36;
    // The published corridor updates array uses even-index traffic going
    // north. Brake for oncoming traffic entering our shared connector and
    // let the real actor pass; do not move, remove or suppress the vehicle.
    const hazard=shared?r.targets.find(t=>t.id%2===0 &&
      c.z-t.z>0 && c.z-t.z<29 && Math.abs(t.x-c.x)<5.2):null;
    const cap=shared?4.8:Math.abs(angle)>.25?5:segment===points.length-2?5.4:8.2;
    if(hazard){
      keys.clear();keys.add('Space');yieldObservations++;
      if(!priorYield)yieldEvents.push({start:r.ms,actor:hazard.id,player:c,other:hazard,brakeFrames:0,minSpeed:Math.abs(c.speed)});
      const event=yieldEvents.at(-1);
      event.brakeFrames++;
      event.minSpeed=Math.min(event.minSpeed,Math.abs(c.speed));
    }else{
      if(priorYield){const event=yieldEvents.at(-1);event.released={ms:r.ms,player:c,other:r.targets.find(t=>t.id===event.actor)};}
      if(c.speed<cap-.7)keys.add('w');
      if(c.speed>cap+1.3)keys.add('Space');
    }
    priorYield=!!hazard;
    await set(keys);
    if(Date.now()-prevLog>16000){
      console.log('Q011 progress',segment,JSON.stringify({drive:c,guide:r.guide,condition:r.condition,side,near:r.targets.filter(a=>a.gap<16)}));prevLog=Date.now();
    }
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(done)));
  }
  await set(new Set());
  if(crossing){
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.match(png??'',/^data:image\/png;base64,/u);
    await writeFile(join(out,'06-arrived-chester.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  const collected=await page.evaluate(()=>{window.__q011.finished=true;return {trace:window.__q011.trace,frames:window.__q011.frames};});
  await writeFile(join(out,'trace.json'),JSON.stringify(collected.trace));
  for(const {name,z,frame,png} of collected.frames){
    if(png?.startsWith('data:image/png;base64,')){
      await writeFile(join(out,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
      markers.push({name,z,frame});
    }
  }
  const road=collected.trace.filter(f=>f.scene==='scene-corridor');
  const roadEnd=road.at(-1);
  const maxSpeed=Math.max(...road.map(f=>f.drive.speed));
  const collisionOverlap=road.some(f=>f.targets.some(a=>a.overlap));
  const minGap=Math.min(...road.flatMap(f=>f.targets.map(a=>a.gap)));
  const projected=road.flatMap(f=>f.targets.map(a=>({...inspectTarget(f.drive,a),at:f.ms,actor:a.id})));
  const stockContacts=projected.filter(row=>row.correction>1e-6||row.gap< -1e-6||row.impact>1e-6);
  const minimumStockGap=Math.min(...projected.map(row=>row.gap));
  const passedYield=yieldEvents.filter(e=>e.brakeFrames>=2&&e.released?.other&&
    e.released.other.z>e.released.player.z&&e.released.other.z>e.other.z&&
    (e.minSpeed<1||e.minSpeed<Math.abs(e.player.speed)-0.4));
  const movers=start.targets.filter(a=>road.some(f=>f.targets.some(b=>b.id===a.id&&Math.abs(b.z-a.z)>=5))).length;
  const receipt={fixture:'New career, one stationary x25.4/z248 stage; actual phone Map Chester Drive button pins GPS; actual W/A/D/Space follow previously proven pavement waypoints; no waypoint installs or synthetic handoff',phoneRow,
    browser:browser.version(),start,roadEnd,crossing,last,maxSpeed,collisionOverlap,minGap,movers,markers,
    samples:road.length,yieldObservations,yieldEvents,passedYield,stock,minimumStockGap,stockContactCount:stockContacts.length,stockContacts:stockContacts.slice(0,10),diag:errors};
  await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2));
  console.log('Q011 receipt',JSON.stringify({...receipt,markers:markers.map(f=>({name:f.name,z:f.frame.drive.z,x:f.frame.drive.x,guide:f.frame.guide}))}));
  assert.ok(crossing&&crossing.drive.canDrive,'Did not reach Chester seated.');
  assert.equal(markers.length,5);
  assert.ok(roadEnd.drive.z>11.8&&roadEnd.drive.z<15 && Math.abs(roadEnd.drive.x)<3.5,'Not the authored SC-9 deck handoff.');
  assert.ok(road.some(f=>f.drive.z<105&&f.drive.z>83&&f.drive.x<18&&f.drive.x>7),'Did not use the published diagonal connector.');
  assert.ok(road.every(f=>f.hits===start.hits&&f.violations===start.violations&&f.condition===start.condition&&f.cash===start.cash));
  assert.ok(movers>=3&&maxSpeed<16.7,'Traffic or approach speed not verified.');
  assert.equal(stockContacts.length,0,'Actual stock three-probe vehicle footprint overlapped traffic.');
  assert.ok(minimumStockGap>0.02,'Stock clearance did not exceed the telemetry rounding envelope.');
  assert.ok(passedYield.length>0,'No observed braking and passage by the same oncoming actor.');
  assert.ok(road.every(f=>/Chester/i.test(f.guide?.destination??'')&&!f.guide?.offRoute),'Pinned guidance dropped or called valid route off-road.');
  assert.ok(Math.abs(start.guide.remaining-(start.drive.z-12))<.2&&roadEnd.guide.remaining<3);
  assert.match(markers[1].frame.guide?.next?.label??'',/Exit 78/i);
  for(const f of [start,markers[1].frame,markers[2].frame]){
    assert.match(f.guide.instruction,/Exit 78.*ramp bends left/);
    assert.ok(f.guide.route.some(p=>p.x===25&&p.z===130)&&f.guide.route.some(p=>p.x===2&&p.z===58));
    assert.deepEqual(f.guide.route.at(-1),{x:0,z:12});
  }
  assert.ok(/Chester/i.test(crossing.guide?.destination??''));
  assert.deepEqual(errors,[]);
}finally{
  await set(new Set());
  await ctx.close();
  await browser.close();
}
