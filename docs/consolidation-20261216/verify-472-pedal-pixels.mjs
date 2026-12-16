import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, realpath, stat, writeFile, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TREE='17a98b6d4cb41bdc413a8b5384c78b7d23b1dd2f';
const hashes={
  'body-preview.html':'ac6e98f7a4b47908994049c156cb468be036b97e07594b64596db6fbad800a18',
  'src/world/game/body-preview.js':'6530136c8ff80f341b42a306e86f941a8c07fbc70349f6afaa6d5feae5c8cb56',
  'src/world/game/class-cabin.js':'cc94ce50f4055922ab519716749c3f6540dac9abad15a231f9e20688769e210c',
  'src/world/game/vehicle-bodies.js':'a69ce1e1c0b622c156ca532bcb3dca06b47d96c87f9983475e77777e3dad8a47',
  'src/world/game/vehicle-config.js':'d7034725737892626dccb08d65b607cf89380db250aaef45adf970cd4737ba37',
  'package-lock.json':'6cb1650e8b280bb2a96332e654387dcddd3f711e9d89727b1358436e9f1cef4a',
};
const [worldArg,out,binary]=process.argv.slice(2);
assert.ok([worldArg,out,binary].every(x=>x&&isAbsolute(x)),'usage: <absolute world> <new private output> <installed Chrome/Chromium>');
assert.deepEqual(Object.keys(networkInterfaces()).sort(),['lo'],'loopback-only network namespace required');
const world=await realpath(worldArg);
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',['-C',world,...args],{encoding:'utf8',env:{...process.env,GIT_NO_LAZY_FETCH:'1'}}).trim();
assert.equal(git('write-tree'),TREE,'wrong isolated Git index');
// The existing runner prebuild rewrites this tracked derivative only.
git('diff','--quiet','--',':(top)',':(top,exclude,literal)world/public/game-runtime.js');
for(const [path,h] of Object.entries(hashes)) assert.equal(sha(await readFile(join(world,path))),h,path);

const allowed=new Map([
  ['/opt/google/chrome/google-chrome','Google Chrome'],
  ['/usr/local/share/chromium/chrome-linux/chrome','Chromium'],
]);
const executablePath=await realpath(binary),product=allowed.get(executablePath);
assert.ok(product,'runner-installed browser not allowlisted');
const st=await stat(executablePath);
assert.ok(st.isFile()&&st.uid===0&&(st.mode&0o022)===0&&(st.mode&0o111)!==0,'unsafe browser file');
const versionText=execFileSync(executablePath,['--version'],{encoding:'utf8',timeout:10000,env:{HOME:process.env.HOME,PATH:'/usr/bin:/bin'}}).trim();
const match=/^(Chromium|Google Chrome) (\d+\.\d+\.\d+\.\d+)(?:\s|$)/u.exec(versionText);
assert.equal(match?.[1],product);
const version=match[2];

await mkdir(out,{mode:0o700}); // must be new
const sourceRequire=createRequire(join(world,'package.json'));
const {chromium}=sourceRequire('playwright');
const playwright=sourceRequire('playwright/package.json').version;
const vite=await import(pathToFileURL(join(dirname(sourceRequire.resolve('vite/package.json')),'dist/node/index.js')).href);
const server=await vite.createServer({configFile:false,root:world,cacheDir:join(out,'vite-cache'),logLevel:'warn',
  server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false}});
const result={tree:TREE,sourceSHA256:hashes,scope:'Intact factory model in body-preview with diagnostic footwell camera only; not in-game driver camera, pedal animation, toe contact, or physical Android.',
  browser:{executablePath,product,version,playwright},viewport:[1000,700],externalAttempts:[],blockedLocalWebSockets:[],pageErrors:[],models:[],pass:false};
