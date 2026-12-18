/** Exercise the real Cook action, controller, and WebGL on a disposable career. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { skipMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry, out, input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
assert.ok(['keyboard','touch','reduced'].includes(input));
const touch=input==='touch', reduced=input==='reduced';
const sentinel='regular career must stay untouched by isolated cooking';
const qaKey='tgg-world:qa:family-house:saves:v1';
const profile=createPlayerProfile({backgroundId:'graft',careerId:'producer',now:10,
  avatar:defaultAvatarConfig({name:'Chester Cooking QA'})}).profile;
// This fixture starts in free roam after Moving Day; no cooking step is skipped.
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const coords={x:7.42,y:0,z:2.02,heading:Math.PI/2};
const seated=withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',player:coords,vehicle:null,seatId:null});
const data=new Map();
assert.ok(writeSave(seated,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
await mkdir(out,{recursive:true});

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({
  viewport:touch?{width:390,height:844}:{width:960,height:640},
  isMobile:touch,hasTouch:touch,reducedMotion:reduced?'reduce':'no-preference',
  serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]},
});
const page=await context.newPage();
page.setDefaultTimeout(110000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const action=page.getByRole('button',{name:/cook (?:a )?meal/i});
const required=['fridge-open','fridge-reach','fridge-close','to-counter','prep','to-stove','cook','plate','to-table','sit','eat','to-sink','clean','done'];
const evidencePhases=['fridge-open','prep','cook','plate','eat','clean'];
try {
  const reply=await page.goto(url.href,{waitUntil:'load'});
  assert.ok(reply?.ok());
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugCooking);
  console.log('Continue restored the disposable Chester career');
  // Stage only the initial fridge approach; every later body movement comes
  // through the actual cooking controller after the ordinary E/ACT prompt.
  await page.evaluate(({x,z,heading})=>{
    const {session}=window.__TGG_WORLD__;
    session.skipCinematic?.();
    session.applyProfile('mobile-low');
    session.debugTeleport(x,z,heading);
  },coords);
  await action.waitFor({state:'visible'});
  console.log('Cook prompt is visible on the real refrigerator approach');
  const baseline=await page.evaluate(()=>({
    cash:window.__TGG_WORLD__.save.profile.cash,
    movingDay:window.__TGG_WORLD__.save.world.entry.movingDay,
  }));
  await page.evaluate(({phases,reduced})=>{
    const {session}=window.__TGG_WORLD__;
    const evidence=window.__cookingEvidence={frames:{},samples:[],renderErrors:[]};
    const start=performance.now();
    function collect(){
      const take=session.debugCooking();
      if (take?.active||take?.complete) {
        const body=session.debugPose().player;
        if(evidence.samples.length<1600)
          evidence.samples.push({phase:take.phase,fast:take.fast,position:body,props:take.props,chairSlide:take.chairSlide,seating:session.debugSeating().player,meal:session.debugSeating().meal});
        if(!reduced&&phases.includes(take.phase)&&take.progress>=.35&&!evidence.frames[take.phase]){
          try{
            const png=session.captureFrame();
            const calls=session.debugRenderAudit().calls;
            if(png?.startsWith('data:image/png;base64,')&&calls>0)evidence.frames[take.phase]={png,props:take.props,calls};
          }catch(e){evidence.renderErrors.push(String(e));}
        }
      }
      if(performance.now()-start<255000&&!take?.complete)requestAnimationFrame(collect);
    }
    requestAnimationFrame(collect);
  },{phases:evidencePhases,reduced});
  if(touch)await action.tap();else await page.keyboard.press('e');
  await page.waitForFunction(()=>{
    const take=window.__TGG_WORLD__.session.debugCooking();
    return take?.complete||['done','cancelled'].includes(take?.phase);
  },null,{timeout:245000});
  const receipt=await page.evaluate(()=>{
    const {session,save}=window.__TGG_WORLD__;
    return {end:session.debugCooking(),evidence:window.__cookingEvidence,
      seated:session.debugSeating().player,cash:save.profile.cash,movingDay:save.world.entry.movingDay,
      kitchenReceipt:save.world.life?.homeCooking?.['chester-family-home']};
  });
  assert.equal(receipt.end.phase,'done');
  assert.equal(receipt.end.settled,true,'cleanup recorded the authorized one-time meal');
  assert.equal(receipt.end.fast,reduced);
  const history=receipt.end.history.map(v=>typeof v==='string'?v:v.phase);
  let next=0;
  for(const phase of history)if(required[next]===phase)next++;
  assert.equal(next,required.length,'order of actual live phases: '+history.join(', '));
  const travel=receipt.evidence.samples.filter(v=>v.phase?.startsWith('to-')).map(v=>v.position).filter(Boolean);
  assert.ok(travel.some(p=>Math.hypot(p.x-coords.x,p.z-coords.z)>2),'Jordan walks away from the fridge');
  assert.ok(travel.some((p,i)=>i>0&&Math.hypot(p.x-travel[i-1].x,p.z-travel[i-1].z)>.05),'physical steps were observed during travel');
  const framesOfMotion=receipt.evidence.samples.map(v=>v.position).filter(Boolean);
  const maxStep=Math.max(0,...framesOfMotion.slice(1).map((p,i)=>Math.hypot(p.x-framesOfMotion[i].x,p.z-framesOfMotion[i].z)));
  assert.ok(maxStep<.95,'no teleport-sized jump between sampled physical frames: '+maxStep);
  if(!reduced){
    assert.ok(receipt.evidence.samples.some(x=>x.phase==='sit'&&x.chairSlide>.09),'visible chair pull-out during a real sit');
    assert.ok(receipt.evidence.samples.some(x=>x.seating?.phase==='seated'&&x.meal?.bite>=1),'real seated multi-bite meal');
    assert.ok(receipt.evidence.samples.some(x=>x.seating?.phase==='seated'&&x.meal?.sipped),'a visible sip before getting up');
  }
  assert.equal(receipt.seated,null,'Jordan has stood and carried the dish to the sink');
  assert.equal(receipt.cash,baseline.cash,'no hidden charge');
  assert.equal(receipt.kitchenReceipt?.recipe,receipt.end.recipe,'the recipe receipt is committed only after cleaning');
  assert.deepEqual(receipt.movingDay,baseline.movingDay,'free-roam cooking cannot change opening objectives');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(receipt.evidence.renderErrors,[]);
  const frames={};
  for(const [phase,{png,...rest}] of Object.entries(receipt.evidence.frames)){
    const file=phase+'-'+input+'.png';
    await writeFile(out+'/'+file,Buffer.from(png.split(',')[1],'base64'));
    frames[phase]={file,...rest};
  }
  if(!reduced){
    for(const phase of evidencePhases) assert.ok(frames[phase]?.calls>0,'live WebGL phase: '+phase);
    assert.ok(frames['fridge-open'].props?.fridgeOpen>.1&&frames['fridge-open'].props.fridgeStocked,'stocked fridge visible behind swinging door');
    assert.equal(frames.cook.props?.burner,true);
    assert.equal(frames.cook.props?.food,true);
    assert.ok(frames.cook.props?.steam>0&&frames.cook.props.steam<=3,'Mobile Low simmer has bounded visible steam');
    assert.ok(receipt.evidence.samples.some(s=>s.phase==='to-table'&&s.props?.carrying==='plate'),'Jordan carries a real plate to the table');
    assert.ok(receipt.evidence.samples.some(s=>s.phase==='to-sink'&&s.props?.carrying==='plate'),'Jordan carries a real dirty plate to the sink');
    assert.equal(frames.clean.props?.plate,true,'the plate is present during cleanup');
    assert.ok(frames.clean.props?.suds>0&&frames.clean.props.suds<=3,'bounded visible sink suds');
  }
  if(input==='keyboard'){
    await page.reload({waitUntil:'load'});
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugCooking);
    assert.deepEqual(await page.evaluate(()=>window.__TGG_WORLD__.save.world.life?.homeCooking?.['chester-family-home']),receipt.kitchenReceipt);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  }
  await writeFile(out+'/chester-cooking-'+input+'.json',JSON.stringify({
    input,history,fast:receipt.end.fast,sampleCount:receipt.evidence.samples.length,
    qaSaveIsolated:true,noOpeningChange:true,maxStep,continuePersisted:input==='keyboard',frames,
  },null,2));
  console.log('PASS Chester fridge-to-sink',input);
}catch(error){
  console.error('Cooking QA state', await page.evaluate(()=>({
    cooking:window.__TGG_WORLD__?.session?.debugCooking?.(),
    pose:window.__TGG_WORLD__?.session?.debugPose?.(),
    prompt:document.querySelector('.w-prompt')?.textContent,
  })).catch(()=>null));
  throw error;
}finally{await browser.close();}
