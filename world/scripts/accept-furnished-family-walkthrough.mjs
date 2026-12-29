/**
 * Exact #1435 native furnished-plan replay through two independently seeded
 * synthetic QA careers. Real normal touch/ACT, no pose/camera writes after
 * Continue, no user save access, no claim of uninterrupted segment continuity.
 * Run only against a separately verified isolated localhost candidate.
 */
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {QA_PLAN,UPPER,LOWER,makeFurnishedWalkthroughSeed} from './furnished-family-walkthrough-seed.mjs';
import {furnitureIsSolid} from '../src/world/life/furniture-room.js';

assert(process.argv[2] && process.argv[3], 'Required: isolated candidate URL and evidence directory');
const base = new URL(process.argv[2]);
const segment=process.env.TGG_FURNISHED_SEGMENT;
assert(['upper','lower'].includes(segment),'Set TGG_FURNISHED_SEGMENT=upper or lower; independent careers.');
const lower=segment==='lower';
const out = process.argv[3];
const qa = 'tgg-world:qa:family-house:saves:v1';
// Optional caller attestation: invoke only against a separately verified exact bundle.
const candidateSha=process.env.TGG_REVIEW_SHA||null, candidatePr=process.env.TGG_REVIEW_PR||null;
assert(candidateSha&&/^[0-9a-f]{40}$/.test(candidateSha),'Review SHA must be caller-verified full exact Git SHA');
assert(!candidatePr||(candidateSha&&/^[1-9][0-9]{0,8}$/.test(candidatePr)),'Review PR needs exact SHA and positive integer');
const maxMs=Number(process.env.TGG_COMBINED_MAX_MS||720000);
assert(Number.isSafeInteger(maxMs)&&maxMs>=60000&&maxMs<=900000,'Combined route limit must be 1–15 minutes');
const deadline=Date.now()+maxMs;
assert(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a separate loopback server only');
assert.notEqual(base.port,'29431','Existing #1419 preview is not an authorized furnished test server');
await mkdir(out, { recursive: true });
const seed=makeFurnishedWalkthroughSeed(segment);
await writeFile(join(out,'seed-receipt.json'),JSON.stringify({
 planSourceRevision:QA_PLAN.sourceRevision,planSourceReceiptSha256:QA_PLAN.sourceReceiptSha256,
 candidateSha,candidatePr:candidatePr?Number(candidatePr):null,independentSegment:segment,
 syntheticProfile:seed.profile.id,startingPose:seed.start,purchaseCost:QA_PLAN.quotedCost,
 expectedCash:QA_PLAN.expectedCash,fixtures:QA_PLAN.fixtures,room:QA_PLAN.room,
 staticCapsulePreflight:seed.routeReceipt,
 scope:'Normal save helpers reproduced exact synthetic #1435 plan, not a user save and not a continuous replay.'
},null,2));
assert.ok(seed.routeReceipt.every(r=>!r.blocked&&!r.targetBlocker&&r.error<.001),'Static capsule preflight blocked; see seed-receipt, do not launch browser');
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const canonical='tgg-world:saves:v1';
const sentinel='regular-furnished-career-must-not-change-'+segment;
const storage=[{name:canonical,value:sentinel},{name:qa,value:seed.serialized}];
const play=true;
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
    if(distance<=radius){await record('Walk '+name,{x:confirmed.player.x,z:confirmed.player.z,target:{x,z},radius,distance,pulses,released:true,speed:confirmed.player.speed,observation:await observe()});return;}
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
async function interact(re, name, {ui=false}={}) {
  await page.waitForFunction(source => new RegExp(source, 'i').test(document.querySelector('.w-prompt-label')?.textContent || ''), re.source, { timeout: 20000 });
  const before=await observe();
  await record('Interact ' + name, { prompt: await prompt.textContent(),observation:before });
  if(ui){
    // A real in-engine frame and an accompanying UI screenshot are distinct
    // artifacts. Do not count the screenshot as additional engine proof.
    const img=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(img?.startsWith('data:image/png;base64,'));
    const nameSlug=name.replace(/[^a-z0-9]+/gi,'-').toLowerCase();
    const uiFile='laundry-prompt-'+nameSlug+'.png';
    const bytes=await page.screenshot({path:join(out,uiFile)});
    await record('Prompt HUD observation '+name,{file:uiFile,sha256:createHash('sha256').update(bytes).digest('hex'),observation:before});
  }
  await page.locator('.w-touch-btn.interact').tap();
  await paint();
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
  stored:slot?.world?.life?.familyFixtures??null,room:slot?.world?.life?.familyFurniture?.room??null,placed:session.debugPlacedFurniture(),sentinel:localStorage.getItem(canonical),
  possessions:{inventory:s.world.inventory??null,wardrobe:s.world.wardrobe??null,profileInventory:s.profile.inventory??null,profileWardrobe:s.profile.wardrobe??null,
    garage:s.world.garage??null,wallet:s.world.wallet??null},
  keys:Object.keys(localStorage).sort(),clock:session.clock(),pose:session.debugPose(),
  sameSession:window.__combinedFamilyRefs?.session===session,sameCanvas:window.__combinedFamilyRefs?.canvas===document.querySelector('canvas[aria-label="TGG World play area"]')};
},{qa,canonical});
const markRefs=()=>page.evaluate(()=>{window.__combinedFamilyRefs={session:window.__TGG_WORLD__.session,canvas:document.querySelector('canvas[aria-label="TGG World play area"]')};});
// Read-only diagnostic snapshots; distances between mesh centres are
// proximity candidates, not proof of skinned-triangle intersection. Prompt
// hit testing is input geometry, not a statement that text is visually clear.
const observe=()=>page.evaluate(()=>{
 const s=window.__TGG_WORLD__.session,p=s.debugPose().player;
 const familyIds=['denise-stackhouse','ray-stackhouse','nia-stackhouse'];
 const npcs=typeof s.debugNpcs==='function'?s.debugNpcs().filter(n=>familyIds.includes(n.id)):null;
 const rows=npcs?[{id:'player',x:p.x,z:p.z},...npcs]:[];
 const pairDistances=[];for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const d=Math.hypot(rows[i].x-rows[j].x,rows[i].z-rows[j].z);
  pairDistances.push({a:rows[i].id,b:rows[j].id,metres:Number(d.toFixed(3)),closeProximity:d<.84,nearCoincident:d<.20});
 }
 const box=e=>{if(!e)return null;const b=e.getBoundingClientRect(),style=getComputedStyle(e);
 const cx=b.x+b.width/2,cy=b.y+b.height/2;
 return {rect:{x:b.x,y:b.y,w:b.width,h:b.height},viewportClipped:b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight,
 display:style.display,visibility:style.visibility,opacity:style.opacity,pointerEvents:style.pointerEvents,
 scroll:{width:e.scrollWidth,height:e.scrollHeight,clientWidth:e.clientWidth,clientHeight:e.clientHeight},
 centerHit:document.elementFromPoint(cx,cy)?.className?.toString?.()??null};};
 const label=document.querySelector('.w-prompt-label'),touch=document.querySelector('.w-touch-btn.interact');
 return {pose:p,familyNpcReadAvailable:!!npcs,npcs,pairDistances,interpretation:'Planar live mesh-centre distance, not geometric intersection.',
   prompt:{text:label?.textContent??null,label:box(label),wrapper:box(label?.closest('.w-prompt')),act:box(touch),viewport:{width:innerWidth,height:innerHeight}},
   seating:typeof s.debugSeating==='function'?s.debugSeating().indoor:null};
});
const deck=[];
function assertFurnished(v){
 assert.equal(v.sentinel,sentinel);
 assert.equal(v.profile.id,seed.profile.id);assert.equal(v.cash,QA_PLAN.expectedCash);
 assert.deepEqual(v.entry,seed.entry);
 assert.deepEqual(v.stored,QA_PLAN.fixtures);assert.deepEqual(v.fixture.plan,QA_PLAN.fixtures);
 assert.equal(v.fixture.livingPreset,'wide');assert.equal(v.fixture.livingRoom.minX,-12);
 assert.equal(v.fixture.coffeeLayout,'south');assert.equal(v.fixture.sectionalLayout,'wall');
 assert.deepEqual(v.room,QA_PLAN.room);assert.equal(v.placed.length,QA_PLAN.room.items.length);
 for(const i of QA_PLAN.room.items){const live=v.placed.find(x=>x.name==='bought:'+i.id);
  assert.ok(live,'Missing live placed item '+i.id);assert.equal(live.position[0],i.x);assert.equal(live.position[2],i.z);
  assert.equal(live.collider,furnitureIsSolid(i));assert.ok(live.meshes>0);
 }
}
async function capture(name){
 const settled=await settledPose();
 const capture=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;const a=s.debugPose();const png=s.captureFrame();return {pose:a,png,draws:s.debugState.perf.drawCalls};});
 const a=capture.pose;
 assert.equal(a.scene,'scene-family-home');assert.equal(a.mode,'foot');assert.ok(capture.draws>10,'No rendered 3D scene');
 assert.ok(Math.hypot(a.player.x-settled.player.x,a.player.z-settled.player.z)<.02,'Capture must use neutral measured pose');
 assert.ok(capture.png?.startsWith('data:image/png;base64,'),'Real engine PNG required');
 const png=Buffer.from(capture.png.split(',')[1],'base64');assert.ok(png.length>1000&&png.subarray(1,4).toString()==='PNG');
 const frame={name,scene:a.scene,player:a.player,camera:a.camera,draws:capture.draws,viewport:page.viewportSize(),width:png.readUInt32BE(16),height:png.readUInt32BE(20),sha256:createHash('sha256').update(png).digest('hex'),inEngine:true,renderedInCaptureTask:true};
 assert.ok(frame.width>100&&frame.height>100);
 await writeFile(join(out,name+'.png'),png);deck.push(frame);
 const current=await state();assertFurnished(current);
 await record('Captured '+name,{...frame,observation:await observe(),placed:current.placed});
}
async function route(points){for(const [x,z,n,r] of points)await walk(x,z,n,r);}
function ensureSave(before,after,{allowFixture=false}={}){
 // Deliberately keep the original raw regular-career guard, rather than
 // asserting whole life-slice equality during normal elapsed gameplay.
 assert.equal(after.sentinel,sentinel);assert.deepEqual(after.profile,before.profile);assert.equal(after.cash,before.cash);assert.deepEqual(after.entry,before.entry);
 assert.deepEqual(after.possessions,before.possessions);assertFurnished(before);assertFurnished(after);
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
let pass=false,blocker=null;
try{
 console.log('Opening independently seeded, synthetic furnished '+segment+' career');
 await page.goto(base.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
 await checkScene('scene-family-home');await skip();await paint();await markRefs();
 const initial=await state();assertFurnished(initial);
 assert.ok(Math.hypot(initial.pose.player.x-seed.start.x,initial.pose.player.z-seed.start.z)<.15,'Continue did not restore synthetic checkpoint.');
 await capture(lower?'00-independent-lower-hall-seed':'00-independent-upper-bedroom-seed');
 if(!lower){
  await route(UPPER.sister);await capture('01-sister-room');
  await route(UPPER.parents);await capture('02-parents-bedroom');
  await route(UPPER.ensuite);await capture('03-parents-ensuite');
  await route(UPPER.patio);await capture('04-rear-patio');
  await route(UPPER.shed);await capture('05-shed-exterior-only');
  await route(UPPER.return);await capture('06-upper-hall-return');
 }else{
  await route(LOWER.bathroom);await capture('01-furnished-bathroom');
  await route(LOWER.living);await capture('02-living-room');
  await route(LOWER.wing);await capture('03-furnished-wide-west-wing');
  await route(LOWER.kitchen);await capture('04-kitchen');
  await route(LOWER.washer);
  const beforeLaundry=await state();const laundry=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugFamilyLaundry());
  assert.ok((await laundry()).every(m=>m.status==='idle'));await capture('05-laundry-idle');
  await interact(/start washer/i,'start washer',{ui:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='washer')?.angle>.05);
  assert.equal((await laundry()).find(m=>m.id==='dryer').status,'idle');await capture('06-washer-running');
  await interact(/stop washer/i,'stop washer',{ui:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='washer')?.status==='idle');
  await route(LOWER.dryer);await interact(/start dryer/i,'start dryer',{ui:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().find(m=>m.id==='dryer')?.angle>.05);
  assert.equal((await laundry()).find(m=>m.id==='washer').status,'idle');await capture('07-dryer-running');
  await interact(/stop dryer/i,'stop dryer',{ui:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyLaundry().every(m=>m.status==='idle'));
  ensureSave(beforeLaundry,await state());
  await route(LOWER.fridge);
  const beforeFridge=await state();const fridge=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugManualFridge());
  assert.equal((await fridge()).targetOpen,false);await interact(/open fridge/i,'open stocked fridge');
  await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugManualFridge();return f.targetOpen&&f.stocked&&f.open>.85;});
  await capture('08-stocked-fridge-open');
  await interact(/close fridge/i,'close stocked fridge');await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugManualFridge();return !f.targetOpen&&f.open<.05;});
  await capture('09-fridge-closed');ensureSave(beforeFridge,await state());
  await route(LOWER.garage);await capture('10-garage');
 }
 const end=await state();ensureSave(initial,end);assert.ok(end.sameSession&&end.sameCanvas);
 await resume('scene-family-home');await skip();await markRefs();
 const resumed=await state();assertFurnished(resumed);ensureSave(end,resumed);
 assert.ok(Math.hypot(end.pose.player.x-resumed.pose.player.x,end.pose.player.z-resumed.pose.player.z)<.8,'Continue did not restore walked-to position');
 assert.equal(await canonicalGuard(),sentinel);await capture(lower?'11-lower-save-continue-garage':'07-upper-save-continue-hall');
 assert.deepEqual(errors,[]);assert.equal(deck.length,lower?12:8);
 assert.ok(new Set(deck.map(f=>f.sha256)).size>=(lower?10:7),'Distinct actual rendered frames required');pass=true;
}catch(error){
 blocker={message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null),errors};
 console.error('Blocked',JSON.stringify(blocker));await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});process.exitCode=1;
}finally{
 clearTimeout(timer);
 const route=lower?'Independent saved hall → bathroom → living and wide furnished wing → kitchen → washer/dryer ACT → stocked fridge ACT → garage → Save/Continue':'Independent saved bedroom → sister room → parents/ensuite → rear patio and shed exterior only → hall → Save/Continue';
 const scope='Independent synthetic '+segment+' furnished career with exact plan from #1435 native receipt; no claim of uninterrupted cross-segment walking.';
 const isolationObserved=await canonicalGuard().then(v=>v===sentinel).catch(()=>null);
 await writeFile(join(out,'receipt.json'),JSON.stringify({pass,scope,segment,route,candidateSha,candidatePr:candidatePr?Number(candidatePr):null,identitySource:'caller verified exact candidate bundle',
 planSourceRevision:QA_PLAN.sourceRevision,planSourceReceiptSha256:QA_PLAN.sourceReceiptSha256,seededFixtures:QA_PLAN.fixtures,seededRoom:QA_PLAN.room,syntheticCash:QA_PLAN.expectedCash,
 normalInput:true,actualRenderedFrames:deck.length,ordinarySaveUntouched:pass&&isolationObserved===true,isolatedSentinelObservedAtEnd:isolationObserved,
 seededFixtureAndFurnitureContinued:pass,blocker,frames:deck,evidence,errors},null,2));
 const item={id:'walkthrough-furnished-house-'+segment,kind:'walkthrough',title:'Furnished house '+segment+' QA segment',state:pass?'passed':'blocked',
 evidence:pass?`${deck.length} actual engine captures from independent synthetic furnished career; normal touch/ACT, exact 8 purchased pieces and fixture retained on Continue, regular save sentinel unchanged; no cross-segment continuity claim.`:`Stopped before complete furnished route/save acceptance; ${deck.length} actual engine captures; no full pass claimed.`,
 proof:pass?{renderedFrames:deck.length,saveIsolation:true,route}:null};
 await writeFile(join(out,'review-feed.json'),JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha:candidateSha,...(candidatePr?{pr:Number(candidatePr)}:{}),updatedAt:new Date().toISOString(),items:[item]},null,2));
 await browser.close().catch(()=>{});
}
