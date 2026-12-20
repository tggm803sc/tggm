#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { PAD } from '../src/world/game/controller.js';
import { skipMovingDay } from '../src/world/entry.js';
import { SAVE_KEY, createCareerSave, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { writeSlice } from '../src/world/life/life-save.js';
import { STOREFRONTS, UPTOWN_PENTHOUSE } from '../src/world/storefront-empire.js';
import { PROFILES, availableChecks, frameStats, loopbackPage, overlap, scorecardMarkdown } from './lib/playtest-matrix.mjs';

const { values: opt } = parseArgs({options:{
  base:{type:'string',default:'http://127.0.0.1:4173/world.html'},
  out:{type:'string',default:'.proof/playtest-matrix'},
  profile:{type:'string',multiple:true}, all:{type:'boolean'}, help:{type:'boolean'},
  'save-scope':{type:'string',default:'standard'},
  timeout:{type:'string',default:'45000'},
  'movement-timeout':{type:'string',default:'30000'},
}});
if (opt.help) {
  console.log('npm run playtest:matrix -- [--base http://127.0.0.1:4173/world.html] [--out DIR] [--profile tv-1080p|desktop-720p|mobile|xbox] [--all] [--save-scope standard|family-house] [--timeout MS] [--movement-timeout MS]');
  process.exit(0);
}
const url = loopbackPage(opt.base);
const profiles = opt.profile || Object.keys(PROFILES);
assert.ok(profiles.every(p=>Object.hasOwn(PROFILES,p)),'Unknown profile.');
assert.match(opt['save-scope'],/^(standard|family-house)$/);
const timeout = Number(opt.timeout);
assert.ok(Number.isInteger(timeout)&&timeout>=1000&&timeout<=180000,'Expected a timeout of 1000–180000 ms.');
const movementTimeout = Number(opt['movement-timeout']);
assert.ok(Number.isInteger(movementTimeout)&&movementTimeout>=1000&&movementTimeout<=90000,'Expected a movement timeout of 1000–90000 ms.');
const storageKey = opt['save-scope'] === 'standard' ? SAVE_KEY : 'tgg-world:qa:family-house:saves:v1';
const rows = availableChecks(profiles,opt.all);
const out = opt.out;
await mkdir(out,{recursive:true});

function storedCareer(spec, driving) {
  const mode = driving ? 'vehicle' : 'foot';
  const pose = driving ? { x:19, y:0, z:11.95, heading:Math.PI/2 } : { x:0, y:0, z:5.85, heading:0 };
  let save = skipMovingDay(createCareerSave({ stage:'chester',vehicleId:'performance-sedan',
    profile:{id:'tgg-playtest-disposable',name:'Jordan',careerId:'music-producer',cash:2600},
  }).save).save;
  save.world.entry.starterGaragePending=false;
  save.settings={...save.settings,sound:false,touchControls:spec.input==='touch',
    reducedMotion:true,displayProfile:spec.displayProfile};
  if (opt.all&&!driving) {
    const properties=Object.fromEntries([...STOREFRONTS,UPTOWN_PENTHOUSE].map(({id,residence})=>
      [id,{business:residence?'residence':'boutique',purchaseDay:1,paidThrough:1,lifetime:0}]));
    save=writeSlice(save,'storefronts',{properties},'disposable-playtest-fixture');
  }
  const records = new Map();
  const fixture=withWorldPosition(save,{version:1,sceneId:driving?'scene-neighborhood':'scene-family-home',mode,
    player:pose,vehicle:driving?{...pose,id:'performance-sedan'}:null,seatId:driving?'driver':null});
  assert.ok(writeSave(fixture,{getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)}).ok);
  return {cookies:[],origins:[{origin:url.origin,localStorage:[{name:storageKey,value:records.get(SAVE_KEY)}]}]};
}

