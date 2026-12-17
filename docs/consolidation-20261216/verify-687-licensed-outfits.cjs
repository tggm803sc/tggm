#!/usr/bin/env node
'use strict';
// Standalone QA only, no game/runtime changes. Run from the candidate world/ with Playwright available.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile, mkdir, writeFile, realpath, stat } = require('node:fs/promises');
const { resolve, join, relative, isAbsolute, sep, extname } = require('node:path');
const { createRequire } = require('node:module');
const { networkInterfaces } = require('node:os');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const SOURCE_TREE='f9ca8d0f0b37c0262716a979771b0250698fbed9';
// Center both Photo Mode lenses on unobstructed Studio floor: the z+ lens
// stops before the console at z=3.2; the z- lens stays inside north wall z=-6.5.
const FRAME={scene:'scene-studio',spawn:{x:0,z:-1.4,heading:0},hour:12,
  cameras:{front:{yaw:Math.PI,pitch:.04,distance:3.65},rear:{yaw:0,pitch:.04,distance:3.65}}};
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2',
  '.wasm':'application/wasm','.webmanifest':'application/manifest+json'};

const PALETTES = [
  ['street', null],
  ['chester-varsity', 'Chester Varsity'],
  ['studio-slate', 'Studio Slate'],
  ['stage-cream', 'Stage Cream'],
];
const ID = 'casual-man-cc0';
const FULL_CC0_SHA = 'c41f2bfc62b03a8dd8fbae37d201d4c73bba3806678984c6895f59a7cbf22c4f';
const ASSET = /\/casual-man-(?:mobile|rigged)(?:-[\w-]+)?\.glb$/i;
const sha = b => createHash('sha256').update(b).digest('hex');

async function exact(url, type) {
  const r = await fetch(url, { redirect:'error', credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(10_000) });
  assert.ok(r.ok, 'Required build file unavailable: '+url.pathname);
  return r[type]();
}

