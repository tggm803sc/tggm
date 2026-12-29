/**
 * Real Chromium, no save or pose manipulation in acceptance mode. Camera-only
 * shots are separate from gameplay proof. Run against an isolated localhost build.
 */
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {changeFamilyFixtures} from '../src/world/life/family-fixtures.js';

assert(process.argv[2] && process.argv[3], 'Required: isolated candidate URL and evidence directory');
const base = new URL(process.argv[2]);
const mode='play';
const lower=process.env.TGG_COMBINED_SEGMENT==='lower';
assert(!process.env.TGG_COMBINED_SEGMENT||lower,'Unknown combined QA segment');
const out = process.argv[3];
const qa = 'tgg-world:qa:family-house:saves:v1';
// Optional caller attestation: invoke only against a separately verified exact bundle.
const candidateSha=process.env.TGG_REVIEW_SHA||null, candidatePr=process.env.TGG_REVIEW_PR||null;
assert(!candidateSha||/^[0-9a-f]{40}$/.test(candidateSha),'Review SHA must be full exact lower-case Git SHA');
assert(!candidatePr||(candidateSha&&/^[1-9][0-9]{0,8}$/.test(candidatePr)),'Review PR needs exact SHA and positive integer');
const maxMs=Number(process.env.TGG_COMBINED_MAX_MS||720000);
assert(Number.isSafeInteger(maxMs)&&maxMs>=60000&&maxMs<=900000,'Combined route limit must be 1–15 minutes');
const deadline=Date.now()+maxMs;
assert(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a separate loopback server only');
assert(['play', 'captures'].includes(mode));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const canonical = 'tgg-world:saves:v1';
const sentinel = 'regular-career-must-not-change';
const storage=[{name:canonical,value:sentinel}];
if(lower){
  // Independent disposable saved hall checkpoint, matching the previous
  // upper route's last measured return location. NOT a continuous replay
  // of its browser context or a claim to have applied the fixture here.
  let {save}=createCareerSave({profile:{id:'combined-lower-house-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
  save.world.hour=10;save.world.timeOfDay='day';
  const design=changeFamilyFixtures(save,{version:1,mirror:'higher'});assert.ok(design.ok);
  save=withWorldPosition(design.save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:0,z:-6.36,y:.03,heading:0},vehicle:null,seatId:null});
  const mem=new Map();assert.ok(writeSave(save,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
  storage.push({name:qa,value:mem.get(SAVE_KEY)});
}
const play = mode === 'play';
const portrait = play && process.env.TGG_FAMILY_VIEWPORT === 'portrait';
const page = await browser.newPage({
  viewport: portrait ? { width: 390, height: 844 } : { width: 720, height: 440 },
  hasTouch: play, isMobile: play,
  storageState: { cookies: [], origins: [{ origin: base.origin,
    localStorage: storage }] },
});
const cdp = await page.context().newCDPSession(page);
await page.emulateMedia({ reducedMotion: 'no-preference' });
page.setDefaultTimeout(65000);
const timer = setTimeout(() => { console.error('Combined QA deadline expired; closing isolated browser'); browser.close().catch(() => {}); }, Math.max(1, deadline-Date.now()));
timer.unref();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', line => {
  if (/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(line.text())) errors.push(line.text());
});
const prompt = page.locator('.w-prompt-label');
const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
const entry = () => page.evaluate(() => window.__TGG_WORLD__.save.world.entry);
const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const checkScene = scene => page.waitForFunction(value => window.__TGG_WORLD__?.session.debugPose().scene === value, scene);
const skip = async () => {
  const skipButton = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skipButton.isVisible()) await skipButton.click();
};
const evidence = [];
async function record(name, value = {}) {
  evidence.push({ name, ...value });
  console.log(name, JSON.stringify(value));
}
// Pulse the real touch stick, release, then measure a neutral and stable
// simulation pose on consecutive animation frames. Never stop a held stick
// based on its pre-release coordinate (the older test overshot on release).
async function renderedTicks(count, limitMs=10000){
 return page.evaluate(({count,limitMs})=>new Promise((resolve,reject)=>{
  let delivered=0,id=0;
  const timeout=setTimeout(()=>{
    cancelAnimationFrame(id);
    // Always release at the existing deadline. A slow software renderer can
    // deliver some rather than every requested tick; the actual released,
    // settled pose and subsequent engine PNG still gate every waypoint.
    if(delivered>0)resolve({delivered,requested:count,partial:true});
    else reject(Error('Zero animation frames during bounded touch pulse'));
  },limitMs);
  const advance=()=>{if(++delivered>=count){clearTimeout(timeout);resolve({delivered,requested:count,partial:false});}else id=requestAnimationFrame(advance);};
  id=requestAnimationFrame(advance);
 }),{count,limitMs});
}
async function settledPose(){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  let previous=null,id=0,stable=0;
  const timeout=setTimeout(()=>{cancelAnimationFrame(id);reject(Error('Released input did not settle at a rendered foot pose'));},12000);
  const sample=()=>{
   const session=window.__TGG_WORLD__?.session,p=session?.debugPose();
   const neutral=p?.mode==='foot'&&p.player.speed<=.01&&!document.querySelector('.w-stick.engaged');
   const sceneReady=session?.debugState?.perf?.drawCalls>10&&!!document.querySelector('canvas[aria-label="TGG World play area"]');
   const still=previous&&p&&previous.scene===p.scene&&Math.hypot(previous.player.x-p.player.x,previous.player.z-p.player.z)<.015&&Math.abs(previous.player.y-p.player.y)<.015;
   stable=neutral&&sceneReady&&still?stable+1:0;previous=p;
   if(stable>=2){clearTimeout(timeout);resolve(p);return;}
   id=requestAnimationFrame(sample);
  };id=requestAnimationFrame(sample);
 }));
}
async function walk(x,z,name,radius=.52){
 const until=Math.min(deadline,Date.now()+55000);
 let best=Infinity,advancedAt=Date.now(),pulses=0,held=false,last=null;
 try{
  // Initial neutral pose also ensures the preceding waypoint or action did
  // not leave held controls. rAF observes simulation, final PNG confirms
  // an engine-renderable scene without changing player/camera coordinates.
  await skip();last=await settledPose();
  while(Date.now()<until&&pulses<72){
   assert.equal(last.scene,'scene-family-home','Route unexpectedly left family lot');
   const p=last.player,dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);
   if(gap<=radius){
    const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(image?.startsWith('data:image/png;base64,'),'No engine frame at settled waypoint');
    const confirmed=await settledPose(),distance=Math.hypot(confirmed.player.x-x,confirmed.player.z-z);
    if(distance<=radius){await record('Walk '+name,{x:confirmed.player.x,z:confirmed.player.z,target:{x,z},radius,distance,pulses,released:true,speed:confirmed.player.speed});return;}
    last=confirmed;continue;
   }
   if(gap<best-.03){best=gap;advancedAt=Date.now();}
   if(Date.now()-advancedAt>20000)throw Error('No settled ordinary movement progress toward '+name);
   const angle=p.yaw+p.orbitYaw;
   // The actual HUD applies 0.18 deadzone, then rescales remaining travel.
   // Large gaps get a few frames at walking speed; near the target use a
   // one-frame low-strength nudge to avoid passing the strict radius.
   const strength=Math.max(.14,Math.min(.9,gap*.62)),raw=.18+.82*strength;
   const vx=(-dx*Math.cos(angle)+dz*Math.sin(angle))*raw/gap;
   const vy=-(dx*Math.sin(angle)+dz*Math.cos(angle))*raw/gap;
   const rect=await page.locator('.w-stick').boundingBox();assert.ok(rect,'No touch joystick in gameplay');
   const count=gap>4?8:gap>2.2?5:gap>.85?2:1;
   held=true;
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2+rect.width*.38*vx,y:rect.y+rect.height/2+rect.width*.38*vy}]});
    const tickReceipt=await renderedTicks(count);
    assert.ok(tickReceipt.delivered>0&&tickReceipt.delivered<=count);
    if(tickReceipt.partial)await record('Partial bounded pulse released',{waypoint:name,...tickReceipt});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=false;}
   pulses++;last=await settledPose();
  }
  throw Error('Bounded touch pulse route blocked at '+name);
 }catch(error){await record('Waypoint blocked '+name,{message:error.message,target:{x,z},radius,pulses,settled:last,held});throw error;}
 finally{if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});}
}
async function interact(re, name) {
  await page.waitForFunction(source => new RegExp(source, 'i').test(document.querySelector('.w-prompt-label')?.textContent || ''), re.source, { timeout: 20000 });
  await record('Interact ' + name, { prompt: await prompt.textContent() });
  await page.locator('.w-touch-btn.interact').tap();
  await paint();
}
async function newLife() {
  console.log('Opening Game', base.href);
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  console.log('Waiting for Chester rendering');
  await checkScene('scene-family-home');
  await skip();
}
async function resume(scene, { saveFirst = true } = {}) {
  if (saveFirst) {
    await page.getByRole('button', { name: /^pause/i }).first().click();
    await page.getByRole('button', { name: /save career/i }).click();
    await page.getByText('Career saved.', { exact: true }).waitFor();
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click();
  await checkScene(scene);
  await paint();
}
// This script deliberately requires a disposable QA build. Never use a live
// origin, or a context with a user's real profile. No debug camera/pose writes.
const canonicalGuard=()=>page.evaluate(key=>localStorage.getItem(key),canonical);
const defaultNeeds={energy:62,mood:58,inspiration:54,social:46,comfort:65,hunger:75,hygiene:74,stress:25};
const state=()=>page.evaluate(({qa,canonical})=>{
 const {save:s,session} = window.__TGG_WORLD__;
 const life=s.world.life??{};
 const slot=JSON.parse(localStorage.getItem(qa)||'null')?.slots?.find(x=>x.profile?.id===s.profile.id);
 return {profile:s.profile,entry:s.world.entry,cash:s.profile.cash,life,fixture:session.debugFamilyFixtures(),
  stored:slot?.world?.life?.familyFixtures??null,sentinel:localStorage.getItem(canonical),
  possessions:{inventory:s.world.inventory??null,wardrobe:s.world.wardrobe??null,profileInventory:s.profile.inventory??null,profileWardrobe:s.profile.wardrobe??null,
    garage:s.world.garage??null,wallet:s.world.wallet??null},
  keys:Object.keys(localStorage).sort(),clock:session.clock(),pose:session.debugPose(),
  sameSession:window.__combinedFamilyRefs?.session===session,sameCanvas:window.__combinedFamilyRefs?.canvas===document.querySelector('canvas[aria-label="TGG World play area"]')};
},{qa,canonical});
const markRefs=()=>page.evaluate(()=>{window.__combinedFamilyRefs={session:window.__TGG_WORLD__.session,canvas:document.querySelector('canvas[aria-label="TGG World play area"]')};});
const deck=[];
async function capture(name){
 await paint();
 const a=await pose(),info=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState);
 assert.equal(a.scene,'scene-family-home');assert.equal(a.mode,'foot');assert.ok(info.perf.drawCalls>10,'No rendered 3D scene');
 const data=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
 assert.ok(data?.startsWith('data:image/png;base64,'),'Real engine PNG required');
 const png=Buffer.from(data.split(',')[1],'base64');assert.ok(png.length>1000&&png.subarray(1,4).toString()==='PNG');
 const frame={name,scene:a.scene,player:a.player,camera:a.camera,draws:info.perf.drawCalls,viewport:page.viewportSize(),width:png.readUInt32BE(16),height:png.readUInt32BE(20),sha256:createHash('sha256').update(png).digest('hex'),inEngine:true};
 assert.ok(frame.width>100&&frame.height>100);
 await writeFile(join(out,name+'.png'),png);deck.push(frame);await record('Captured '+name,frame);
}
async function route(points){for(const [x,z,n,r] of points)await walk(x,z,n,r);}
function ensureSave(before,after,{allowFixture=false}={}){
 // Deliberately keep the original raw regular-career guard, rather than
 // asserting whole life-slice equality during normal elapsed gameplay.
 assert.equal(after.sentinel,sentinel);assert.deepEqual(after.profile,before.profile);assert.equal(after.cash,before.cash);assert.deepEqual(after.entry,before.entry);
 assert.deepEqual(after.possessions,before.possessions);
 const baseLife={version:1,stage:'family-home',apartment:null,travel:null,atlas:null,education:null,producer:null};
 const withoutClock=l=>{const {activities,lastAction,createdAt,familyFixtures,...rest}=l;return {...baseLife,...rest};};
 assert.deepEqual(withoutClock(after.life),withoutClock(before.life),'Nonclock life/paid laundry changes');
 if(!allowFixture)assert.deepEqual(after.life.familyFixtures??null,before.life.familyFixtures??null);
 const b=before.life.activities??{stats:defaultNeeds,history:[],last:null,count:0};const a=after.life.activities??{stats:defaultNeeds,history:[],last:null,count:0};
 const {stats:bs,...bc}=b;const {stats:as,...ac}=a;assert.deepEqual(ac,bc,'No activity reward, purchase, or receipt');
 for(const key of Object.keys(defaultNeeds)){assert.ok(Number.isFinite(as[key])&&as[key]>=0&&as[key]<=100,`Needs bounds ${key}`);if(['mood','inspiration','social'].includes(key))assert.equal(as[key],bs[key]);else if(key==='stress')assert.ok(as[key]>=bs[key]-1e-6);else assert.ok(as[key]<=bs[key]+1e-6);}
 const action=after.life.lastAction?.action;
 assert.ok(action===before.life.lastAction?.action||action==='life-needs:clock'||(allowFixture&&action==='family-fixture-design'),'Unexpected persisted action');
 // Clock measured in actual in-game minutes, plus one clock flush allowance.
 const elapsed=(after.clock.day-before.clock.day)*1440+(after.clock.hour-before.clock.hour)*60;
 assert.ok(elapsed>=-0.1,'Clock ran backwards outside paused preview');
 const cap=Math.max(0,elapsed)+120;
 for(const [k,rate] of Object.entries({energy:.07,comfort:.09,stress:.025,hunger:.10,hygiene:.055}))assert.ok(Math.abs(as[k]-bs[k])<=rate*cap+1e-6,`Unbounded clock-only needs ${k}`);
 assert.ok(!after.keys.some(k=>/laundry/i.test(k)&&!before.keys.includes(k)),'Unexpected persisted laundry storage key');
}
let pass=false, blocker=null;
try{
 let initial;
 if(lower){
   console.log('Opening INDEPENDENT disposable saved hall checkpoint (not uninterrupted upper route)');
   await page.goto(base.href,{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
   await checkScene('scene-family-home');await paint();
   assert.equal(await canonicalGuard(),sentinel,'Must be a QA-scoped build');
   await markRefs();initial=await state();
   assert.ok(Math.hypot(initial.pose.player.x,initial.pose.player.z+6.36)<.15);
   assert.deepEqual(initial.fixture.plan,{version:1,mirror:'higher'});
   assert.deepEqual(initial.stored,initial.fixture.plan);
   assert.equal(initial.fixture.height,1.75);assert.equal(initial.fixture.glassHeight,1.75);
   await capture('00-lower-hall-seed');
 }else{
 await newLife();assert.equal(await canonicalGuard(),sentinel,'Must be a QA-scoped build');await capture('00-in-bed');
 await interact(/get out of bed/,'wake up');
 await route([[-4.8,-3.03,'bedroom aisle',.45],[-1.5,-3,'bedroom door',.45],[-2,-5.7,'sister hall',.30],[-2,-8.50,'sister bedroom',.35]]);
 await markRefs();initial=await state();assert.equal(initial.fixture.height,1.60);assert.equal(initial.stored,null);assert.equal(initial.sentinel,sentinel);
 await capture('01-sister-room-original');
 await page.keyboard.press('b');const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
 await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();const paused=await state();
 await panel.getByLabel('Sister bedroom mirror height').selectOption('higher');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyFixtures()?.height===1.75);
 const preview=await state();assert.equal(preview.stored,null);assert.equal(preview.fixture.plan.mirror,'original');assert.deepEqual(preview.clock,paused.clock);assert.ok(preview.sameSession&&preview.sameCanvas);
 await panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await dialog.waitFor({state:'hidden'});
 const applied=await state();assert.ok(applied.sameSession&&applied.sameCanvas);assert.deepEqual(applied.fixture.plan,{version:1,mirror:'higher'});assert.deepEqual(applied.stored,applied.fixture.plan);assert.equal(applied.fixture.height,1.75);assert.equal(applied.fixture.glassHeight,1.75);assert.ok(Math.hypot(applied.pose.player.x-initial.pose.player.x,applied.pose.player.z-initial.pose.player.z)<.05);ensureSave(initial,applied,{allowFixture:true});
 await capture('02-sister-room-applied');await route([[-2,-7.75,'ordinary movement after apply',.20],[-2,-5.7,'sister room exit',.28],[1.65,-5.4,'parents hall approach',.27],[4.60,-5.4,'parents bedroom',.26]]);await capture('03-parents-bedroom');
 await route([[5.05,-6.55,'ensuite approach',.23],[5.05,-8.38,'parents ensuite',.23]]);await capture('04-parents-ensuite');
 await route([[5.05,-6.55,'ensuite return',.23],[4.6,-5.4,'parents room return',.26],[1.65,-5.4,'parents hall exit',.27],[0,-6,'rear door interior',.35],[0,-8.2,'rear door through to patio',.35]]);await capture('05-rear-patio');
 await route([[0,-10.9,'patio west of table',.3],[0,-12.13,'wide rear passage east',.22],[-7.6,-12.13,'rear passage west',.22],[-7.6,-8.63,'shed west approach',.22],[-7.12,-8.63,'shed exterior door',.22]]);await capture('06-shed-exterior-only');
 await route([[-7.6,-8.63,'shed return',.22],[-7.6,-12.13,'west rear return',.22],[0,-12.13,'east rear return',.22],[0,-10.9,'patio return',.3],[0,-8.2,'step return',.35],[0,-6,'rear door return',.35]]);
 }
 await route([[-1.5,-1,'hall return',.36],[-1.6,1.91,'bath approach',.25],[-4.44,1.91,'bathroom through door',.22]]);await capture('07-bathroom');
 await route([[-1.6,1.91,'bathroom exit',.26],[-1.6,2.8,'living opening',.40],[-1.6,4.2,'living room',.45]]);await capture('08-living');
 // Same short physical doorway approach used in local laundry acceptance.
 await route([[-1.6,2.8,'living return',.40],[0.3,1.58,'kitchen door approach',.35],[3.7,1.58,'kitchen physical door',.28]]);await capture('09-kitchen');
 await route([[6.6,1.20,'utility doorway approach',.25],[6.6,-1.94,'utility entrance',.24],[4.2,-2.05,'washer approach',.21]]);
 const beforeLaundry=await state();const laundry=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugFamilyLaundry());assert.ok((await laundry()).every(m=>m.status==='idle'));await capture('10-laundry-idle');
 await interact(/start washer/i,'start washer');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='washer')?.angle>.05);assert.equal((await laundry()).find(m=>m.id==='dryer').status,'idle');await capture('11-washer-running');
 await interact(/stop washer/i,'stop washer');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='washer')?.status==='idle');
 await walk(5.1,-2.05,'dryer approach',.21);await interact(/start dryer/i,'start dryer');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='dryer')?.angle>.05);assert.equal((await laundry()).find(m=>m.id==='washer').status,'idle');await capture('12-dryer-running');
 await interact(/stop dryer/i,'stop dryer');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().every(m=>m.status==='idle'));ensureSave(beforeLaundry,await state());
 await route([[6.6,-1.94,'utility return approach',.24],[6.6,1.20,'utility exit',.25],[7.62,1.25,'stocked fridge safe handle',.18]]);
 const beforeFridge=await state();const fridge=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugManualFridge());assert.equal((await fridge()).targetOpen,false);await interact(/open fridge/i,'open stocked fridge');await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugManualFridge();return f.targetOpen&&f.stocked&&f.open>.85;});await capture('13-fridge-open');await interact(/close fridge/i,'close stocked fridge');await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugManualFridge();return !f.targetOpen&&f.open<.05;});ensureSave(beforeFridge,await state());
 await route([[7.75,3,'kitchen east aisle',.38],[8.35,3.25,'garage approach',.29],[10.05,3.25,'garage side door',.42],[10.52,2.91,'garage parked car',.42]]);await capture('14-garage');
 const end=await state();ensureSave(initial,end,{allowFixture:!lower});assert.ok(end.sameSession&&end.sameCanvas);assert.deepEqual(end.stored,{version:1,mirror:'higher'});
 await resume('scene-family-home');const resumed=await state();assert.deepEqual(resumed.fixture.plan,{version:1,mirror:'higher'});assert.equal(resumed.fixture.height,1.75);assert.equal(resumed.fixture.glassHeight,1.75);assert.deepEqual(resumed.stored,resumed.fixture.plan);assert.ok(Math.hypot(end.pose.player.x-resumed.pose.player.x,end.pose.player.z-resumed.pose.player.z)<.8,'Continue did not restore walked-to garage position');ensureSave(end,resumed);assert.equal(await canonicalGuard(),sentinel);await capture('15-continued-in-garage');
 assert.deepEqual(errors,[]);assert.ok(lower?deck.length===10&&new Set(deck.map(x=>x.sha256)).size>=8:deck.length===16&&new Set(deck.map(x=>x.sha256)).size>10);pass=true;
} catch(error){
 blocker={message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null),errors};console.error('Blocked',JSON.stringify(blocker));
 await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});process.exitCode=1;
} finally {
 clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,candidateSha,candidatePr:candidatePr?Number(candidatePr):null,identitySource:candidateSha?'caller verified exact candidate bundle':null,scope:lower?'independent disposable saved hall checkpoint; lower-floor only, no continuous upper route claimed':'isolated fresh-career combined family house; shed exterior only',normalInput:true,actualRenderedFrames:deck.length,ordinarySaveUntouched:pass,fixtureAppliedAndContinued:pass&&!lower,seededFixtureContinued:pass&&lower,blocker,frames:deck,evidence,errors},null,2));
 if(candidateSha){
  const route=lower?'Independent saved hall checkpoint → bathroom → living → kitchen → washer/dryer → stocked fridge → garage → Save and Continue; upper-route continuity not claimed':'Bed → sister room mirror Apply → parents bedroom/ensuite → rear patio and shed exterior → bathroom → living → kitchen → washer/dryer → stocked fridge → garage → Save and Continue';
  const item={id:lower?'walkthrough-house-lower':'walkthrough-house',kind:'walkthrough',title:lower?'House lower-floor QA segment':'House AI walkthrough',state:pass?'passed':'blocked',evidence:pass?lower?`${deck.length} actual engine captures from independent disposable hall save; normal touch/ACT and fixture retained after Continue; regular career sentinel unchanged; not uninterrupted.`:`${deck.length} actual engine captures; normal touch/ACT and native B editor; fixture persisted after Continue; regular career sentinel unchanged.`:`Stopped before final route/save acceptance; ${deck.length} actual engine captures; no full walkthrough or isolation result claimed.`,proof:pass?{renderedFrames:deck.length,saveIsolation:true,route}:null};
  await writeFile(join(out,'review-feed.json'),JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha:candidateSha,...(candidatePr?{pr:Number(candidatePr)}:{}),updatedAt:new Date().toISOString(),items:[item]},null,2));
 }
 await browser.close().catch(()=>{});
}