async function openContext(browser,spec,driving) {
  const touch=spec.input==='touch';
  const context=await browser.newContext({viewport:{width:spec.width,height:spec.height},
    deviceScaleFactor:spec.deviceScaleFactor,hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:'reduce',storageState:storedCareer(spec,driving)});
  try {
    await context.route('**/*', route=>{
      const target=new URL(route.request().url());
      if (target.origin===url.origin || ['blob:','data:'].includes(target.protocol)) return route.continue();
      return route.abort('blockedbyclient');
    });
    await context.routeWebSocket('**/*',socket=>socket.close());
    await context.addInitScript(gamepad=>{
      // Fail closed even if the underlying local build requests a remote map.
      window.__TGG_GEO__=false;
      if (!gamepad) return;
      window.tggQAPad={id:'Xbox Controller (simulated)',index:0,connected:true,mapping:'standard',
        axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.tggQAPad]});
    },spec.input==='gamepad');
    const page=await context.newPage();
    await context.route('**/*',route=>route.request().isNavigationRequest() &&
      (route.request().frame()!==page.mainFrame() || route.request().url()!==url.href)
      ? route.abort('blockedbyclient') : route.fallback());
    page.setDefaultTimeout(timeout);
    page.setDefaultNavigationTimeout(timeout);
    const errors=[];
    const add=message=>{ if (errors.length<24) errors.push(message.slice(0,480)); };
    page.on('dialog',dialog=>{ add('Unexpected native '+dialog.type()+' dialog was dismissed'); void dialog.dismiss().catch(()=>{}); });
    page.on('pageerror',error=>add(error.message));
    page.on('crash',()=>add('Chromium page crashed'));
    page.on('console',msg=>{
      if (/THREE\.WebGLProgram|VALIDATE_STATUS|WebGL.*context lost/i.test(msg.text())) add(msg.text());
    });
    page.on('response',response=>{
      const request=response.request();
      if (new URL(response.url()).origin===url.origin && response.status()>=400 &&
          ['document','script','stylesheet'].includes(request.resourceType())) add(`HTTP ${response.status()}: ${new URL(response.url()).pathname}`);
    });
    const client=touch?await context.newCDPSession(page):null;
    return {context,page,errors,spec,client};
  } catch (error) {
    await context.close();
    throw error;
  }
}

// The browser can legitimately take several seconds to produce its first
// frames on CPU-only 1080p. Readiness is not the separately reported FPS.
const frameDeadline=Math.min(timeout,20_000);
const stepFrames=(page,count=3)=>page.evaluate(({n,deadline})=>new Promise(resolve=>{
  let remaining=n;
  const timer=setTimeout(()=>resolve(false),deadline);
  const tick=()=>{if(--remaining>0)requestAnimationFrame(tick);else{clearTimeout(timer);resolve(true);}};
  requestAnimationFrame(tick);
}),{n:count,deadline:frameDeadline});
const driveState=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
const footState=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState.player);
const gamepad=(page,button,value)=>page.evaluate(([button,value])=>{
  Object.assign(window.tggQAPad.buttons[button],{pressed:value>.5,touched:value>0,value});
},[button,value]);
async function padPress(page,button) {
  await gamepad(page,button,1);
  try { assert.ok(await stepFrames(page,4),'No frame ticks after gamepad input'); }
  finally { await gamepad(page,button,0); }
}

async function openTitle(world) {
  const reply=await world.page.goto(url.href,{waitUntil:'domcontentloaded'});
  assert.ok(reply?.ok(),'World page did not load');
  const resume=world.page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'visible'});
  if (world.spec.input==='touch') await resume.tap();
  else await resume.click(); // Shared native entry; Xbox assertions use simulated pad after Continue.
  await world.page.locator('.w-game').waitFor({state:'attached'});
  await world.page.locator('.w-canvas-host canvas').first().waitFor({state:'attached'});
  await world.page.locator('#world-loading').waitFor({state:'hidden'});
  await world.page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugState?.sceneId);
}

async function hold(world,kind,finish) {
  const {page,spec,client}=world;
  if (spec.input==='gamepad') {
    if (kind==='gas') await gamepad(page,PAD.RT,1);
    else await page.evaluate(()=>{ window.tggQAPad.axes[1]=-.8; });
    try { await finish(); }
    finally {
      if (kind==='gas') await gamepad(page,PAD.RT,0);
      else await page.evaluate(()=>{ window.tggQAPad.axes[1]=0; });
    }
  } else if (spec.input==='touch') {
    const target=page.locator(kind==='gas'?'.w-touch-btn.gas':'.w-stick');
    await target.waitFor({state:'visible'});
    const box=await target.boundingBox();
    assert.ok(box);
    const point={x:box.x+box.width*.5,y:box.y+box.height*.5,id:1};
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    try {
      if (kind!=='gas') {
        await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:point.y-30}]});
      }
      await finish();
    } finally { await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
  } else {
    // A/D turn the camera on foot; only W/S move the capsule.
    const key='KeyW';
    await page.keyboard.down(key);
    try { await finish(); } finally { await page.keyboard.up(key); }
  }
}

