// Chromium maps a keyboard to the TV's DOM keys; this is not a Tizen emulator.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
url.searchParams.set('controls', 'tv');
const output = process.env.TGG_EVIDENCE_DIR || '/tmp/tgg-tv-remote';
await mkdir(output, { recursive: true });
const fixtures = await readFile(new URL('../test/fixtures/garage-before-load.json', import.meta.url), 'utf8');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const errors = [];

// Measurement only: no scene, graphics policy, renderer, or save changes.
const installResourceAudit = async page => {
  await page.addInitScript(() => {
    const stats={createdWebglContexts:0,lostWebglContexts:0,restoredWebglContexts:0,
      loadedImageCount:0,approxDecodedImageBytes:0,largestImageEdge:0,contextSurfaces:[],contextRecords:[]};
    const contexts=new WeakSet(),images=new WeakSet();
    // In this disposable browser only, retain enough stack frames to expose the
    // app-level caller above Three.js WebGLRenderer construction.
    Error.stackTraceLimit=Math.max(Error.stackTraceLimit||10,24);
    // Report bundle call sites, never local origins or private hostnames.
    const stackSite=()=>String(new Error().stack||'').split('\n').slice(2,18)
      .map(line=>line.replace(/https?:\/\/[^/\s)]+/g,'<origin>').trim()).join(' | ').slice(0,1500);

    // Playwright-only, read-only observation of active WebGL canvas and uploads.
    const observeContext=(gl,canvas)=>{
      const bound=new Map(),allocations=new Map(),textureOrigins=new Map(),framebufferTextures=new Set();
      stats.contextRecords.push({gl,canvas,allocations,textureOrigins,framebufferTextures,
        createdAt:stackSite()});
      const wrap=(name,observe)=>{
        const original=gl[name];
        if(typeof original!=='function')return;
        try{gl[name]=function(...args){
          const result=original.apply(this,args);
          try{observe(args,result);}catch{}
          return result;
        };}catch{}
      };
      wrap('createTexture',(_args,texture)=>{if(texture){
        allocations.set(texture,new Map());
        textureOrigins.set(texture,stackSite());
      }});
      wrap('bindTexture',([target,texture])=>{
        bound.set(target,texture);
        if(target===gl.TEXTURE_CUBE_MAP)for(let f=0;f<6;f++)bound.set(gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,texture);
      });
      const level=(target,index,width,height,format,kind)=>{
        const texture=bound.get(target);
        if(!texture||!Number.isFinite(width)||!Number.isFinite(height)||width<0||height<0)return;
        const levels=allocations.get(texture)||new Map();
        levels.set(target+':'+index,{width,height,format,kind,index});
        allocations.set(texture,levels);
      };
      wrap('texImage2D',([target,index,format,...args])=>{
        if(typeof args[0]==='number'&&args.length>=6)level(target,index,args[0],args[1],format,'rgba-estimate');
        else{
          const source=args[2];
          level(target,index,source?.videoWidth||source?.naturalWidth||source?.width,
            source?.videoHeight||source?.naturalHeight||source?.height,format,'rgba-estimate');
        }
      });
      wrap('texStorage2D',([target,levels,format,width,height])=>{
        for(let i=0;i<Math.min(levels||0,16);i++)level(target,i,Math.max(1,width>>i),Math.max(1,height>>i),format,'rgba-estimate');
      });
      wrap('compressedTexImage2D',([target,index,format,width,height])=>level(target,index,width,height,format,'compressed'));
      wrap('framebufferTexture2D',([_target,_attachment,_textarget,texture])=>{
        if(texture)framebufferTextures.add(texture);
      });
      wrap('framebufferTextureLayer',([_target,_attachment,texture])=>{
        if(texture)framebufferTextures.add(texture);
      });
      wrap('deleteTexture',([texture])=>{
        if(texture){allocations.delete(texture);textureOrigins.delete(texture);framebufferTextures.delete(texture);}
      });
    };
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      const context=original.call(this,type,...args);
      if(context&&/^(webgl|webgl2|experimental-webgl)$/.test(String(type))&&!contexts.has(context)){
        contexts.add(context);
        stats.createdWebglContexts++;
        observeContext(context,this);
        if(stats.contextSurfaces.length<12)stats.contextSurfaces.push(String(this.getAttribute('aria-label')||this.className||'(unnamed canvas)').slice(0,80));
        this.addEventListener('webglcontextlost',()=>{stats.lostWebglContexts++;});
        this.addEventListener('webglcontextrestored',()=>{stats.restoredWebglContexts++;});
      }
      return context;
    };
    document.addEventListener('load',event=>{
      const image=event.target;
      if(!(image instanceof HTMLImageElement)||images.has(image))return;
      images.add(image);
      const width=image.naturalWidth||0,height=image.naturalHeight||0;
      stats.loadedImageCount++;
      stats.approxDecodedImageBytes+=width*height*4;
      stats.largestImageEdge=Math.max(stats.largestImageEdge,width,height);
    },true);
    Object.defineProperty(window,'__TGG_TV_RESOURCE_AUDIT__',{value:stats,configurable:false});
  });
};
const resourceSnapshot=page=>page.evaluate(()=>{
  const api=window.__TGG_WORLD__||{};
  let graphics=null;
  try{graphics=api.graphics?.()||null;}catch{}
  const audit=window.__TGG_TV_RESOURCE_AUDIT__||{};
  const memory=graphics?.memory||graphics?.render?.memory||null;
  return {
    contextsCreated:audit.createdWebglContexts||0,
    contextSurfaces:Array.isArray(audit.contextSurfaces)?audit.contextSurfaces.slice():[],
    contextsLost:audit.lostWebglContexts||0,
    contextsRestored:audit.restoredWebglContexts||0,
    loadedImages:audit.loadedImageCount||0,
    approxDecodedImageBytes:audit.approxDecodedImageBytes||0,
    largestImageEdge:audit.largestImageEdge||0,
    canvasCount:document.querySelectorAll('canvas').length,
    canvases:(audit.contextRecords||[]).map(({canvas,gl,allocations,textureOrigins,framebufferTextures,createdAt},index)=>{
      const levels=[...allocations.values()].flatMap(levelMap=>[...levelMap.values()]);
      const origins=new Map();
      for(const texture of allocations.keys()){
        const site=textureOrigins.get(texture)||'unknown';
        const category=framebufferTextures.has(texture)?'framebuffer-attached':'not-framebuffer-attached';
        const key=category+' :: '+site;
        origins.set(key,(origins.get(key)||0)+1);
      }
      return {index,id:canvas.id||null,role:canvas.dataset?.tggRole||null,
        menuCity:canvas.classList.contains('tgg-city-canvas'),
        createdAt,framebufferAttachedTextures:[...framebufferTextures].filter(texture=>allocations.has(texture)).length,
        textureOriginGroups:[...origins].sort((a,b)=>b[1]-a[1]).slice(0,12).map(([site,count])=>({site,count})),
        label:canvas.getAttribute('aria-label')||null,attached:document.contains(canvas),
        canvasWidth:canvas.width,canvasHeight:canvas.height,
        drawingBufferWidth:gl.drawingBufferWidth,drawingBufferHeight:gl.drawingBufferHeight,
        contextLost:gl.isContextLost?.()??null,
        trackedTextures:allocations.size,trackedLevels:levels.length,
        estimatedRGBABytes:levels.filter(x=>x.kind!=='compressed').reduce((sum,x)=>sum+x.width*x.height*4,0),
        compressedLevels:levels.filter(x=>x.kind==='compressed').length,
        mipLevels:levels.filter(x=>x.index>0).length,
        maxTextureEdge:levels.reduce((max,x)=>Math.max(max,x.width,x.height),0),
        formatCodes:[...new Set(levels.map(x=>x.format))].slice(0,16)};
    }),
    sceneTextureAudit:api.session?.debugTextureAudit?.()||null,

    rendererMemory:memory?{geometries:memory.geometries??null,textures:memory.textures??null}:null,
    graphicsProfile:graphics?.profile||null,
    jsHeapBytes:performance.memory?.usedJSHeapSize??null,
    scene:api.session?.debugPose?.().scene||null,
  };
});
const wakeSnapshot = page => page.evaluate(() => {
  const { session, save } = window.__TGG_WORLD__;
  return {
    body: session.debugBody(), pose: session.debugPose(),
    cinematic: session.cinematicActive,
    wakes: save.world.entry.movingDay.done.filter(id => id === 'wake').length,
  };
});
const upright = s => s.body.visibleSkinnedMeshes > 0 && Math.abs(s.body.rx) < 0.01
  && Math.abs(s.body.y) < 0.04 && !s.cinematic;
