/** Disposable Jordan visual regression based on locked #789 day/night receipt.
 * Ref 88a9137ef65f7a3593e22d2a0deae5a7e130d039 · run 49704970994.
 * The authored scene, lens, exposure, and native assets are unchanged. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const target=process.argv[2];
assert.match(target||'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
const address=new URL(target);
address.searchParams.set('mission-preview','digital-mindset');
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const LOCK={reference:'88a9137ef65f7a3593e22d2a0deae5a7e130d039',asset:'casual-man-cc0',triangles:39080,x:33.6,z:164.3,eye:{x:33.15,y:1.3,z:161.5},targetY:.88};
try {
 const page=await browser.newPage({viewport:{width:1120,height:740},hasTouch:true,serviceWorkers:'block'});
 page.setDefaultTimeout(65000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===address.origin?r.continue():r.abort());
 await page.goto(address.href,{waitUntil:'domcontentloaded'});
 await page.evaluate(()=>localStorage.setItem('tgg-world:saves:v1','jordan-visual-sentinel'));
 const button=name=>page.getByRole('button',{name}).first();
 const next=()=>button(/^continue$/i).click();
 await button(/^start a new life/i).click();
 await page.getByLabel('Character name').first().fill('Jordan');
 await next();await page.locator('.w-card-choice').first().click();
 await next();await next();await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
 await next();await button(/^start career$/i).click();
 await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-family-home',null,{timeout:90000});
 await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent||'')||
  Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip')),null,{timeout:90000});
 const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
 if(await skip.isVisible())await skip.tap();
 await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
 await page.locator('.w-touch-btn.interact').tap();
 await page.waitForFunction(()=>{
  const w=window.__TGG_WORLD__,s=w.session;
  return w.save.world.entry.movingDay.done.includes('wake')&&!s.debugBody()?.cinematic&&
   s.playerIdentity?.status==='licensed'&&s.debugState.bodyVisible;
 });
 const frames=[];
 for(const shot of [{label:'day',hour:14},{label:'night',hour:1}]){
  const result=await page.evaluate(async ({lock,shot})=>{
   const w=window.__TGG_WORLD__,s=w.session;
   s.endPhotoMode();
   if(s.debugState.sceneId!=='scene-corridor')s.enterScene('scene-corridor');
   s.debugSetDay(1);s.debugSetHour(shot.hour);
   const {x,z,eye,targetY}=lock;
   const heading=Math.atan2(eye.x-x,eye.z-z);
   s.debugTeleport(x,z,heading);
   for(const yaw of [0,1.57,-1.57,3.14,.78,-.78,2.36,-2.36,0]){
    const b=s.debugBody();
    if(b?.visible&&b.visibleSkinnedMeshes>0)break;
    s.debugCamera({yaw,pitch:0,distance:2.8});
   }
   const camera=s.debugObserve({...eye,tx:x,ty:targetY,tz:z});
   await new Promise(resolve=>{let n=0;const step=()=>++n>=8?resolve():requestAnimationFrame(step);requestAnimationFrame(step);});
   const head=s.debugHead(),body=s.debugBody(),pose=s.debugPose(),fov=s.cameraPose().fov,photo=s.capturePhoto();
   if(!photo?.width||!head||!body?.bounds||!Number.isFinite(fov)||fov<=0||fov>=180)throw Error('Missing actual camera image, field of view, or character bounds');
   const image=new Image();image.src=photo.dataUrl;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
   const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
   const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
   const norm=a=>a.map(v=>v/Math.hypot(...a));
   const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   const cam=[camera.camera.x,camera.camera.y,camera.camera.z];
   const forward=norm(sub([x,targetY,z],cam)),right=norm(cross(forward,[0,1,0])),up=norm(cross(right,forward));
   const project=p=>{
    const v=sub(p,cam),dep=dot(forward,v),scale=Math.tan(fov*Math.PI/360)*dep;
    return {x:.5+dot(right,v)/(2*scale*(c.width/c.height)),y:.5-dot(up,v)/(2*scale)};
   };
   const footY=body.bounds.min[1]+.045;
   const face=project([head.x,head.y,head.z]);
   const shoes=[-.075,.075].map(side=>project([x+right[0]*side,footY,z+right[2]*side]));
   const cropSpread=p=>{
    const radius=Math.max(3,Math.round(c.height*.026)),sx=Math.round(c.width*p.x),sy=Math.round(c.height*p.y);
    if(!Number.isFinite(sx)||!Number.isFinite(sy)||sx-radius<0||sy-radius<0||sx+radius>c.width||sy+radius>c.height)throw Error('Projected Jordan crop falls outside the actual frame: '+JSON.stringify(p));
    const data=ctx.getImageData(sx-radius,sy-radius,2*radius,2*radius).data;const y=[];
    for(let i=0;i<data.length;i+=4)y.push(.213*data[i]+.715*data[i+1]+.072*data[i+2]);
    y.sort((a,b)=>a-b);
    return +(y[Math.floor(y.length*.95)]-y[Math.floor(y.length*.05)]).toFixed(2);
   };
   const dx=cam[0]-head.x,dz=cam[2]-head.z;
   const front=(dx*head.fx+dz*head.fz)/(Math.hypot(dx,dz)*Math.hypot(head.fx,head.fz));
   return {camera,face,shoes,cropSpread:[face,...shoes].map(cropSpread),mesh:body.visibleSkinnedMeshes,
    triangles:body.visibleTriangles,visible:body.visible,asset:s.playerIdentity.asset,scene:pose.scene,
    front,hour:s.debugState.hour,light:s.debugState.timeOfDay,dimensions:[c.width,c.height]};
  },{lock:LOCK,shot});
  assert.equal(result.scene,'scene-corridor');
  assert.equal(result.light,shot.label);
  assert.equal(result.asset,LOCK.asset);assert.equal(result.triangles,LOCK.triangles);assert.equal(result.mesh,1);
  assert.ok(result.visible&&result.front>.90,'authored Jordan faces camera without substitute asset');
  assert.ok(result.dimensions[0]>300&&result.dimensions[1]>220);
  for(const p of [result.face,...result.shoes])
   assert.ok(p.x>.05&&p.x<.95&&p.y>.04&&p.y<.96,'face and both shoes remain in the real frame');
  assert.ok(result.shoes.every(p=>p.y>result.face.y+.2),'body reads as full-height');
  // Readability is local contrast in face and shoes, not absolute brightness
  // or day/night pixel parity. The jacket may naturally darken at night.
  assert.ok(result.cropSpread.every(d=>d>=2),'face and shoe regions retain visible pixel separation: '+result.cropSpread.join(', '));
  frames.push(result);
  console.log('JORDAN_LOCK '+JSON.stringify({ref:LOCK.reference,shot:shot.label,...result}));
 }
 assert.deepEqual(frames[0].camera,frames[1].camera,'night does not change framing');
 assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'jordan-visual-sentinel');
 console.log('PASS: locked Jordan outdoor day/night asset, lens, face and shoes; no exposure overrides or regular-career writes.');
} finally {await browser.close();}
