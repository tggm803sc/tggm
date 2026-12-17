/** Test-only mirror probe for the existing family sedan; no runtime changes. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
const origin=new URL(url).origin;
const fixture=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
const slot=fixture.slots[0],w=slot.world;
Object.assign(w.position,{sceneId:'scene-airport',mode:'foot',player:{x:4,y:0,z:0,heading:0},vehicle:{id:'family-sedan',x:7,z:1,heading:0},seatId:null});
Object.assign(w.entry,{mode:'free-roam',stage:'arrived',vehicleId:'family-sedan'});
delete w.entry.starterGaragePending;
w.garage.vehicles[0].id='family-sedan';w.garage.activeVehicleId='family-sedan';
slot.settings.weatherFx=false;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1060,height:660},serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]}});
page.setDefaultTimeout(80000);
const errors=[];
let instrumented=0;
const probe=`
    // Local QA response only. Uses the production camera and render path.
    debugQ046Mirrors() {
      const cam=engine.camera;
      const mirrorRoot=vanMesh?.getObjectByName('sedan-rearview-mirror');
      if(!mirrorRoot) return null;
      const rear=mirrorRoot.children.find(o=>o.material?.envMap);
      if(!rear) return null;
      const faces=[];
      vanMesh.traverse(o=>{ if(o.isMesh && o.material===rear.material) faces.push(o); });
      vanMesh.updateMatrixWorld(true);
      const nameFor=(face)=>{
        if(face===rear)return 'rearview';
        const side=vanMesh.worldToLocal(face.getWorldPosition(new THREE.Vector3())).x;
        return side<0?'driver-wing':'passenger-wing';
      };
      const saved={position:cam.position.clone(),quaternion:cam.quaternion.clone()};
      const pose=()=>({eye:cam.position.toArray(),quaternion:cam.quaternion.toArray(),fov:cam.fov});
      const facePosition=(face)=>face.getWorldPosition(new THREE.Vector3());
      const uv=(point)=>{const p=point.clone().project(cam);return [p.x/2+.5,.5-p.y/2,p.z];};
      const capture=()=>engine.captureFrame();
      const model={scene:currentSceneId,vehicle:vanMesh.userData.vehicleId,camera:vehicleCamera,
        doors:vehicleDoorState(vanMesh),
        material:{type:rear.material.type,textureType:rear.material.envMap?.constructor.name,
         staticFaces:rear.material.envMap?.image?.length||0,isTarget:!!rear.material.envMap?.isRenderTargetTexture},
        defaultPose:pose(),defaultFrustum:faces.map(f=>({name:nameFor(f),uv:uv(facePosition(f))})),frames:[]};
      model.overview=capture();
      const board=new THREE.Mesh(new THREE.PlaneGeometry(1.55,1.3),
        new THREE.MeshBasicMaterial({color:0xe817af,toneMapped:false,side:THREE.DoubleSide}));
      board.name='qa-q046-witness-panel';
      engine.scene.add(board);
      try {
        for(const face of faces) {
          const name=nameFor(face);
          const center=facePosition(face);
          const normal=new THREE.Vector3(0,0,-1).transformDirection(face.matrixWorld);
          const ray=center.clone().sub(saved.position).normalize().reflect(normal);
          const localCenter=vanMesh.worldToLocal(center.clone());
          const localStep=vanMesh.worldToLocal(center.clone().add(ray)).sub(localCenter);
          if(!(localStep.z<0))throw Error('mirror witness ray must point to the rear');
          const panelCenter=center.clone().addScaledVector(ray,(-3.20-localCenter.z)/localStep.z);
          board.position.copy(panelCenter);
          board.lookAt(center);
          board.updateMatrixWorld(true);
          const rearLocal=vanMesh.worldToLocal(panelCenter.clone()).z;
          const lensPoint=face.localToWorld(new THREE.Vector3(0,0,-.0045));
          cam.position.copy(saved.position);
          // Look towards each authored mirror from the live driver eye.
          // No movement, changed lens, or fake second mirror render.
          cam.lookAt(lensPoint);
          cam.updateMatrixWorld(true);
          const aim=pose();
          const lensUV=uv(lensPoint);
          const witnessFrames=[];
          const captures=[];
          let draws=0;
          const before=face.onBeforeRender;
          face.onBeforeRender=function (...args) {draws++;return before?.apply(this,args);};
          try {
            for(const color of [0xe817af,0x16dfed]) {
              board.material.color.setHex(color);
              const count=draws;
              captures.push({color,png:capture(),draws:draws-count,pose:pose()});
            }
          } finally { face.onBeforeRender=before; }
          // A one-frame QA face identifier distinguishes a rendered-but-occluded
          // draw submission from actual pixels. Restore original material before
          // every normal capture and never include the identifier in the result image.
          const visibleId = () => {
            const prior=face.material;
            const marker=new THREE.MeshBasicMaterial({color:0xff00a0,toneMapped:false});
            face.material=marker;
            try{return capture();}finally{face.material=prior;marker.dispose();}
          };
          const interiorVisibility=visibleId();
          let exterior=null;
          if(face!==rear) {
            cam.position.copy(center).addScaledVector(normal,1.85);
            // Stay outside the side window rather than looking through the body.
            cam.position.x+=(name==='driver-wing'?-1:1)*0.65;
            cam.lookAt(lensPoint);
            cam.updateMatrixWorld(true);
            exterior={frame:capture(),id:visibleId()};
          }
          // A direct exterior witness sees the same probe panels, one color at
          // a time. This image is evidence for the change behind the car, not
          // a mirror or a substitute for the driver's view.
          cam.position.copy(panelCenter).addScaledVector(ray,-1.9);
          cam.lookAt(panelCenter);
          cam.updateMatrixWorld(true);
          for(const color of [0xe817af,0x16dfed]) {
            board.material.color.setHex(color);
            witnessFrames.push({color,png:capture()});
          }
          model.frames.push({name,aim,lensUV,rearLocal,captures,witnessFrames,interiorVisibility,exterior});
        }
        return model;
      } finally {
        engine.scene.remove(board);
        board.geometry.dispose();board.material.dispose();
        cam.position.copy(saved.position);cam.quaternion.copy(saved.quaternion);cam.updateMatrixWorld(true);
      }
    },
`;
const pngBytes=data=>Buffer.from(data.split(',')[1],'base64');
try {
  await page.route('**/*',async route=>{
    const request=new URL(route.request().url());
    if(request.origin!==origin)return route.abort();
    if(request.pathname!=='/src/world/game/session.js')return route.continue();
    const original=await route.fetch(),source=await original.text();
    const marker="    /** QA hook: the active vehicle's configuration and live mesh contract. */";
    assert.equal(source.split(marker).length,2,'instrument one local Vite response only');
    instrumented++;
    return route.fulfill({response:original,body:source.replace(marker,probe+marker)});
  });
  page.on('pageerror',e=>{errors.push(e.message);console.log('Q046_PAGE_ERROR',e.message);});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue\b/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-airport');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyDisplayProfile('mobile-low',{silent:true});
    s.debugSetHour(12);
    s.debugEnterVehicle('driver');
    s.debugDrive({x:7,z:1,heading:0});
    s.debugSetVehicleCamera('cockpit');
  });
  await page.waitForFunction(()=>{
    const s=window.__TGG_WORLD__?.session;
    const doors=s&&Object.values(s.debugDoors());
    return s?.debugDriveState().canDrive && doors?.length>=2 && doors.every(d=>d.open===0 && d.target===0);
  });
  const result=await page.evaluate(async()=>{
    const s=window.__TGG_WORLD__.session;
    const data=s.debugQ046Mirrors();
    const pixels=async(png,u,v,rx,ry)=>{
      const img=new Image();img.src=png;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
      return Array.from(ctx.getImageData(Math.round(u*img.width)-rx,Math.round(v*img.height)-ry,rx*2+1,ry*2+1).data);
    };
    for(const row of data.frames){
      const [u,v]=row.lensUV;
      const c=[];
      for(const x of row.captures)c.push(await pixels(x.png,u,v,10,5));
      const primary=c[0].filter((_,i)=>i%4!==3);
      const alternate=c[1].filter((_,i)=>i%4!==3);
      row.centerRgb=primary.slice((5*21+10)*3,(5*21+11)*3);
      const countId=rgba=>{
        let hits=0;
        for(let i=0;i<rgba.length;i+=4)if(rgba[i]>245 && rgba[i+1]<12 && rgba[i+2]>145 && rgba[i+2]<175)hits++;
        return hits;
      };
      row.visibleInsidePixels=countId(await pixels(row.interiorVisibility,u,v,24,12));
      row.visibleOutsidePixels=row.exterior?countId(await pixels(row.exterior.id,.5,.5,24,12)):null;
      row.mirrorMaxDelta=primary.reduce((n,x,i)=>Math.max(n,Math.abs(x-alternate[i])),0);
      row.witnessRGB=[];
      for(const x of row.witnessFrames)row.witnessRGB.push((await pixels(x.png,.5,.5,0,0)).slice(0,3));
    }
    return data;
  });
  const {overview,frames,...meta}=result;
  await writeFile(join(out,'00-default-cockpit.png'),pngBytes(overview));
  const rows=[];
  for(const {captures,witnessFrames,interiorVisibility,exterior,...row} of frames){
    if(exterior)await writeFile(join(out,`${row.name}-exterior.png`),pngBytes(exterior.frame));
    for(const [i,cap] of captures.entries())await writeFile(join(out,`${row.name}-mirror-${i}.png`),pngBytes(cap.png));
    for(const [i,cap] of witnessFrames.entries())await writeFile(join(out,`${row.name}-direct-witness-${i}.png`),pngBytes(cap.png));
    rows.push({...row,draws:captures.map(x=>x.draws),poses:captures.map(x=>x.pose)});
  }
  await writeFile(join(out,'browser-receipt.json'),JSON.stringify({instrumented,errors,meta,rows},null,2));
  console.log('Q046_MIRRORS',JSON.stringify({instrumented,errors,meta,rows}));
  assert.equal(instrumented,1);assert.deepEqual(errors,[]);
  assert.deepEqual([meta.scene,meta.vehicle,meta.camera],['scene-airport','family-sedan','cockpit']);
  assert.deepEqual(rows.map(x=>x.name).sort(),['driver-wing','passenger-wing','rearview']);
  assert.deepEqual(meta.material,{type:'MeshStandardMaterial',textureType:'CubeTexture',staticFaces:6,isTarget:false});
  for(const x of rows){
    assert.ok(x.rearLocal<-2.7,'color panel is actually behind this vehicle');
    assert.deepEqual(x.poses[0],x.poses[1],'physical camera eye, orientation and lens must match');
    assert.deepEqual(x.poses[0].eye,meta.defaultPose.eye,'each inspection stays at the live driver eye');
    assert.ok(x.draws.every(n=>n>0),'each mirror face submitted actual geometry to the renderer');
    assert.ok(x.witnessRGB[0][0]>150 && x.witnessRGB[1][0]<100,'direct witness must see both distinctly different panel colors');
    assert.ok(x.mirrorMaxDelta<=1,'unchanged center crop at the matched driver-eye pose');
    if(x.name==='rearview') assert.ok(x.visibleInsidePixels>20,'actual rearview pixels visible from aimed cockpit');
    else assert.ok(x.visibleOutsidePixels>20,'modeled wing mirror visible from exterior witness view');
  }
  console.log('PASS_Q046_AUTHORED_MIRRORS_PRESENT_LIVE_REFLECTION_OPEN');
} finally { await browser.close(); }