const waitUpright = page => page.waitForFunction(() => {
  const session = window.__TGG_WORLD__?.session;
  const body = session?.debugBody();
  return body?.visibleSkinnedMeshes > 0 && Math.abs(body.rx) < 0.01 && Math.abs(body.y) < 0.04
    && !session.cinematicActive;
});
const pageFor = async options => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce', ...options });
  page.setDefaultTimeout(90000);
  await installResourceAudit(page);
  page.on('pageerror', error => errors.push(error.message));
  return page;
};

async function choose(page, label) {
  const visited = new Set();
  for (let count = 0; count < 90; count++) {
    const name = await page.evaluate(() => {
      const el = document.activeElement;
      return (el?.getAttribute('aria-label') || el?.querySelector('.w-menu-entry-label')?.textContent ||
        el?.textContent || '').trim().replace(/\s+/g, ' ');
    });
    visited.add(name.slice(0, 90));
    if (label.test(name)) {
      await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('ArrowDown');
  }
  throw new Error('TV focus never found ' + label + ': ' + [...visited].join(' · '));
}

async function back(page) {
  // Emulate the browser's Samsung semantic Back event; no privileged API.
  await page.evaluate(() => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Back', bubbles: true, cancelable: true,
  })));
}

async function legacyUp(page, phase) {
  return page.evaluate(phase => {
    const target = document.activeElement || document.body;
    const send = (type, key) => {
      const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'keyCode', { value: 38 });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const downConsumed = phase !== 'release' ? send('keydown', 'Up') : null;
    // Cover a release that uses the standard key spelling, not the
    // sender's legacy down label. A tap is delivered inside this one task.
    if (phase !== 'hold') send('keyup', 'ArrowUp');
    return downConsumed;
  }, phase);
}