async function volume(page,selectors) {
  return page.evaluate(selectorList=>{
    const entries=Object.fromEntries(selectorList.map(selector=>[selector,[...document.querySelectorAll(selector)].flatMap(node=>{
      if (!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) || !node.getClientRects().length) return [];
      const {left,top,right,bottom}=node.getBoundingClientRect();
      return [{left,top,right,bottom}];
    })]));
    return {entries,width:innerWidth,height:innerHeight};
  },selectors);
}
const touches='.w-touch-controls .w-stick,.w-touch-controls .w-touch-btn';
const objective='.w-objectives',career='.w-career-hud-rail',map='.w-minimap-wrap',gauges='.w-drive-telemetry,.w-portrait-horizon';
const road='.w-prompt,.w-tutorial,.w-toast,.w-subtitles,.w-adrenaline,.w-road-radio';
async function layout(world,driving=false) {
  const {entries,width,height}=await volume(world.page,[touches,objective,career,map,gauges,road]);
  const center={left:width*.30,top:height*.25,right:width*.70,bottom:height*.72};
  const issues=[];
  const check=(a,b,limit=16)=>{if(entries[a].some(x=>entries[b].some(y=>overlap(x,y)>limit))) issues.push(a+' overlaps '+b);};
  if (world.spec.input!=='touch' && entries[touches].length) issues.push('mobile thumbstick or touch buttons visible on TV/desktop/Xbox');
  if (world.spec.input==='touch' && !entries[touches].length) issues.push('touch controls missing on mobile');
  check(objective,career);
  if (driving) {
    if (!entries[gauges].length) issues.push('driving instruments missing');
    if ([...entries[gauges],...entries[road]].some(box=>overlap(box,center)>16)) issues.push('driving readout overlaps windshield center');
    check(gauges,touches);
    check(map,gauges);
  }
  assert.deepEqual(issues,[],'Critical HUD overlap checks');
}

async function checkPhone(world,row) {
  const {page,spec}=world;
  const phone=page.getByRole('dialog',{name:/^Phone(?:,|$)/});
  const trigger=page.getByRole('button',{name:/^Phone(?:,|$)/});
  if (spec.input==='gamepad') await trigger.click(); // On this build Y opens Photo; B is the phone back control.
  else if (spec.input==='touch') await trigger.tap();
  else await page.keyboard.press('p');
  await phone.waitFor({state:'visible'});
  const apps=phone.locator('.w-hub-app');
  await apps.first().waitFor({state:'visible'});
  assert.ok(await apps.count()>=8,'Phone app grid is incomplete');
  const close=phone.getByRole('button',{name:'Close phone'});
  await close.click({trial:true}); // real hit testing, including clipped/covered close controls
  if (spec.input==='gamepad') await padPress(page,PAD.B);
  else if (spec.input==='touch') await close.tap();
  else await page.keyboard.press('Escape');
  await phone.waitFor({state:'hidden'});
  row.steps.push('phone grid and close');
}

async function checkMovement(world,row,driving) {
  const page=world.page;
  try {
    if (driving) {
      assert.equal((await driveState(page)).canDrive,true,'Driving fixture did not restore the driver seat');
      await hold(world,'gas',()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().speed>3,undefined,{timeout:movementTimeout}));
    } else {
      const start=await footState(page);
      await hold(world,'walk',()=>page.waitForFunction(pos=>{
        const current=window.__TGG_WORLD__.session.debugState.player;
        return Math.hypot(current.x-pos.x,current.z-pos.z)>.18;
      },start,{timeout:movementTimeout}));
    }
  } catch (error) {
    throw new Error(`Could not ${driving?'accelerate':'walk'} via ${world.spec.input}: ${error.message}`,{cause:error});
  }
  row.steps.push(driving?'accelerate':'walk');
}

async function sampleFrames(page) {
  const intervals=await page.evaluate(()=>new Promise(resolve=>{
    const samples=[];
    let last;
    const timer=setTimeout(()=>resolve(samples),1700);
    function tick(now) {
      if (last!==undefined && now>last) samples.push(now-last);
      last=now;
      if (samples.reduce((a,b)=>a+b,0)<850) requestAnimationFrame(tick);
      else {clearTimeout(timer);resolve(samples);}
    }
    requestAnimationFrame(tick);
  }));
  return frameStats(intervals);
}

