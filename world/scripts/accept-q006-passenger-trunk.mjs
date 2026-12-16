/** Real disposable Chromium passenger exit and walk, scoped to the family garage. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
await mkdir(out,{recursive:true});
const origin=new URL(url).origin;
const source=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const result={};
const probe=`
    debugQ006Car() {
      if(!vanMesh)return null;
      vanMesh.updateMatrixWorld(true);
      const p=node=>node?{position:node.position.toArray(),rotation:node.rotation.toArray().slice(0,3)}:null;
      return {mount:p(vanMesh),doors:vehicleDoorState(vanMesh),
        wheels:vanMesh.userData.motionRig?.wheels?.map(({spin,steer,mount})=>p(mount||steer||spin)&&{
          name:(mount||steer||spin).name,mount:p(mount||steer||spin),spin:p(spin)}),
        boot:p(vanMesh.getObjectByName('sedan-boot-lid'))};
    },
`;
async function verify(spec){
  const save=structuredClone(source),slot=save.slots[0],w=slot.world;
  Object.assign(w.position,{sceneId:'scene-family-home',mode:'vehicle',seatId:'passenger',
    player:{x:spec.x,y:0,z:spec.z,heading:spec.heading},vehicle:{id:'family-sedan',x:spec.x,z:spec.z,heading:spec.heading}});
  Object.assign(w.entry,{vehicleId:'family-sedan'});delete w.entry.starterGaragePending;
  w.garage.vehicles[0].id='family-sedan';w.garage.activeVehicleId='family-sedan';
  slot.settings.weatherFx=false;
  const page=await browser.newPage({viewport:{width:640,height:420},hasTouch:true,isMobile:true,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(save)}]}]}});
  page.setDefaultTimeout(80000);
  const cdp=await page.context().newCDPSession(page);
  const errors=[];
  let hooked=0,active=false;
  const pathProof=[];
  const checkpoints={};
  result[spec.name]={requested:spec,checkpoints,pathProof,errors};
  async function stick(x=0,y=0){
    const grip=page.locator('.w-stick');
    const r=await grip.boundingBox();
    assert.ok(r,'driving view has the normal in-game joystick');
    const n=Math.hypot(x,y);
    if(n===0){
      if(active)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      active=false;return;
    }
    const reach=r.width*0.42;
    await cdp.send('Input.dispatchTouchEvent',{type:active?'touchMove':'touchStart',
      touchPoints:[{id:1,x:r.x+r.width/2+x*reach,y:r.y+r.height/2+y*reach}]});
    active=true;
  }
  const read=()=>page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {pose:s.debugPose(),foot:s.debugFoot(),drive:s.debugDriveState(),type:s.debugVehicle().id,
      car:s.debugQ006Car(),garageDoor:s.debugDoorStates().find(d=>d.id==='chester-garage-overhead')};
  });
  async function keep(name){
    const v=await read();
    checkpoints[name]=v;
    await writeFile(join(out,'browser-receipt.json'),JSON.stringify(result,null,2));
    console.log('Q006_CHECKPOINT',spec.name,name,JSON.stringify({pose:v.pose,drive:v.drive,
      foot:{grounded:v.foot.grounded,x:v.foot.x,z:v.foot.z,blocked:v.foot.blocked},garageDoor:v.garageDoor,
      car:v.car}));
    return v;
  }
  async function walk(name,x,z){
    const limit=Date.now()+70000;
    try{
      while(Date.now()<limit){
        const state=await page.evaluate(()=>{
          const s=window.__TGG_WORLD__.session;return {p:s.debugPose().player,f:s.debugFoot()};
        });
        const {p,f}=state,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
        pathProof.push({leg:name,x:p.x,z:p.z,y:p.y,grounded:f.grounded,blocked:f.blocked,depenetrated:f.depenetrated});
        if(d<.19)return;
        const h=p.yaw+p.orbitYaw, s=Math.min(.59,Math.max(.20,d*.8));
        await stick((-dx*Math.cos(h)+dz*Math.sin(h))*s/d,-(dx*Math.sin(h)+dz*Math.cos(h))*s/d);
        await page.waitForTimeout(55);
      }
    }finally { await stick(); }
    assert.fail('walking leg stalled: '+name+' '+JSON.stringify(await read()));
  }
  async function capture(label,pose){
    const data=await page.evaluate(p=>{
      const s=window.__TGG_WORLD__.session;
      s.debugObserve(p);
      try{return s.captureFrame();}
      finally{s.debugObserve();}
    },pose);
    assert.match(data,/^data:image\/png;base64,/);
    await writeFile(join(out,[spec.name,label].join('-')+'.png'),Buffer.from(data.split(',')[1],'base64'));
  }
  try {
    await page.route('**/*',async route=>{
      const request=new URL(route.request().url());
      if(request.origin!==origin)return route.abort();
      if(request.pathname!=='/src/world/game/session.js')return route.continue();
      const original=await route.fetch(),body=await original.text();
      const marker="    /** QA hook: the active vehicle's configuration and live mesh contract. */";
      assert.equal(body.split(marker).length,2);
      hooked++;
      return route.fulfill({response:original,body:body.replace(marker,probe+marker)});
    });
    page.on('pageerror',e=>{errors.push(e.message);console.log('Q006_PAGE_ERROR',e.message);});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue\b/i}).first().tap();
    await page.waitForFunction(()=>{
      const s=window.__TGG_WORLD__?.session,d=s?.debugDriveState();
      return s?.debugState.sceneId==='scene-family-home'&&d.mode==='vehicle'&&d.seat==='passenger'&&d.seated&&!d.entering;
    });
    const before=await keep('parked-passenger');
    assert.equal(before.type,'family-sedan');
    assert.ok(Math.abs(before.drive.heading-spec.heading)<.005);
    assert.deepEqual([before.drive.x,before.drive.z,before.drive.speed],[spec.x,spec.z,0]);
    assert.equal(before.car.wheels.length,4);
    assert.ok(before.car.boot);

    await page.waitForFunction(()=>/get out/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
    await page.evaluate(()=>{
      window.__Q006_EXIT_READS__=[];
      const sample=()=>{
        const s=window.__TGG_WORLD__.session,d=s.debugDriveState();
        if(d.exiting||d.mode==='foot')window.__Q006_EXIT_READS__.push({drive:d,doors:s.debugDoors()});
        if(d.mode!=='foot'&&window.__Q006_EXIT_READS__.length<80)requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.locator('.w-touch-btn.interact').tap();
    try{
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot',null,{timeout:22000});
    }catch(e){await keep('exit-timeout');throw e;}
    const reads=await page.evaluate(()=>window.__Q006_EXIT_READS__);
    const swung=reads.filter(x=>x.drive.exiting);
    result[spec.name].maxDoor=Object.fromEntries(Object.keys(before.car.doors).map(door=>[door,Math.max(0,...swung.map(x=>x.doors[door]?.open||0))]));
    result[spec.name].exitTargets=[...new Set(swung.flatMap(x=>Object.keys(x.doors).filter(d=>x.doors[d].target===1)))];
    await writeFile(join(out,'browser-receipt.json'),JSON.stringify(result,null,2));
    console.log('Q006_TRANSIENT_DOOR',spec.name,JSON.stringify({max:result[spec.name].maxDoor,targets:result[spec.name].exitTargets}));
    const [usedDoor]=result[spec.name].exitTargets;
    assert.equal(result[spec.name].exitTargets.length,1);
    assert.match(usedDoor,/^front-(left|right)$/);
    if(spec.expectedDoor)assert.equal(usedDoor,spec.expectedDoor,'historical tight bay safely takes the opposite aisle');
    assert.ok(result[spec.name].maxDoor[usedDoor]>.05,'real hinge moves transiently before closing');
    const exit=await keep('feet-in-aisle');
    const side=(exit.pose.player.x-spec.x)*Math.cos(spec.heading)-(exit.pose.player.z-spec.z)*Math.sin(spec.heading);
    assert.equal(Math.sign(side),usedDoor==='front-left'?-1:1,'observed hinge and landing side agree');
    assert.ok(Math.abs(side)>1.2,'passenger lands in an actual aisle, not inside the car');
    const rearX=spec.x-Math.sin(spec.heading)*3.1,rearZ=spec.z-Math.cos(spec.heading)*3.1;

    await walk('alongside',exit.pose.player.x,rearZ);
    await keep('aisle-behind-rear-axle');
    await walk('across-to-trunk',rearX,rearZ);
    await page.waitForFunction(()=>{
      const s=window.__TGG_WORLD__.session;
      return s.debugFoot().grounded&&s.debugPose().player.speed<.12&&Object.values(s.debugDoors()).every(d=>d.open===0&&d.target===0);
    });
    const end=await keep('at-trunk');
    const relativeZ=(end.foot.x-spec.x)*Math.sin(spec.heading)+(end.foot.z-spec.z)*Math.cos(spec.heading);
    assert.ok(relativeZ < -2.92 && relativeZ > -3.31,'walker is physically behind the trunk');
    assert.ok(pathProof.length>12&&pathProof.every(p=>p.grounded&&Math.abs(p.y)<.02&&!p.depenetrated),
      'normal walked samples are grounded and never depenetrated');
    assert.deepEqual(end.car,before.car,'parked shell and all four wheels, doors and trunk returned to identical transforms');
    assert.ok(end.drive.speed===0&&end.drive.x===before.drive.x&&end.drive.z===before.drive.z);
    await capture('standing-at-trunk',{x:rearX+1.42,y:1.69,z:rearZ-.82,tx:rearX,ty:.76,tz:rearZ+1.04});
    assert.equal(hooked,1);
    assert.deepEqual(errors,[]);
  }finally{await stick().catch(()=>{});await page.close();}
}
try{
  await verify({name:'historical-marked-bay',x:12.2,z:2.2,heading:0,expectedDoor:'front-left'});
  await verify({name:'offset-angled-bay',x:11.60,z:2.80,heading:.32});
  console.log('PASS_Q006_PASSENGER_AISLES_AND_TRUNK_TWO_PARKED_ANGLES');
}finally{await browser.close();}