let browser;
try {
  await server.listen();
  const pin=server.httpServer?.address();
  assert.ok(pin?.address==='127.0.0.1'&&Number.isInteger(pin.port));
  const origin='http://127.0.0.1:'+pin.port;
  browser=await chromium.launch({executablePath,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update']});
  assert.equal(browser.version(),version);
  for(const body of ['suv','pickup']){
    const ctx=await browser.newContext({viewport:{width:1000,height:700},deviceScaleFactor:1,serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url());
        if(['data:','blob:'].includes(url.protocol))return route.continue();
        if(url.origin!==origin||!['GET','HEAD'].includes(req.method())){
          result.externalAttempts.push({body,url:url.href});return route.abort();
        }
        if(req.resourceType()==='media')return route.abort();
        return route.continue();
      });
      await ctx.routeWebSocket('**/*',socket=>{
        const url=new URL(socket.url());
        if(url.hostname==='127.0.0.1'&&url.port===String(pin.port))result.blockedLocalWebSockets.push(url.href);
        else result.externalAttempts.push({body,url:url.href});
        return socket.close();
      });
      const page=await ctx.newPage();
      page.setDefaultTimeout(35000);
      page.on('pageerror',err=>result.pageErrors.push({body,message:err.message}));
      const response=await page.goto(origin+'/body-preview.html?body='+body+'&view=inside',{waitUntil:'domcontentloaded'});
      assert.ok(response?.ok(),'body preview response failed');
      await page.waitForFunction(()=>Boolean(window.__BODY_PREVIEW__?.renderer?.domElement?.width));
      const data=await page.evaluate(async body=>{
        const {camera,scene,vehicle,renderer}=window.__BODY_PREVIEW__;
        const gl=renderer.getContext(),cv=renderer.domElement,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        if(gl.isContextLost()||!gl.getContextAttributes()?.preserveDrawingBuffer||w!==1000||h!==700)throw Error('Invalid WebGL canvas');
        const names=[body+'-brake-pedal',body+'-accelerator-pedal'],pads=names.map(x=>vehicle.getObjectByName(x));
        const controls=vehicle.userData.controls;
        if(vehicle.userData.vehicleId!==body||vehicle.userData.body!=='class-shell'||
          pads.some(p=>!p?.isMesh||!p.visible||!p.geometry||p.children.filter(c=>c.isMesh).length<4)||
          pads[0]===pads[1]||pads[0]!==controls?.brakePedal||pads[1]!==controls?.accelerator)throw Error('Wrong factory body/controls');
        for(const pad of pads)for(let n=pad;n;n=n.parent)if(!n.visible)throw Error('Pedal or ancestor hidden before proof');
        vehicle.updateMatrixWorld(true);
        const vec=(x,y,z)=>camera.position.clone().set(x,y,z);
        const centers=pads.map(p=>p.getWorldPosition(vec(0,0,0)));
        if(centers[0].distanceTo(centers[1])<.12)throw Error('Overlapping control centers');
        const mid=centers[0].clone().add(centers[1]).multiplyScalar(.5);
        // Reuse the preview's already loaded Three module only for supplemental
        // cast diagnostics. Its availability never changes the pixel verdict.
        let ray=null;
        try{
          const threeURL=performance.getEntriesByType('resource').map(e=>e.name).find(name=>{
            const u=new URL(name,location.href);
            return u.origin===location.origin&&/\/(three(?:\.module)?)\.js$/u.test(u.pathname);
          });
          if(threeURL){const m=await import(threeURL);if(m.Raycaster)ray=new m.Raycaster();}
        }catch{}
        // Measured metres relative to the real pedal centers, all behind the
        // pads and low in the cabin. Fixed views, never alter near plane or shell.
        // Exact factory geometry calibration found the SUV seat first on
        // the old views and the pedals first at footwell-low for both classes.
        const views=[
          ['footwell-low',0,.08,-.49],['footwell-low-inboard',.12,.12,-.54],
          ['knees-mid',.02,.37,-.56],['knees-inboard',.10,.31,-.51],['knees-outboard',-.10,.30,-.54],
          ['footwell-low-outboard',-.11,.13,-.55],
          ['low-center',0,.18,-.52],['mid-center',0,.32,-.74],['low-inboard',.17,.20,-.65],
          ['low-outboard',-.15,.24,-.68],['higher-inboard',.16,.46,-.92],
          ['driver-side-back',-.10,.24,-.82],['center-back',.035,.18,-.80],
        ];
        const castPad=(pad,index)=>{
          if(!ray)return null;
          const b=pad.geometry.boundingBox;
          const points=[[.5,.5],[.31,.37],[.69,.61]];
          return points.map(([x,y])=>{
            const local=vec(b.min.x+x*(b.max.x-b.min.x),b.min.y+y*(b.max.y-b.min.y),b.min.z);
            const target=pad.localToWorld(local);
            const distance=target.distanceTo(camera.position);
            ray.set(camera.position,target.clone().sub(camera.position).normalize());
            ray.near=camera.near;ray.far=distance+.04;
            const hits=ray.intersectObject(vehicle,true).filter(hit=>{
              for(let obj=hit.object;obj;obj=obj.parent)if(!obj.visible)return false;
              // Paper-thin transparencies can intersect a ray without masking pixels.
              const m=Array.isArray(hit.object.material)?hit.object.material[hit.face?.materialIndex??0]:hit.object.material;
              return !m?.transparent||(m.opacity??1)>.80;
            });
            const h=hits[0];
            let own=false;
            for(let obj=h?.object;obj;obj=obj.parent)if(obj===pad){own=true;break;}
            return h?{pad:names[index],own,nearest:h.object.name||h.object.type,
              nearParent:h.object.parent?.name||null,distance:Number(h.distance.toFixed(3))}:null;
          });
        };
        const read=()=>{
          renderer.render(scene,camera);
          const a=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
          if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Bad GPU evidence buffer');
          return a;
        };
        const delta=(a,b,i)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
        const bounds=pad=>{
          const points=[];
          for(const mesh of [pad,...pad.children.filter(x=>x.isMesh)]){
            mesh.geometry.computeBoundingBox();
            const b=mesh.geometry.boundingBox;
            for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
              const q=mesh.localToWorld(vec(x,y,z)).project(camera);
              points.push([(q.x+1)*w/2,(q.y+1)*h/2,q.z]);
            }
          }
          if(points.some(r=>!r.every(Number.isFinite)||r[2]<=-1||r[2]>=1))return null;
          const l=Math.floor(Math.min(...points.map(p=>p[0]))),r=Math.ceil(Math.max(...points.map(p=>p[0])));
          const b=Math.floor(Math.min(...points.map(p=>p[1]))),t=Math.ceil(Math.max(...points.map(p=>p[1])));
          return l>=3&&b>=3&&r<=w-3&&t<=h-3&&r-l>=8&&t-b>=8?{l,r,b,t,area:(r-l)*(t-b)}:null;
        };
        const attribute=(full,off,box,name)=>{
          let light=Infinity,dark=-Infinity,loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
          const mask=new Set();
          for(let y=box.b;y<box.t;y++)for(let x=box.l;x<box.r;x++){
            const p=w*y+x,i=p*4;
            if(delta(full,off,i)<12)continue;
            mask.add(p);
            const luma=.2126*full[i]+.7152*full[i+1]+.0722*full[i+2];
            light=Math.min(light,luma);dark=Math.max(dark,luma);
            loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);
          }
          const pixels=mask.size,coverage=pixels/box.area,contrast=pixels?dark-light:0;
          const span=pixels?[hiX-loX+1,hiY-loY+1]:[0,0];
          return {name,pixels,coverage,contrast,span,box,mask,visible:pixels>=90&&coverage>=.12&&contrast>=12&&span.every(n=>n>=7)};
        };
        const attempts=[];
        let best=null, score=-1;
        for(const [view,x,y,z] of views){
          camera.position.copy(mid).add(vec(x,y,z));
          camera.lookAt(mid);
          camera.updateMatrixWorld(true);
          const boxes=pads.map(bounds),rays=pads.map(castPad);
          if(boxes.some(x=>!x)){attempts.push({view,failure:'full pad box not in frame',boxes,rays});continue;}
          const full=read();
          const results=pads.map((pad,i)=>{
            let without;
            try{pad.visible=false;without=read();}finally{pad.visible=true;}
            return attribute(full,without,boxes[i],names[i]);
          });
          const restored=read();
          let restoredDifferences=0;
          for(let i=0;i<full.length;i+=4)if(delta(full,restored,i)>2)restoredDifferences++;
          const shared=[...results[0].mask].filter(x=>results[1].mask.has(x)).length/Math.max(1,Math.min(results[0].pixels,results[1].pixels));
          const bothVisible=results.every(x=>x.visible)&&shared<.08&&restoredDifferences===0;
          const info={view,eye:camera.position.toArray(),aim:mid.toArray(),centers:centers.map(p=>p.toArray()),
            near:camera.near,fov:camera.fov,restoredDifferences,shared,bothVisible,rays,pads:results.map(({mask,...x})=>x)};
          attempts.push(info);
          const n=results.reduce((sum,x)=>sum+x.pixels,0);
          if(n>score||bothVisible){score=n;best={info,rawIntactPNG:cv.toDataURL('image/png')};}
          if(bothVisible)break;
        }
        if(pads.some(p=>!p.visible))throw Error('Unrestored diagnostic control');
        return {attempts,best};
      },body);
      const model={body,attempts:data.attempts,result:data.best?.info??null};
      const pngText=data.best?.rawIntactPNG;
      if(pngText){
        const m=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/u.exec(pngText);
        assert.ok(m,'invalid PNG payload');
        const b=Buffer.from(m[1],'base64');
        assert.deepEqual([...b.subarray(0,8)],[137,80,78,71,13,10,26,10]);
        assert.equal(b.readUInt32BE(16),1000);assert.equal(b.readUInt32BE(20),700);
        const name=body+(model.result?.bothVisible?'-intact-footwell.png':'-intact-unqualified.png');
        await writeFile(join(out,name),b,{flag:'wx',mode:0o600});
        model.png={name,sha256:sha(b),bytes:b.length};
      }
      result.models.push(model);
      // Hosted logs retain per-view numbers even when artifact upload is unavailable.
      for(const a of model.attempts) console.log('PEDAL_VIEW '+JSON.stringify({
        class:body,view:a.view,failure:a.failure??null,pads:a.pads?.map(p=>({
          name:p.name,pixels:p.pixels,coverage:Number(p.coverage.toFixed(4)),
          contrast:Number(p.contrast.toFixed(2)),span:p.span,visible:p.visible,
        }))??null,shared:a.shared??null,restored:a.restoredDifferences??null,rays:a.rays??null,
      }));
    }finally{await ctx.close();}
  }
  result.pass=result.externalAttempts.length===0&&result.pageErrors.length===0&&result.models.length===2&&
    result.models.every(x=>x.result?.bothVisible&&x.png);
  if(!result.pass)process.exitCode=1;
}catch(error){result.error=String(error?.stack??error);process.exitCode=1;}
finally{
  if(browser)await browser.close().catch(()=>{});
  await server.close().catch(()=>{});
  await writeFile(join(out,'pedal-pixel-receipt.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({scope:result.scope,pass:result.pass,models:result.models.map(x=>({body:x.body,png:x.png?.name,visible:x.result?.bothVisible}))}));
}