async function setup() {
  const [dist,carrier,tree,proofDir,executable,product,version]=process.argv.slice(2);
  assert.match(carrier ?? '',/^[0-9a-f]{40}$/,'Expected full carrier SHA from outer workflow');
  assert.equal(tree,SOURCE_TREE,'Wrong exact reviewed source tree');
  assert.deepEqual(Object.keys(networkInterfaces()).sort(),['lo'],'Refusing outside the loopback-only network namespace');
  const trusted=new Map([['/usr/local/share/chromium/chrome-linux/chrome','Chromium'],['/opt/google/chrome/google-chrome','Google Chrome']]);
  assert.ok(trusted.has(executable) && trusted.get(executable)===product && /^\d+\.\d+\.\d+\.\d+$/.test(version||''),'Untrusted runner browser');
  const root=await realpath(resolve(dist));
  assert.equal(root,join(await realpath(process.cwd()),'dist'),'Only the verified checkout World Vite dist may be served');
  assert.ok(proofDir && isAbsolute(proofDir),'Private ephemeral output directory required');
  assert.equal(resolve(proofDir),join(await realpath(__dirname),'outfit-687-evidence'),'Keep PNGs beside the private copy of the fixture');
  await mkdir(proofDir,{mode:0o700}); // Fresh, inaccessible to other users; never upload from here.
  const output=await realpath(proofDir);
  const server=createServer(async(req,res)=>{
    try{
      if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405).end();return; }
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(x=>x.startsWith('.'))) { res.writeHead(400).end();return; }
      const file=await realpath(resolve(root,'.'+pathname));
      const inside=relative(root,file);
      if (inside==='..'||inside.startsWith('..'+sep)||isAbsolute(inside)) { res.writeHead(403).end();return; }
      const info=await stat(file);
      if(!info.isFile()){res.writeHead(404).end();return;}
      res.writeHead(200,{'Content-Type':MIME[extname(file)]||'application/octet-stream','Content-Length':info.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch{if(!res.headersSent)res.writeHead(404).end();else res.destroy();}
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  try {
    const base=new URL('http://127.0.0.1:'+server.address().port+'/world.html');
    const html=await exact(base,'text');
    const asset=[...html.matchAll(/\bsrc=['"](\.\/assets\/world-[\w-]+\.js)['"]/g)];
    assert.equal(asset.length,1,'Missing or ambiguous production entry module');
    const module=new URL(asset[0][1],base);
    const world=sha(Buffer.from(await exact(module,'arrayBuffer')));
    return {base,output,executable,product,version,server,world,module:module.pathname,html:sha(Buffer.from(html)),carrier,tree};
  } catch(e) { await new Promise(ok=>server.close(ok));throw e; }
}

// Same camera as the game's Photo Mode; compute semantic ROIs from the
// actual visible skinned bounds + the observed lens, not guessed pixels.
function regions(shot,which){
  const [min,max]=[shot.body.bounds.min,shot.body.bounds.max];
  const eye=shot.camera.pos,target=shot.camera.target;
  const subtract=(a,b)=>a.map((n,i)=>n-b[i]);
  const dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const len=Math.hypot(...a);assert.ok(len>0.1);return a.map(n=>n/len);};
  const forward=unit(subtract(target,eye)),right=unit(cross(forward,[0,1,0])),up=cross(right,forward);
  const lens=Math.tan(shot.camera.fov*Math.PI/360), aspect=shot.image.width/shot.image.height;
  const project=p=>{
    const v=subtract(p,eye),distance=dot(v,forward);
    assert.ok(distance>0.1,'Projected avatar is behind camera');
    return [0.5+0.5*dot(v,right)/(distance*lens*aspect),0.5-0.5*dot(v,up)/(distance*lens)];
  };
  const center=[0,0,0].map((_,i)=>(min[i]+max[i])/2);
  const h=max[1]-min[1];assert.ok(h>=1.25 && h<=2.3,'Unexpected skinned height');
  const full=[];
  for(const x of [min[0],max[0]])for(const y of [min[1],max[1]])for(const z of [min[2],max[2]])full.push(project([x,y,z]));
  const [top,bottom]=[Math.min(...full.map(p=>p[1])),Math.max(...full.map(p=>p[1]))];
  const [left,rightEdge]=[Math.min(...full.map(p=>p[0])),Math.max(...full.map(p=>p[0]))];
  const projected={left,top,right:rightEdge,bottom,height:bottom-top,width:rightEdge-left};
  assert.ok(left>.025 && rightEdge<.975 && top>.025 && bottom<.975 && bottom-top>.36,
    'Cannot prove unobstructed full-body frame: '+JSON.stringify({
      view:which,projected,actualCamera:shot.camera,player:shot.pose.player,bodyBounds:shot.body.bounds,
      image:{width:shot.image.width,height:shot.image.height}
    }));
  const cut=(band,offset,width,height)=>{
    const y=min[1]+band*h, axis=right.slice();
    const points=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([dx,dy])=>{
      const p=[center[0],y+dy*height/2,center[2]];
      return project(p.map((n,i)=>n+axis[i]*(offset+dx*width/2)));
    });
    const x=Math.min(...points.map(p=>p[0])),t=Math.min(...points.map(p=>p[1]));
    const w=Math.max(...points.map(p=>p[0]))-x,b=Math.max(...points.map(p=>p[1]));
    assert.ok(x>=0&&t>=0&&x+w<=1&&b<=1&&w>.006&&b-t>.009,'Unusable projected ROI');
    return [x,t,w,b-t];
  };
  return which==='front' ? { face:cut(.902,0,.105,.135), background:cut(.63,.60,.12,.16) } :
    { jacket:cut(.687,0,.20,.21), denim:cut(.342,-.105,.09,.15), background:cut(.63,.60,.12,.16) };
}

async function newCareer(page, label, name) {
  const use = (text) => page.getByRole('button',{name:text,exact:typeof text==='string'}).first().click();
  await use(/^start a new life/i);
  await page.getByLabel('Character name').first().fill(name);
  const picker=page.getByRole('combobox',{name:'Outfit colourway'});
  await picker.waitFor();
  if (label) await picker.selectOption({label});
  assert.equal(await picker.inputValue(),PALETTES.find(([,name])=>name===label)[0],'Picker did not select exact catalog ID');

  const advance=()=>use(/^continue$/i);
  await advance();
  await page.getByRole('group',{name:'Background options'}).getByRole('button').first().click();
  await advance();
  await page.getByRole('group',{name:'Origin options'}).getByRole('button').filter({hasText:'Leaving parents'}).click();
  await advance();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await advance();
  await use(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-family-home',null,{timeout:90_000});
}
async function snapshot(page,ctx,outfit,tag,view){
  const cap=await page.evaluate(async ({f,view,outfit,id})=>{
    const game=window.__TGG_WORLD__, s=game?.session;
    const frameWait=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    if(!s)throw Error('No real playable session');
    if(s.debugBody()?.cinematic)game.skipCinematic();
    s.applyProfile('pc-high');
    const entry=s.enterScene(f.scene,{spawn:f.spawn});
    if(!entry?.ok)throw Error('Source-specified scene not staged');
    s.debugSetHour(f.hour);
    if(s.debugBody()?.cinematic)game.skipCinematic();
    const end=performance.now()+25_000;
    while(performance.now()<end){
      const b=s.debugBody();
      if(s.playerIdentity.status==='licensed'&&b?.visible&&b.visibleSkinnedMeshes>0&&!b.cinematic)break;
      await frameWait();
    }
    if(!s.startPhotoMode()?.ok)throw Error('Photo mode unavailable');
    try{
      s.setPhotoPose(f.cameras[view]);
      for(let i=0;i<50;i++)await frameWait();
      const body=s.debugBody(),identity=s.playerIdentity,pose=s.debugPose(),save=game.save,camera=s.cameraPose(),graphics=s.graphics();
      if(identity.status!=='licensed'||identity.asset!==id||identity.variant!=='full'||!body?.visible||body.visibleSkinnedMeshes<1||body.visibleTriangles<1000)
        throw Error('Visible full licensed skinned rig not proven');
      const avatar=save.profile.avatar;
      if(avatar.outfit!==outfit)
        throw Error('Saved palette mismatch: expected '+outfit+', observed '+String(avatar.outfit));
      // playerOutfit is the legacy modular cast mesh id, not the licensed rig's
      // jacket/denim colorway. Check it without conflating the two namespaces.
      const castOutfit=s.playerOutfit;
      if(typeof castOutfit!=='string'||avatar.castOutfit!==castOutfit)
        throw Error('Saved modular cast outfit does not match the live cast getter');
      if(pose.scene!==f.scene||pose.mode!=='foot'||Math.hypot(pose.player.x-f.spawn.x,pose.player.z-f.spawn.z)>.15)
        throw Error('Not at the source-specified foot-mode pose');
      const spacing=Math.hypot(camera.pos[0]-camera.target[0],camera.pos[2]-camera.target[2]);
      const expectedSpacing=f.cameras[view].distance*Math.cos(f.cameras[view].pitch);
      if(Math.abs(spacing-expectedSpacing)>.09||Math.abs(camera.fov-40)>.1)
        throw Error('Photo camera clipped or unsettled: '+JSON.stringify({
          view,spacing,expectedSpacing,camera,player:pose.player,bodyBounds:body.bounds
        }));
      const image=s.capturePhoto({filter:'none'});
      if(!image?.dataUrl?.startsWith('data:image/png;base64,'))throw Error('No rendered game framebuffer PNG');
      return {identity,body,pose,camera,graphics:{profile:graphics.profile,pixelRatio:graphics.pixelRatio},
        profile:{id:save.profile.id,name:save.profile.name,outfit:avatar.outfit,castOutfit},image};
    }finally{s.endPhotoMode();}
  },{f:FRAME,view,outfit,id:ID});
  const png=Buffer.from(cap.image.dataUrl.split(',')[1],'base64');
  assert.ok(cap.image.width>250&&cap.image.height>250&&png.length>5000,'Blank or undersized game frame');
  const file=outfit+'-'+view+tag+'.png';
  await writeFile(join(ctx.output,file),png,{mode:0o600});
  return {...cap,view,file,sha256:sha(png),rois:regions(cap,view)};
}

async function delta(page,a,b,rois){
  return page.evaluate(async ({a,b,rois})=>{
    async function pixels(src){
      const i=new Image();i.src=src;await i.decode();
      const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d',{willReadFrequently:true});
      g.drawImage(i,0,0);return {w:i.width,h:i.height,p:g.getImageData(0,0,i.width,i.height).data};
    }
    const [x,y]=await Promise.all([pixels(a),pixels(b)]);
    if(x.w!==y.w||x.h!==y.h)throw Error('mismatched screenshots');
    const d={}, colours=new Set();
    for(let n=0;n<x.p.length;n+=48) colours.add((y.p[n]<<16)|(y.p[n+1]<<8)|y.p[n+2]);
    if(colours.size<48)throw Error('blank or near-flat render');
    for(const [name,[left,top,width,height]] of Object.entries(rois)){
      let count=0,sum=0;
      for(let iy=Math.floor(top*x.h);iy<Math.floor((top+height)*x.h);iy++)
        for(let ix=Math.floor(left*x.w);ix<Math.floor((left+width)*x.w);ix++){
          const k=(iy*x.w+ix)*4;
          sum+=(Math.abs(x.p[k]-y.p[k])+Math.abs(x.p[k+1]-y.p[k+1])+Math.abs(x.p[k+2]-y.p[k+2]))/3;
          count++;
        }
      if(count<25)throw Error('unusable ROI: '+name);
      d[name]=sum/count;
    }
    return d;
  },{a:a.image.dataUrl,b:b.image.dataUrl,rois});
}

function matchPose(a,b) {
  for(const key of ['x','y','z']){
    assert.ok(Math.abs(a.pose.camera[key]-b.pose.camera[key])<=0.025,'Actual camera differs '+key);
    assert.ok(Math.abs(a.pose.player[key]-b.pose.player[key])<=0.025,'Actual player differs '+key);
  }
  assert.equal(a.identity.variant,b.identity.variant,'Asset variant changed');
  assert.equal(a.profile.castOutfit,b.profile.castOutfit,'Modular mesh outfit changed between colorways');
  assert.deepEqual(a.graphics,b.graphics,'Graphics profile did not stay locked');
  assert.equal(a.image.width,b.image.width); assert.equal(a.image.height,b.image.height);
  assert.ok(Math.abs(a.pose.player.heading-b.pose.player.heading)<=0.02,'Player heading differs');
  assert.equal(a.body.visibleSkinnedMeshes,b.body.visibleSkinnedMeshes);
  assert.equal(a.body.visibleTriangles,b.body.visibleTriangles);
}

(async()=>{
  const cfg=await setup();
  const req=createRequire(resolve('package.json'));
  let browser;const outcomes=[];const baseline={};
  try{
    const {chromium}=req('playwright');
    browser=await chromium.launch({headless:true,executablePath:cfg.executable,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--disable-background-networking','--disable-component-update','--no-first-run']});
    assert.equal(browser.version(),cfg.version,'Playwright connected to a different browser version');
    for(const [outfit,label] of PALETTES){
      const c=await browser.newContext({viewport:{width:1100,height:760},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
      try{
        const blocked=[],errors=[],requests=[],failed=[];
        await c.routeWebSocket(/.*/,ws=>{blocked.push('websocket');ws.close();});
        await c.addInitScript(()=>{
          for(const name of ['RTCPeerConnection','webkitRTCPeerConnection','WebTransport','Worker','SharedWorker'])
            if(name in window)Object.defineProperty(window,name,{value:undefined,configurable:false});
        });
        await c.route('**/*',route=>{
          const r=route.request(),u=new URL(r.url());
          if(['data:','blob:'].includes(u.protocol))return route.continue();
          if(u.origin!==cfg.base.origin || !['GET','HEAD'].includes(r.method())){
            blocked.push({origin:u.origin,path:u.pathname,method:r.method()});return route.abort();
          }
          return route.continue();
        });
        const page=await c.newPage();page.setDefaultTimeout(30_000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{if(m.type()==='error'||/THREE\.WebGLProgram.*(?:shader|error)/i.test(m.text()))errors.push(m.text());});
        page.on('response',r=>{
          const path=new URL(r.url()).pathname;
          if(ASSET.test(path))requests.push(r);
          if(r.status()>=400 && /\.(?:glb|gltf|js|css|png|jpe?g|webp)$/i.test(path))failed.push({path,status:r.status()});
        });
        await page.goto(cfg.base.href,{waitUntil:'domcontentloaded'});
        assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),null,'Context is not an empty synthetic browser');
        const name='QA '+outfit;
        await newCareer(page,label,name);
        const shots={};
        for(const view of ['front','rear'])shots[view]=await snapshot(page,cfg,outfit,'',view);
        assert.equal(shots.front.profile.name,name,'Unexpected save');
        assert.ok(shots.front.profile.id);
        const glbs=await Promise.all(requests.filter(r=>r.ok() && /casual-man-rigged/i.test(new URL(r.url()).pathname)).map(async r=>({path:new URL(r.url()).pathname,sha256:sha(await r.body())})));
        assert.ok(glbs.some(r=>r.sha256===FULL_CC0_SHA),'Rendered rig does not match documented CC0 asset bytes');
        await page.reload({waitUntil:'domcontentloaded'});
        await page.getByRole('button',{name:/^continue\b/i}).first().click();
        await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session),null,{timeout:90_000});
        const frames={};
        for(const view of ['front','rear']){
          const shot=shots[view],reload=await snapshot(page,cfg,outfit,'-continued',view);
          assert.deepEqual(reload.profile,shot.profile,'Did not restore same synthetic career and outfit');
          matchPose(shot,reload);
          const continued=await delta(page,shot,reload,shot.rois);
          for(const v of Object.values(continued))assert.ok(v<=7,'Continue render differs too much from original');
          const control=baseline[view]||shot;
          matchPose(control,shot);
          const d=await delta(page,control,shot,control.rois);
          if(label){
            assert.ok(d.background<=5,'Background changed too much; invalid match');
            if(view==='front')assert.ok(d.face<=7,'Face changed too much; possible mask leakage');
            if(view==='rear'){
              assert.ok(d.jacket>=Math.max(4,2*(baseline[view].noise.jacket||0)),'No meaningful jacket difference');
              assert.ok(d.denim>=Math.max(2,2*(baseline[view].noise.denim||0)),'No meaningful denim difference');
            }
          }else baseline[view]={...shot,noise:continued};
          frames[view]={png:shot.file,sha256:shot.sha256,continued:reload.file,continuedSha256:reload.sha256,
            camera:shot.camera,graphics:shot.graphics,bodyBounds:shot.body.bounds,rois:shot.rois,diff:d,repeatNoise:continued};
        }
        assert.deepEqual(blocked,[],'Unexpected outbound requests were blocked');
        assert.deepEqual(errors,[],'Browser/asset/shader errors');
        assert.deepEqual(failed,[],'Failed core/GLB/image requests');
        outcomes.push({outfit,castOutfit:shots.front.profile.castOutfit,identity:shots.front.identity,skinnedMeshes:shots.front.body.visibleSkinnedMeshes,glbs,frames,syntheticContinue:true});
      }finally{await c.close();}
    }
    const report={scope:'Loopback fixed-camera visual QA; no Windows/device/public sign-off. Review framing and actual palette hues before final visual acceptance.',
      carrier:cfg.carrier,tree:cfg.tree,worldHtmlSha256:cfg.html,worldModule:cfg.module,worldModuleSha256:cfg.world,
      browser:cfg.product+' '+cfg.version,playwright:req('playwright/package.json').version,frame:FRAME,outcomes};
    const json=JSON.stringify(report,null,2)+'\n';
    await writeFile(join(cfg.output,'receipt.json'),json,{mode:0o600});
    console.log('OUTFIT_687_MEASUREMENTS '+JSON.stringify(report));
  }finally{if(browser)await browser.close();await new Promise(ok=>cfg.server.close(ok));}
})().catch(e=>{console.error('OUTFIT_687_FAIL',e);process.exitCode=1;});
