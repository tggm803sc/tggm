/** Test-only module rendering probe. No runtime source or save is modified. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
const origin=new URL(url).origin;
const fixture=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:900,height:600},serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]}});
page.setDefaultTimeout(85000);
const probe=`
    // Installed only into the Vite test response. No edits to any gameplay path.
    debugQ047Frame() {
      const rig=vanMesh?.userData?.motionRig, data=vanMesh?.userData?.lights;
      const motion=vanMesh?.userData?.motionState?.read?.();
      if (!rig || !data || !motion) return null;
      const observed = new Map();
      const watches = [];
      function watch(node, id) {
        if (!node?.isMesh) return;
        const prior=node.onBeforeRender;
        watches.push([node,prior]);
        node.onBeforeRender=function (...args) {
          observed.set(id,(observed.get(id)||0)+1);
          return prior?.apply(this,args);
        };
      }
      const wheels=rig.wheels.map(({spin,steer,mount},i)=>{
        const anchor=mount || steer || spin;
        spin.traverse(node=>watch(node,'wheel:'+i));
        return {name:anchor.name,x:anchor.position.x,z:anchor.position.z,rideY:anchor.position.y,spin:spin.rotation.x};
      });
      data.reverseLamps.forEach((lamp,i)=>watch(lamp,'lamp:'+i));
      let png;
      try { png=engine.captureFrame(); }
      finally { watches.forEach(([node,prior])=>{node.onBeforeRender=prior;}); }
      const lamps=data.reverseLamps.map((lamp,i)=>{
        const local=vanMesh.worldToLocal(lamp.getWorldPosition(new THREE.Vector3()));
        // Sample the rear outward face, just beyond the rounded lens centre.
        const face=lamp.localToWorld(new THREE.Vector3(0,0,-.016)).project(engine.camera);
        return {name:lamp.name, local:local.toArray(),uv:[face.x/2+.5,.5-face.y/2],
          color:lamp.material.color.toArray(),draws:observed.get('lamp:'+i)||0};
      });
      wheels.forEach((wheel,i)=>{wheel.draws=observed.get('wheel:'+i)||0;});
      return {png,lamps,wheels,motion,body:{pitch:rig.body.rotation.x,heave:rig.body.position.y},
        type:vanMesh.userData.vehicleId,scene:currentSceneId,drive:this.debugDriveState()};
    },
`;
const frames={};
let instrumented=0;
const errors=[];
const drive=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
const wait=condition=>page.waitForFunction(condition,null,{timeout:85000});
const compact=({png,...proof})=>proof;
async function grab(name, rear=true) {
  const frame=await page.evaluate(async rear=>{
    const s=window.__TGG_WORLD__.session,d=s.debugDriveState();
    if(rear) s.debugObserve({x:d.x+0.12,y:1.10,z:d.z+3.48,tx:d.x,ty:.68,tz:d.z+1.72});
    const frame=s.debugQ047Frame();
    if(!frame?.png) return null;
    const img=new Image();img.src=frame.png;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
    for(const lamp of frame.lamps){
      const [x,y]=lamp.uv.map((v,i)=>Math.round(v*(i?img.height:img.width)));
      lamp.pixels=[];
      for(let dy=-2;dy<=2;dy++)for(let dx=-4;dx<=4;dx++){
        const rgb=ctx.getImageData(x+dx,y+dy,1,1).data;
        lamp.pixels.push([rgb[0],rgb[1],rgb[2]]);
      }
    }
    return frame;
  },rear);
  assert.ok(frame,'live model and canvas must be present');
  assert.notEqual(frame.png,'data:,');
  await writeFile(join(out,name+'.png'),Buffer.from(frame.png.split(',')[1],'base64'));
  frames[name]=compact(frame);
  await writeFile(join(out,'browser-receipt.json'),JSON.stringify({instrumented,errors,frames},null,2));
  console.log('Q047_FRAME',name, JSON.stringify({ ...frames[name],lamps:frames[name].lamps.map(({pixels,...lamp})=>({...lamp, peak:pixels.reduce((m,rgb)=>Math.max(m,Math.min(...rgb)),0)}))}));
  return frame;
}
try {
  await page.route('**/*',async route=>{
    const request=new URL(route.request().url());
    if(request.origin!==origin)return route.abort();
    if(request.pathname!=='/src/world/game/session.js')return route.continue();
    const original=await route.fetch();
    const source=await original.text();
    const mark="    /** QA hook: the active vehicle's configuration and live mesh contract. */";
    assert.equal(source.split(mark).length,2,'instrument one known Vite module body only');
    instrumented+=1;
    return route.fulfill({response:original,body:source.replace(mark,probe+mark)});
  });
  page.on('pageerror',e=>{errors.push(e.message);console.log('Q047_PAGE_ERROR',e.message);});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue\b/i}).first().click();
  await wait(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyDisplayProfile('mobile-low',{silent:true});
    s.debugSetHour(22);
    s.debugEnterVehicle('driver');
    s.debugDrive({x:12.2,z:0.95,heading:Math.PI});
  });
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive && window.__TGG_WORLD__.session.vehicleMotion().source==='active');
  const idle=await grab('01-idle');
  assert.equal(idle.type,'compact-sedan');
  assert.equal(Math.abs(idle.drive.speed),0);

  await page.keyboard.down('s');
  let revA,revB;
  try {
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed < -.35);
    revA=await grab('02-reverse');
    revB=await grab('03-reverse-later');
  } finally { await page.keyboard.up('s'); }
  await page.keyboard.down('Space');
  try { await wait(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.02); }
  finally { await page.keyboard.up('Space'); }
  const stop=await grab('04-stop');
  await page.keyboard.down('w');
  let forward;
  try {
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>.35);
    forward=await grab('05-forward');
  } finally { await page.keyboard.up('w'); }
  assert.equal(instrumented,1);
  assert.deepEqual(errors,[]);
  assert.ok(revA.drive.speed<-.2 && revB.drive.speed<-.2 && revB.drive.z>idle.drive.z);
  const peak=lamp=>lamp.pixels.reduce((peak,rgb)=>Math.max(peak,Math.min(...rgb)),0);
  for(const frame of [idle,revA,revB,stop,forward]){
    assert.equal(frame.type,'compact-sedan');
    assert.equal(frame.scene,'scene-family-home');
    assert.equal(frame.lamps.length,2);
    assert.equal(new Set(frame.wheels.map(w=>w.name)).size,4);
    assert.ok(frame.wheels.every(w=>w.draws>0),'all four wheel rigs submit live meshes');
    assert.ok(frame.lamps.every(l=>l.draws>0 && l.local[2]<-1.7),'both lenses are rear-mounted and submitted');
    assert.ok(frame.lamps[0].local[0]*frame.lamps[1].local[0]<0,'lenses on opposite sides');
    assert.ok(Math.abs(frame.body.pitch-frame.motion.pitch)<1e-7,'body pitch written to render rig');
    assert.ok(!frame.motion.suspension && frame.motion.wheels.every(x=>x===0),'known gap: spring channel not connected; stop and review if that changes');
  }
  for(const frame of [idle,stop,forward]) {
    assert.ok(frame.lamps.every(l=>Math.max(...l.color)<.1 && peak(l)<115),'both white lenses must be off outside reverse');
  }
  for(const frame of [revA,revB]) {
    assert.ok(frame.lamps.every(l=>Math.min(...l.color)>1 && peak(l)>205),'both rear lenses must appear white in canvas pixels when reversing');
  }
  for(let i=0;i<4;i++){
    assert.ok(revA.wheels[i].spin < idle.wheels[i].spin-.01 && revB.wheels[i].spin < revA.wheels[i].spin-.01,'each mounted wheel unwinds under reverse');
    assert.ok(forward.wheels[i].spin > stop.wheels[i].spin+.01,'each mounted wheel rolls in opposite direction under forward input');
    for(const frame of [revA,revB,stop,forward]) assert.equal(frame.wheels[i].rideY,idle.wheels[i].rideY,'wheel travel missing in runtime');
  }
  assert.ok(Math.abs(revA.body.pitch-idle.body.pitch)>0.0005,'vehicle shell pitch moves even though independent spring travel is not integrated');
  console.log('PASS_Q047_REVERSE_LENSES_AND_WHEELS_SPRING_TRAVEL_OPEN');
} finally { await browser.close(); }
