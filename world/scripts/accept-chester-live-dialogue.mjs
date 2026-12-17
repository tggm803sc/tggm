import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { completeMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url,out]=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-dialogue-qa-must-not-write';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Dialogue QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const base=completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
const errors=[];
let page, context;
async function open(x,z,{reducedMotion='no-preference',mobile=false}={}) {
  await context?.close();
  const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const force=withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
    player:{x,z,y:0,heading:0},vehicle:null,seatId:null});
  assert(writeSave(force,store).ok);
  context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1160,height:780},
    hasTouch:mobile,isMobile:mobile,reducedMotion,
    storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
      {name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  page=await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugLiveDialogue,null,{timeout:75000});
  await page.evaluate(([x,z])=>{
    const session=window.__TGG_WORLD__.session;
    session.applyProfile('mobile-low');
    session.skipCinematic?.();
    // Stage the actor at a clear conversational approach; the real HUD and E /
    // ACT inputs below handle the actual story callback and camera.
    session.debugTeleport(x,z,0);
  },[x,z]);
}
const camera=()=>page.evaluate(()=>window.__TGG_WORLD__.session.cameraPose());
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
const watch=(id,kind,minAge)=>page.evaluate(({id,kind,minAge})=>{
  const session=window.__TGG_WORLD__.session;
  const frames=window.__dialogueFrames=[];
  window.__dialogueStill=null;
  const start=performance.now();
  const step=()=>{
    if(window.__dialogueFrames!==frames)return;
    const shot=session.debugLiveDialogue();
    if(shot?.kind) {
      const frame={...shot,camera:session.cameraPose(),player:session.debugPose().player,
        card:document.querySelector('.w-subtitles--cinematic:not(.hidden) .w-sub-speaker')?.textContent};
      frames.push(frame);
      // The renderer must read its canvas in the frame being tested; using a
      // screenshot later could silently capture normal follow after timeout.
      if(!window.__dialogueStill&&shot.npcId===id&&shot.kind===kind&&shot.age>=minAge&&frame.card)
        window.__dialogueStill={frame,url:session.captureFrame()};
    }
    if(performance.now()-start<95000)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
},{id,kind,minAge});
const saveStill=async(name)=>{
  const still=await page.evaluate(()=>window.__dialogueStill);
  if(!still?.url?.startsWith('data:image/png;base64,'))return null;
  await writeFile(out+'/'+name+'.png',Buffer.from(still.url.split(',')[1],'base64'));
  return still.frame;
};
const shot=(id,kind='over-the-shoulder')=>page.waitForFunction(([id,kind])=>
  window.__dialogueFrames?.find(frame=>frame.npcId===id&&frame.kind===kind),[id,kind],
  {timeout:75000,polling:100}).then(handle=>handle.jsonValue());
const approved=[], evidence={};
try {
  console.log('Opening Chester, keyboard');
  await open(4.4,3.6);
  console.log('Denise approach loaded',await pose());
  await page.getByRole('button',{name:/talk to your mother/i}).waitFor({state:'visible'});
  const before=await camera();
  const playerBefore=await pose();
  await watch('denise-stackhouse','two-shot',2.15);
  await page.keyboard.press('e');
  console.log('Pressed E for Denise');
  const over=await shot('denise-stackhouse');
  console.log('Denise shoulder view active');
  assert.equal(over.card,'Mom');
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('family'));
  const both=await shot('denise-stackhouse','two-shot');
  const framed=both.camera;
  assert(Math.hypot(...framed.pos.map((v,i)=>v-before.pos[i]))>.38);
  const playerAfter=both.player;
  assert(Math.hypot(playerAfter.x-playerBefore.x,playerAfter.z-playerBefore.z)<.05,'No teleport or forced foot movement');
  evidence.denise={over,both,still:await saveStill('denise-two-shot')};
  await page.keyboard.down('w');
  try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugLiveDialogue()===null);}
  finally{await page.keyboard.up('w');}
  approved.push('Denise actual E story callback, over-shoulder and two-shot, moved away without camera lock');

  console.log('Opening Chester, touch');
  await open(-2.45,5.25,{mobile:true});
  await page.getByRole('button',{name:/talk to Dad/i}).waitFor({state:'visible'});
  await watch('ray-stackhouse','over-the-shoulder',.4);
  await page.getByRole('button',{name:/talk to Dad/i}).tap();
  const ray=await shot('ray-stackhouse');
  assert.equal(ray.card,'Dad');
  evidence.ray={over:ray,still:await saveStill('ray-touch-dialogue')};
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  approved.push('Ray actual ACT from portrait HUD and subtitle card');

  console.log('Opening ambient airport conversation');
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.enterScene('scene-airport',{spawn:{x:-.4,z:-23.4,heading:0}});
    session.debugTeleport(-.4,-23.4,0);
  });
  await page.getByRole('button',{name:/talk to Tariq/i}).waitFor({state:'visible'});
  await watch('tariq-vaughn','over-the-shoulder',.4);
  await page.getByRole('button',{name:/talk to Tariq/i}).tap();
  const tariq=await shot('tariq-vaughn');
  assert.equal(tariq.card,'Tariq');
  evidence.tariq={over:tariq,still:await saveStill('tariq-free-roam')};
  approved.push('Tariq’s ambient ACT in airport free roam uses the same camera and caption');

  console.log('Opening Chester, reduced motion');
  await open(4.4,3.6,{reducedMotion:'reduce',mobile:true});
  await page.getByRole('button',{name:/talk to your mother/i}).tap();
  await page.getByText(/^Mom$/i).waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugLiveDialogue()),null);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  approved.push('Reduced Motion kept the gameplay camera and dialogue text');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/live-dialogue.json',JSON.stringify({passed:approved,evidence,unchangedRegularSave:true},null,2));
  console.log('PASS:',approved.join('; '));
} catch(error) {
  console.error(error);
  console.error(await page?.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),shot:window.__TGG_WORLD__?.session?.debugLiveDialogue?.(),prompt:document.querySelector('.w-prompt')?.textContent})).catch(()=>null));
  await page?.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});
  process.exitCode=1;
} finally { await browser.close(); }