async function run(row,world,action,{shot=true}={}) {
  const {page,errors}=world;
  const start=errors.length;
  row.steps=[];
  row.reason='';
  let failure=null;
  try { await action(); } catch(error) { failure=String(error.message).slice(0,520); }
  if (shot === true || (shot === 'failure' && (failure || errors.length>start))) {
    try {
      row.screenshot=row.profile+'-'+row.id+'.png';
      await page.screenshot({path:join(out,row.screenshot),animations:'allow',timeout:Math.min(timeout,45000)});
    } catch (error) {
      row.screenshot=null;
      failure ||= 'Cannot capture evidence: '+String(error.message).slice(0,320);
    }
  }
  row.errors=errors.slice(start);
  row.status=failure||row.errors.length?'failed':'passed';
  row.reason=failure||'';
  await publish(true);
  console.log(`${row.profile} ${row.id} ${row.status}${failure?': '+failure:''}`);
}
async function assertScene(page,id) {
  assert.ok(await stepFrames(page),'Scene did not render three browser frames within '+frameDeadline+' ms');
  const info=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState);
  assert.equal(info.sceneId,id,'wrong active scene');
  assert.ok(Number.isFinite(info.player.x)&&Number.isFinite(info.player.z),'invalid player spawn');
  if (id.startsWith('scene-venue-')) assert.equal(info.venue,id.slice(12),'wrong active venue');
}

let browser;
let browserVersion=null;
let setupError=null;
async function publish(inProgress) {
  const summary=Object.fromEntries(['passed','failed','untested'].map(status=>[status,rows.filter(row=>row.status===status).length]));
  const report={version:1,createdAt:new Date().toISOString(),mode:opt.all?'scene-bank':'smoke',inProgress,
    engine:`Chromium ${browserVersion || '(not launched)'}`,renderer:'SwiftShader',
    physicalDevicesTested:false,setupError,profiles:PROFILES,summary,rows};
  for (const [extension,content] of [['json',JSON.stringify(report,null,2)+'\n'],['md',scorecardMarkdown(report)]]) {
    const path=join(out,'scorecard.'+extension);
    const temporary=path+'.'+process.pid+'.tmp';
    await writeFile(temporary,content);
    await rename(temporary,path);
  }
  return summary;
}
await publish(true);
try {
  browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
  ]});
  browserVersion=browser.version();
  for (const profile of new Set(profiles)) {
    const spec=PROFILES[profile];
    const get=id=>rows.find(row=>row.profile===profile&&row.id===id);
    const home=await openContext(browser,spec,false);
    try {
      await run(get('title'),home,async()=>{
        await openTitle(home);
        assert.equal(await home.page.evaluate(()=>window.__TGG_WORLD__.save.profile.id),'tgg-playtest-disposable');
        get('title').steps.push('native Continue restored disposable save');
      },{shot:'failure'});
      if (get('title').status==='passed') {
        await run(get('house'),home,async()=>{
          await assertScene(home.page,'scene-family-home');
          await checkMovement(home,get('house'),false);
          await layout(home);
          await checkPhone(home,get('house'));
          get('house').frames=await sampleFrames(home.page);
        });
        if (opt.all) for (const row of rows.filter(r=>r.profile===profile&&r.tier==='scene-bank')) {
          await run(row,home,async()=>{
            const response=await home.page.evaluate(id=>window.__TGG_WORLD__.enterScene(id),row.scene);
            assert.equal(response.ok,true,'Scene entry failed');
            await assertScene(home.page,row.scene);
            await layout(home);
            row.steps.push('scene entry, frames, HUD');
            await checkPhone(home,row);
            row.frames=await sampleFrames(home.page);
          },{shot:'failure'});
        }
      }
    } finally { await home.context.close(); }

    const driving=await openContext(browser,spec,true);
    try { await run(get('driving'),driving,async()=>{
      await openTitle(driving);
      await assertScene(driving.page,'scene-neighborhood');
      await checkMovement(driving,get('driving'),true);
      await layout(driving,true);
      get('driving').steps.push('clear windshield and no instrumentation overlap');
      get('driving').frames=await sampleFrames(driving.page);
    }); } finally { await driving.context.close(); }
  }
} catch (error) { setupError=String(error.message).slice(0,760); }
finally { await browser?.close(); }

const summary=await publish(false);
console.log(JSON.stringify({summary,setupError,out}));
process.exitCode=setupError?2:summary.failed?1:0;
