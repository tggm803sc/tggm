/** Paired production-renderer capture. A disposable career uses normal Continue;
 * camera/daylight and proximity to one existing district host are staged. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { skipMovingDay } from '../src/world/entry.js';
import { castSpots } from '../src/world/game/district-events.js';
import { VENUES } from '../src/world/venues.js';

const [input,prefix,out]=process.argv.slice(2);
assert(input&&prefix&&out);
const address=new URL(input);
assert(address.protocol==='http:'&&['127.0.0.1','localhost'].includes(address.hostname));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const ordinaryKey='tgg-world:saves:v1',sentinel='ordinary career untouched';
  const spot=castSpots(VENUES)[0];
  assert(spot);
  const avatar=defaultAvatarConfig({name:'Jordan',drip:{top:'uptown-varsity',sneakers:'court-ivory',
    hair:'high-top-locs',hairColor:'jet',hairTrim:'honey-tips'}});
  const raw=createCareerSave({profile:{id:'runtime-avatar-style-qa',name:'Jordan',careerId:'producer',cash:400,avatar},
    stage:'chester',vehicleId:'performance-sedan',now:20}).save;
  const seed=skipMovingDay(raw,21).save;
  seed.world.entry.starterGaragePending=false;
  seed.settings={...seed.settings,displayProfile:'performance',touchControls:false,sound:false};
  const player={x:spot.x-spot.dirX*5,z:spot.z-spot.dirZ*5,y:0,heading:Math.atan2(-spot.dirX,-spot.dirZ)};
  const save=withWorldPosition(seed,{version:1,sceneId:'scene-district',mode:'foot',player,vehicle:null});
  const data=new Map();
  assert(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:900,height:620},serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:address.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:ordinaryKey,value:sentinel},
    ]}]}});
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    return u.origin===address.origin||['data:','blob:'].includes(u.protocol)?route.continue():route.abort();
  });
  await context.addInitScript(()=>{window.__TGG_GEO__=false});
  const page=await context.newPage(),errors=[],frames=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text())});
  page.setDefaultTimeout(55000);
  await page.goto(address.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-district'&&
    window.__TGG_WORLD__.session.playerIdentity.status==='licensed');
  await page.evaluate(player=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.debugSetHour(12);
    s.debugTeleport(player.x,player.z,player.heading);
  },player);
  await page.addStyleTag({content:'.w-hud,.w-prompt,.w-touch-controls{visibility:hidden!important}'});
  const jordan=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {head:s.debugHead(),identity:s.playerIdentity,pose:s.debugPose().player};
  });
  assert.equal(jordan.identity.status,'licensed');
  const head=jordan.head;
  assert(head.y>1.25);
  const heading=Math.atan2(head.fx,head.fz)+.20;
  async function capture(name,pose){
    const actual=await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
    await page.waitForTimeout(580);
    const stat=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      const stats=s.debugState.perf;
      return {draws:stats.drawCalls,triangles:stats.triangles,scene:s.debugState.sceneId};
    });
    await page.screenshot({path:join(out,prefix+'-'+name+'.png')});
    frames.push({name,actual,...stat});
  }
  await capture('jordan-head',{x:head.x+Math.sin(heading)*.68,y:head.y-.015,z:head.z+Math.cos(heading)*.68,
    tx:head.x,ty:head.y-.109,tz:head.z});
  const host=await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugCastFigures()
    .find(n=>n.kind==='host'&&n.venueId===id&&n.drawnTier===0),spot.venueId,{timeout:25000})
    .then(handle=>handle.jsonValue());
  assert(host.clipRunning);
  const lookX=-spot.dirX,lookZ=-spot.dirZ;
  await capture('district-host',{x:host.x+lookX*.83+lookZ*.15,y:1.47,z:host.z+lookZ*.83-lookX*.15,
    tx:host.x,ty:1.43,tz:host.z});
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),ordinaryKey),sentinel);
  await writeFile(join(out,prefix+'.json'),JSON.stringify({build:prefix,fixture:'disposable Chrome Continue',
    stagedCamera:true,profile:'mobile-low',jordan,host,frames},null,2));
  console.log('PASS '+prefix+' real licensed Jordan and authored animated district host, matched observers; sentinel unchanged, no shader errors.');
}finally{await browser.close()}
