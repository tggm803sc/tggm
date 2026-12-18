import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { completeMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { MAYA_INTRO_MISSION_ID, MAYA_TERMS, mayaInvitation } from '../src/world/maya-story.js';
import { UPTOWN_CLUBS, UPTOWN_PROMOTER_DESK } from '../src/world/uptown-club-catalog.js';

const [address, output, only] = process.argv.slice(2);
const url = new URL(address);
assert.equal(url.protocol, 'http:');
assert.equal(url.hostname, '127.0.0.1');
assert(output, 'Supply a disposable receipt directory');
const runCase = new Set(only ? [only] : ['maya','afterline','violet-switch','reduced']);
assert([...runCase].every(id=>['maya','afterline','violet-switch','reduced'].includes(id)), 'Unrecognized case');
await mkdir(output, { recursive: true });
const qaKey = 'tgg-world:qa:family-house:saves:v1';
const sentinel = 'authored-story-qa: do not change the regular career';
const { profile } = createPlayerProfile({ avatar:defaultAvatarConfig({name:'Story QA'}),
  backgroundId:'graft', careerId:'producer', now:10 });
const base = completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
let browser, context, page;
const errors = [], external = [], cases = [];
const session = fn => page.evaluate(fn);
const pose = () => session(() => window.__TGG_WORLD__.session.debugPose());
const camera = () => session(() => window.__TGG_WORLD__.session.cameraPose());
const modal = () => page.getByRole('dialog', {name:'Conversation',exact:true});
const line = () => modal().locator('.w-dialogue-line');
const prompt = label => page.getByRole('button', { name:label });
const shot = (id,kind) => page.waitForFunction(([id,kind]) => {
  const session = window.__TGG_WORLD__?.session;
  const frame = session?.debugLiveDialogue();
  const card = document.querySelector('.w-dialogue--cinematic .w-dialogue-speaker');
  return frame?.npcId === id && frame.kind === kind && card && {
    ...frame, caption: card.textContent, camera:session.cameraPose(),
    player:session.debugPose().player,
  };
},[id,kind],{timeout:60000,polling:100}).then(r => r.jsonValue());
async function open({reducedMotion='no-preference', mobile=false}={}) {
  await browser?.close();
  browser = await chromium.launch({ executablePath:process.env.TGG_CHROME,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] });
  const data = new Map();
  const stand = withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
    player:{x:4.4,z:3.6,y:0,heading:0},vehicle:null,seatId:null});
  assert(writeSave(stand,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}).ok);
  context = await browser.newContext({viewport:mobile?{width:390,height:640}:{width:790,height:550},
    hasTouch:mobile,isMobile:mobile,reducedMotion,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.route(target => ['http:','https:'].includes(target.protocol) && target.origin !== url.origin,
    route => {
      external.push(new URL(route.request().url()).origin);
      return route.abort();
    });
  page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', error=>errors.push(error.message));
  page.on('crash', ()=>console.error('Browser page crashed'));
  page.on('console', m=>{ if(m.type()==='error') console.error('PAGE CONSOLE',m.text()); });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugLiveDialogue,null,{timeout:90000});
  await session(() => {
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.skipCinematic?.();
  });
}
async function clean() {
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
}
async function record(name,extra) {
  await clean();
  cases.push({name,...extra,unchangedRegularSave:true});
  await writeFile(output+'/authored-story-dialogue'+(only?'-'+only:'')+'.json',JSON.stringify({cases},null,2));
  console.log('PASS',name);
}
async function cameraProof(id,name,before,view) {
  const [over,both] = [await shot(id,'over-the-shoulder'),await shot(id,'two-shot')];
  assert.equal(over.caption,name);
  assert.equal(both.caption,name);
  assert(Math.hypot(...both.camera.pos.map((v,i)=>v-view.pos[i]))>.27);
  assert(Math.hypot(both.player.x-before.player.x,both.player.z-before.player.z)<.08);
  return {over,both};
}
async function release() {
  await modal().waitFor({state:'hidden'});
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugLiveDialogue());
}
async function promoter(club,{mobile=false,reduced=false}={}) {
  const start = {...UPTOWN_PROMOTER_DESK,x:UPTOWN_PROMOTER_DESK.x-1.3,z:UPTOWN_PROMOTER_DESK.z+.55,heading:2.0};
  const result = await page.evaluate(({club,start})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugSetHour(23.15);
    const entered=s.enterScene('scene-venue-'+club.id,{spawn:start});
    return {entered,npc:s.debugNpcs().find(n=>n.id===club.promoterId)};
  },{club,start});
  assert.equal(result.entered.scene,'scene-venue-'+club.id);
  assert.equal(result.npc?.name,club.promoter);
  const interact = prompt(new RegExp('talk residency with '+club.promoter,'i'));
  await interact.waitFor({state:'visible'});
  const [before,view] = [await pose(),await camera()];
  if (mobile) await interact.tap();
  else await page.keyboard.press('e',{delay:120});
  await modal().waitFor();
  assert.match(await line().textContent(),/two released singles/);
  let frame = null;
  if (reduced) {
    assert.equal(await modal().locator('.w-dialogue--cinematic').count(),0);
    assert.equal(await session(()=>window.__TGG_WORLD__.session.debugLiveDialogue()),null);
  } else frame = await cameraProof(club.promoterId,club.promoter,before,view);
  const leave = modal().getByRole('button',{name:'Step away'});
  if (mobile) await leave.tap(); else await leave.click();
  await release();
  return {actor:result.npc,input:mobile?'touch ACT':'keyboard E',reduced,frame};
}
async function mayaDialogue() {
  await open();
  // The isolated fixture has completed freight, so use the same normal gated
  // mission start as the game. Dispatch only through the real walking and E hooks.
  const mission = await page.evaluate(([id,freight])=>{
    const {session,save}=window.__TGG_WORLD__;
    session.syncSave({...save,progress:{...save.progress,
      missionsCompleted:[...(save.progress.missionsCompleted||[]),freight]}});
    return session.start(id);
  },[MAYA_INTRO_MISSION_ID,FREIGHT_MISSION_ID]);
  assert.equal(mission.missionId,MAYA_INTRO_MISSION_ID);
  console.log('START The Room Answers');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-studio');
  await session(()=>window.__TGG_WORLD__.session.skipCinematic?.());
  await page.locator('.w-game canvas').first().focus();
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().player.z > -2.15,null,{timeout:25000});
  } finally { await page.keyboard.up('w'); }
  const maya = await session(()=>{
    const s = window.__TGG_WORLD__.session;
    s.debugTeleport(2.85,2.45,2.1);
    return s.debugNpcs().find(n=>n.id==='maya-osei');
  });
  assert.equal(maya?.name,'Maya');
  await prompt(/talk to Maya/i).waitFor({state:'visible'});
  const [before,view] = [await pose(),await camera()];
  await page.keyboard.press('e',{delay:120});
  await modal().waitFor();
  const script = mayaInvitation();
  assert.equal(await line().textContent(),script.lines[0].line);
  const frame = await cameraProof('maya-osei','Maya Osei',before,view);
  for (const next of script.lines.slice(1)) {
    await modal().getByRole('button',{name:/^Continue/}).click();
    assert.equal(await line().textContent(),next.line);
  }
  const terms = MAYA_TERMS.find(row=>row.choiceId==='terms-producer');
  await modal().getByRole('button',{name:new RegExp(terms.label)}).click();
  assert.equal(await line().textContent(),terms.line);
  await modal().getByRole('button',{name:/^Finish/}).click();
  await release();
  await page.waitForFunction(key=>window.__TGG_WORLD__.save.world.story.flags[key]===true,terms.id);
  await record('Studio 808 · The Room Answers · m7-meet-maya',{actor:maya,input:'keyboard E',
    line:script.lines[0].line,choice:terms.choiceId,frame});
}

try {
  if (runCase.has('maya')) await mayaDialogue();
  for (const [index, club] of UPTOWN_CLUBS.entries()) {
    if (!runCase.has(club.id)) continue;
    await open({mobile:index===1});
    await record('Uptown Charlotte · '+club.name,await promoter(club,{mobile:index===1}));
  }
  if (runCase.has('reduced')) {
    await open({mobile:true,reducedMotion:'reduce'});
    await record('Uptown Charlotte · reduced-motion text fallback',
      await promoter(UPTOWN_CLUBS[1],{mobile:true,reduced:true}));
  }
} catch (error) {
  console.error({errors,external});
  console.error(await page?.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose(),
    shot:window.__TGG_WORLD__?.session?.debugLiveDialogue(),cast:window.__TGG_WORLD__?.session?.debugNpcs(),
    prompt:document.querySelector('.w-prompt-label')?.textContent,
    line:document.querySelector('.w-dialogue-line')?.textContent,
    speaker:document.querySelector('.w-dialogue-speaker')?.textContent,
  })).catch(()=>null));
  throw error;
} finally { await browser?.close(); }