async function holdUntil(page, key, predicate, arg) {
  await page.keyboard.down(key);
  try { await page.waitForFunction(predicate, arg, { timeout: 60000 }); }
  finally { await page.keyboard.up(key); }
}

async function waitForMenuCity(page) {
  await page.waitForFunction(() => window.__TGG_TV_RESOURCE_AUDIT__?.contextRecords.some(
    ({canvas,gl}) => canvas.classList.contains('tgg-city-canvas') && canvas.isConnected && !gl.isContextLost()
  ));
}

async function verifyMenuCityReleased(page, transition) {
  await page.waitForFunction(() => {
    const menus = window.__TGG_TV_RESOURCE_AUDIT__?.contextRecords.filter(
      ({canvas}) => canvas.classList.contains('tgg-city-canvas')
    );
    return menus?.length > 0 && menus.every(({canvas,gl}) => !canvas.isConnected && gl.isContextLost());
  });
  console.log('PASS menu-city context released after '+transition);
}

async function started(page) {
  await page.waitForFunction(() => window.__TGG_WORLD__?.session.debugPose().scene === 'scene-family-home');
  assert.equal(await page.locator('html').getAttribute('data-tgg-controls'), 'tv');
}

try {
  const fresh = await pageFor({ reducedMotion: 'no-preference' });
  await fresh.goto(url.href, { waitUntil: 'domcontentloaded' });
  await fresh.getByRole('button', { name: /^start a new life/i }).first().waitFor();
  await waitForMenuCity(fresh);
  await choose(fresh, /^start a new life/i);
  await verifyMenuCityReleased(fresh, 'New Life');
  const characterName = fresh.getByLabel('Character name');
  await characterName.waitFor();
  const stage = fresh.locator('.w-create-preview[data-preview-mode="static"]');
  await stage.getByRole('img', { name: 'Avatar preview' }).waitFor();
  assert.equal(await stage.locator('canvas').count(), 0, 'TV character stage must not allocate a WebGL canvas');
  const creatorMetrics=await resourceSnapshot(fresh);
  // Other page components may allocate WebGL before Character Studio mounts.
  // Its static stage is canvas-free; page-wide counts are diagnostic only.
  console.log('TV RESOURCE AUDIT creator '+JSON.stringify(creatorMetrics));
  console.log('TV TEXTURE DETAIL pre-bedroom-mount '+JSON.stringify(creatorMetrics));
  // Deliberately establish editor focus with automation; arrows and Backspace
  // then run as genuine browser editing keys, not game movement/actions.
  await characterName.focus();
  await characterName.fill('JordanQ');
  await fresh.keyboard.press('ArrowLeft');
  assert.equal(await characterName.evaluate(el => el.selectionStart), 6, 'TV mode must not consume the name-field caret');
  await fresh.keyboard.press('ArrowRight');
  await fresh.keyboard.press('Backspace');
  assert.equal(await characterName.inputValue(), 'Jordan');
  await characterName.blur();
  const menu = name => fresh.getByRole('button', { name }).first();
  // Stage the first three choices; exercise the reported 04 → 05 boundary
  // and Start Career with remote-equivalent D-pad and OK only.
  await menu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').first().click();
  await menu(/^continue$/i).click();
  await menu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).waitFor();
  assert.equal(await stage.locator('canvas').count(), 0);
  await choose(fresh, /Music Producer/i);
  await choose(fresh, /^continue$/i);
  await menu(/^start career$/i).waitFor();
  assert.equal(await stage.locator('canvas').count(), 0);
  await choose(fresh, /^start career$/i);
  console.log('PASS TV static character stage, remote-only Career to Profile and Start Career');
  await fresh.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await fresh.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await started(fresh);
  const bedroomMetrics=await resourceSnapshot(fresh);
  console.log('TV RESOURCE AUDIT bedroom '+JSON.stringify(bedroomMetrics));
  console.log('TV TEXTURE DETAIL bedroom-mount '+JSON.stringify(bedroomMetrics));
  assert.ok(bedroomMetrics.contextsCreated>=1,'bedroom mounts a WebGL renderer');
  assert.equal(bedroomMetrics.scene,'scene-family-home');
  await fresh.waitForFunction(() => /OK.*get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await fresh.waitForFunction(() => window.__TGG_WORLD__?.session.debugBody().rx < -1.5);
  const lying = await wakeSnapshot(fresh);
  assert.equal(lying.wakes, 0);
  assert.ok(lying.body.visibleSkinnedMeshes > 0 && lying.body.bounds.min[1] >= 0.74 && lying.body.bounds.min[1] < 0.88,
    'fresh TV route must show the licensed lying figure fitted to the mattress, not an upright placeholder');
  const wakePrompt = fresh.locator('.w-prompt');
  await wakePrompt.focus();
  await wakePrompt.evaluate(el => {
    el.dataset.qaClicks = '0';
    el.addEventListener('click', () => { el.dataset.qaClicks = String(Number(el.dataset.qaClicks) + 1); });
  });
  assert.equal(await wakePrompt.evaluate(el => document.activeElement === el), true);
  assert.equal(await wakePrompt.locator('.w-prompt-hint').textContent(), 'OK');
  await fresh.screenshot({ path: output + '/tv-bedroom-ok.png' });
  await fresh.keyboard.press('Enter');
  await fresh.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
  assert.equal(await wakePrompt.getAttribute('data-qa-clicks'), '0');
  await waitUpright(fresh);
  const standing = await wakeSnapshot(fresh);
  assert.equal(standing.wakes, 1);
  assert.ok(upright(standing), 'OK completes the ordinary wake and the actor stands after the rise');
  assert.equal(standing.pose.player.x, lying.pose.player.x);
  assert.equal(standing.pose.player.z, lying.pose.player.z);
  await fresh.screenshot({ path: output + '/tv-bedroom-standing.png' });
  const wakeMetrics=await resourceSnapshot(fresh);
  console.log('TV RESOURCE AUDIT after-wake '+JSON.stringify(wakeMetrics));
  console.log('TV TEXTURE DETAIL after-wake '+JSON.stringify(wakeMetrics));
  console.log('PASS focused bedroom OK reaches ACT, no duplicate native button click');
  const start = await fresh.evaluate(() => window.__TGG_WORLD__.session.debugPose().player);
  const downConsumed = await legacyUp(fresh, 'tap');
  assert.equal(downConsumed, true, 'TV gameplay must consume the delivered legacy directional packet');
  await fresh.waitForFunction(({x,z}) => {
    const p = window.__TGG_WORLD__.session.debugPose().player;
    return Math.hypot(p.x-x,p.z-z) >= 0.015;
  }, start);
  const tapped = await wakeSnapshot(fresh);
  await fresh.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
  const quiet = await wakeSnapshot(fresh);
  assert.equal(tapped.pose.player.x, quiet.pose.player.x, 'tap cannot latch world movement');
  assert.equal(tapped.pose.player.z, quiet.pose.player.z, 'tap cannot latch world movement');
  console.log('PASS legacy Up/38 same-task tap walks once, standard ArrowUp release stays stopped');
  await holdUntil(fresh, 'ArrowUp', ({x,z}) => {
    const p = window.__TGG_WORLD__.session.debugPose().player;
    return Math.hypot(p.x-x,p.z-z)>0.22;
  }, start);
  await back(fresh);
  await fresh.locator('.w-pause:not([hidden])').waitFor();
  await fresh.screenshot({ path: output + '/tv-pause.png' });
  await choose(fresh, /save career/i);
  await fresh.locator('.w-pause').waitFor({ state: 'hidden' });
  const saved = await fresh.evaluate(() => JSON.parse(localStorage.getItem('tgg-world:saves:v1')));
  assert.ok(saved.slots.some(s => s.world.entry.movingDay.done.includes('wake')));
  const savedAt = await wakeSnapshot(fresh);
  await fresh.reload({ waitUntil: 'domcontentloaded' });
  await fresh.getByRole('button', { name: /^continue\b/i }).first().waitFor();
  await waitForMenuCity(fresh);
  await choose(fresh, /^continue\b/i);
  await started(fresh);
  await verifyMenuCityReleased(fresh, 'Continue');
  await waitUpright(fresh);
  const continued = await wakeSnapshot(fresh);
  assert.equal(continued.wakes, 1);
  assert.ok(upright(continued), 'D-pad Continue restores a standing actor rather than restaging bed');
  assert.ok(Math.hypot(continued.pose.player.x - savedAt.pose.player.x,
    continued.pose.player.z - savedAt.pose.player.z) < 0.4, 'Continue restores the ordinary saved spot');
  await fresh.screenshot({ path: output + '/tv-continue-standing.png' });
  console.log('PASS title D-pad/Enter, native name editing, lying → OK → stand, D-pad walk, Back pause, Save → Continue standing');

  // New Life replaces the renderer in the same disposable browser document.
  const beforeReplacement = await resourceSnapshot(fresh);
  const oldWorld = beforeReplacement.canvases.find(canvas =>
    canvas.attached && canvas.contextLost===false && canvas.label==='TGG World play area'
  );
  assert.ok(oldWorld,'Continue has an active World renderer to retire');
  const summarizeWake = metrics => {
    const active=metrics.canvases.filter(canvas=>canvas.attached&&!canvas.contextLost
      &&canvas.label==='TGG World play area').at(-1)||null;
    return {contextsCreated:metrics.contextsCreated,contextsLost:metrics.contextsLost,
      liveDetached:metrics.canvases.filter(canvas=>!canvas.attached&&!canvas.contextLost)
        .map(canvas=>({index:canvas.index,backing:[canvas.drawingBufferWidth,canvas.drawingBufferHeight],
          textures:canvas.trackedTextures,createdAt:canvas.createdAt})),
      activeIndex:active?.index??null,activeTextures:active?.trackedTextures??null,
      activeFramebufferTextures:active?.framebufferAttachedTextures??null,
      activeEstimatedRGBABytes:active?.estimatedRGBABytes??null,
      activeOriginGroups:active?.textureOriginGroups??[]};
  };
  const firstMount=summarizeWake(bedroomMetrics);
  const firstWake=summarizeWake(wakeMetrics);
  // Public acceptance API is the same New Life route as the main menu.
  await fresh.evaluate(() => window.__TGG_WORLD__.showCreation());
  const secondName=fresh.getByLabel('Character name');
  await secondName.waitFor();
  await fresh.waitForFunction(index => {
    const retired = window.__TGG_TV_RESOURCE_AUDIT__?.contextRecords[index];
    return retired && !retired.canvas.isConnected && retired.gl.isContextLost();
  }, oldWorld.index);
  console.log('PASS Continue World context released before starting replacement');
  await secondName.fill('JordanSecond');
  const secondMenu=name=>fresh.getByRole('button',{name}).first();
  await secondMenu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').first().click();
  await secondMenu(/^continue$/i).click();
  await secondMenu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').filter({hasText:'Music Producer'}).waitFor();
  await choose(fresh,/Music Producer/i);
  await choose(fresh,/^continue$/i);
  await secondMenu(/^start career$/i).waitFor();
  await choose(fresh,/^start career$/i);
  await fresh.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await fresh.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await started(fresh);
  const secondBed=await resourceSnapshot(fresh);
  console.log('TV REPEAT CYCLE second-bedroom-mount '+JSON.stringify(summarizeWake(secondBed)));
  await fresh.waitForFunction(() => /OK.*get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await fresh.locator('.w-prompt').focus();
  await fresh.keyboard.press('Enter');
  await fresh.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.entry?.movingDay?.done?.includes('wake'));
  await waitUpright(fresh);
  const secondWake=await resourceSnapshot(fresh);
  const detachedWorld = secondWake.canvases.filter(canvas =>
    !canvas.attached && !canvas.contextLost && canvas.label==='TGG World play area'
  ).map(canvas=>({index:canvas.index,backing:[canvas.drawingBufferWidth,canvas.drawingBufferHeight],
    textures:canvas.trackedTextures}));
  console.log('TV DETACHED WORLD CONTEXTS '+JSON.stringify(detachedWorld));
  console.log('TV REPEAT CYCLE second-after-wake '+JSON.stringify(summarizeWake(secondWake)));
  const secondWakePose=await wakeSnapshot(fresh);
  assert.equal(secondWakePose.wakes,1,'second disposable new life completes the real bed exit exactly once');
  assert.ok(upright(secondWakePose),'second cycle returns to a standing avatar');
  const secondMount=summarizeWake(secondBed);
  const secondStand=summarizeWake(secondWake);
  assert.deepEqual(detachedWorld, [], 'replacement leaves no live detached World gameplay context');
  assert.notEqual(secondStand.activeIndex,null,'replacement World context remains attached and live');
  assert.notEqual(secondStand.activeIndex,oldWorld.index,'New Life creates a different World context');
  const secondStart = secondWakePose.pose.player;
  await holdUntil(fresh, 'ArrowUp', ({x,z}) => {
    const player = window.__TGG_WORLD__.session.debugPose().player;
    return Math.hypot(player.x-x,player.z-z)>0.22;
  }, secondStart);
  console.log('PASS replacement World renderer wakes and walks with D-pad');
  console.log('TV WAKE CYCLE COMPARISON '+JSON.stringify({
    method:'two disposable new-life bedroom wake routes; no production save changes',
    first:{mount:firstMount,wake:firstWake,deltaTextures:firstWake.activeTextures-firstMount.activeTextures},
    second:{mount:secondMount,wake:secondStand,deltaTextures:secondStand.activeTextures-secondMount.activeTextures},
    comparisonIsSameWebGLContext:false,
    note:'Separate renderer instances cannot establish cumulative growth within one renderer; inspect surviving detached contexts separately.'
  }));
  console.log('PASS second disposable new-life bed exit and per-renderer resource comparison');
  await fresh.close();

  const garage = await pageFor({storageState:{cookies:[],origins:[{origin:url.origin,
    localStorage:[{name:'tgg-world:saves:v1',value:fixtures}],
  }]}});
  await garage.goto(url.href,{waitUntil:'domcontentloaded'});
  await garage.getByRole('button',{name:/^continue\b/i}).first().waitFor();
  await choose(garage,/^continue\b/i);
  await started(garage);
  console.log('Fixture resumed on foot in the family garage');
  await garage.waitForFunction(() => /OK.*load the boxes/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await garage.keyboard.press('Enter');
  await garage.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('load'));
  await garage.waitForFunction(() => /OK.*get in your car/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await garage.keyboard.press('Enter');
  await garage.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const car = await garage.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
  assert.equal(await legacyUp(garage, 'hold'), true);
  try {
    await garage.waitForFunction(({x,z}) => {
      const p = window.__TGG_WORLD__.session.debugDriveState();
      return p.canDrive && Math.hypot(p.x-x,p.z-z)>0.35;
    }, car);
  } finally {
    await legacyUp(garage, 'release');
  }
  await garage.screenshot({path:output+'/tv-driving.png'});
  await back(garage);
  await garage.locator('.w-pause:not([hidden])').waitFor();
  await back(garage);
  await garage.locator('.w-pause').waitFor({state:'hidden'});
  assert.deepEqual(errors, []);
  console.log('PASS garage fixture Continue, OK load, OK driver seat, legacy D-pad held throttle, standard release, Back pause/resume');
} finally {
  await browser.close();
}
