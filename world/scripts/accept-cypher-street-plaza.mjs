import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { skipMovingDay } from '../src/world/entry.js';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,input='keyboard']=process.argv.slice(2);
const address=new URL(entry);
assert.equal(address.protocol,'http:');
assert.equal(address.hostname,'127.0.0.1');
assert.ok(['keyboard','touch','reduced'].includes(input));
const touch=input==='touch',reduced=input==='reduced';
const sentinel='regular career remains unchanged by cypher proof';
const qaKey='tgg-world:qa:family-house:saves:v1';
const init=createPlayerProfile({backgroundId:'graft',careerId:'producer',now:10,
  avatar:defaultAvatarConfig({name:'Cypher Plaza QA'})}).profile;
const scene=touch?'scene-district':'scene-neighborhood';
const position=touch?{x:-82.65,y:0,z:23,heading:Math.PI/2}:{x:54,y:.08,z:20.65,heading:0};
const fixture=withWorldPosition(skipMovingDay(createCareerSave({profile:{...init,reputation:14},now:20}).save,21).save,
  {version:1,sceneId:scene,mode:'foot',player:position,vehicle:null,seatId:null});
const memory=new Map();
assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:900,height:650},hasTouch:touch,isMobile:touch,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:address.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const external=[];
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(target.origin===address.origin||['data:','blob:'].includes(target.protocol))return route.continue();
    external.push(target.origin);return route.abort();
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(100000);
  await page.goto(address.href,{waitUntil:'load'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugCypherBattle);
  const duel=page.getByRole('dialog',{name:'Cypher Street Plaza 1v1'});
  async function enterDuel(){
    await page.evaluate(({scene,position})=>{
      const {session}=window.__TGG_WORLD__;
      session.skipCinematic?.();
      session.applyProfile('mobile-low');
      session.enterScene(scene,{spawn:position});
      session.debugSetHour(12);
    },{scene,position});
    const prompt=page.getByRole('button',{name:/West End Cypher|Chester Park Cypher/i});
    if(touch)await prompt.first().tap();
    else{
      await page.locator('.w-prompt-label').filter({hasText:'Chester Park Cypher'}).waitFor();
      await page.keyboard.press('e');
    }
    const legacy=page.getByRole('dialog',{name:touch?'Charlotte Street Cypher':'Chester Street Cypher'});
    await legacy.getByRole('button',{name:'Start battle',exact:true}).waitFor();
    await legacy.getByRole('button',{name:'Enter 1v1 battle',exact:true}).click();
    await duel.waitFor();
  }
  await enterDuel();
  assert.ok(await duel.getByRole('button',{name:'20 REP',exact:true}).isDisabled());
  const before=await page.evaluate(()=>({
    profile:window.__TGG_WORLD__.save.profile,progress:window.__TGG_WORLD__.save.progress,
    legacy:window.__TGG_WORLD__.save.world.act2Radio,
  }));
  await duel.getByRole('button',{name:'5 REP',exact:true}).click();
  // The deterministic clock is a browser test accelerator only. Real HUD
  // buttons and the normal game controller perform every player input/tick.
  const date=new Date('2026-12-17T22:00:00Z');
  await page.clock.install({time:date});
  await page.clock.pauseAt(new Date(+date+1400));
  await duel.getByRole('button',{name:'Lock REP and start'}).click({force:true});
  const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCypherBattle());
  const advance=ms=>page.clock.fastForward(Math.max(1,Math.ceil(ms)));
  let current=await state();
  assert.equal(current.match.stage,'opponent');
  assert.ok(current.match.turnMsLeft>=44000&&current.match.turnMsLeft<=45000);
  assert.equal(current.match.stake,5);
  assert.equal(current.crowd.moving,!reduced);
  assert.ok(current.crowd.count>=4&&current.crowd.meshCount<=8);
  assert.equal(await duel.getByRole('button',{name:'5 REP',exact:true}).count(),0);
  let rebuttal=false,repeat=false,visibleMotion=false,realCards=0;
  const meters=[];
  for(let round=1;round<=3;round++){
    await advance(45000);
    current=await state();
    assert.equal(current.match.stage,'player');
    assert.equal(current.match.round,round);
    assert.ok(current.match.turnMsLeft>=44000&&current.match.turnMsLeft<=45000);
    for(let bar=1;bar<=8;bar++){
      current=await state();
      assert.equal(current.match.bar,bar);
      await advance(current.match.nextBeatInMs);
      const snapshot=await state();
      const cards=duel.locator('.cypher-cards button:not(:disabled)');
      const target=round===1&&bar===1?duel.locator('.cypher-cards button[data-rebuttal=true]').first()
        :round===1&&bar===2?duel.locator('.cypher-cards button[data-played=true]').first():cards.first();
      if(!touch&&((round===1&&bar===1)||bar>=3))await page.keyboard.press('1');
      else if(touch)await target.tap({force:true});
      else await target.click({force:true});
      current=await state();
      realCards++;
      if(current.match.lastEvent?.kind==='rebuttal')rebuttal=true;
      if(current.match.lastEvent?.kind==='repeat')repeat=true;
      meters.push(current.match.playerMeters);
      if(bar<8){
        await advance(126);
        const response=await state();
        if(response.crowd.bounce>snapshot.crowd.bounce+.005||response.crowd.level>snapshot.crowd.level+1)visibleMotion=true;
        if(round===1&&bar===3){
          await page.screenshot({path:`${out}/street-plaza-${input}.png`,animations:'disabled'});
        }
        await advance((await state()).match.barMsLeft+12);
      }
    }
    current=await state();
    assert.equal(current.match.stage,round===3?'complete':'round-result');
    assert.equal(current.match.rounds.length,round);
    if(round<3)await duel.getByRole('button',{name:'Next round'}).click({force:true});
  }
  assert.equal(realCards,24);
  assert.ok(rebuttal,'authored matching reply earned a first-four-bar bonus');
  assert.ok(repeat,'choosing the same bar used its repetition penalty');
  assert.ok(meters.some(m=>m.pocket>0&&m.delivery>0&&m.crowd>0));
  if(!reduced)assert.ok(visibleMotion,'live crowd reacted physically to the verse');
  const after=await page.evaluate(()=>({
    career:window.__TGG_WORLD__.save.world.life?.plazaCypher,
    profile:window.__TGG_WORLD__.save.profile,
    progress:window.__TGG_WORLD__.save.progress,
    legacy:window.__TGG_WORLD__.save.world.act2Radio,
  }));
  assert.equal(after.career?.last?.stake,5);
  assert.equal(after.profile.reputation,before.profile.reputation+after.career.last.repDelta);
  assert.equal(after.profile.cash,before.profile.cash);
  assert.deepEqual(after.progress,before.progress);
  assert.deepEqual(after.legacy,before.legacy);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  assert.match(await duel.textContent(),/Saved · [+-]\d+ REP/);
  await duel.getByRole('button',{name:'Leave 1v1'}).click({force:true});
  assert.equal(await state(),null);
  await page.clock.resume();
  await page.reload({waitUntil:'load'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugCypherBattle);
  const reviewSave=()=>page.evaluate(()=>({
    career:window.__TGG_WORLD__.save.world.life?.plazaCypher,
    profile:window.__TGG_WORLD__.save.profile,
  }));
  const restored=await reviewSave();
  assert.deepEqual(restored.career,after.career,'Reload → Continue retains the match ledger');
  assert.equal(restored.profile.reputation,after.profile.reputation);
  await enterDuel();
  await duel.getByRole('button',{name:'Lock REP and start'}).click();
  await duel.getByRole('button',{name:'Leave 1v1'}).click();
  await duel.getByRole('button',{name:'Leave without saving'}).click();
  await duel.waitFor({state:'hidden'});
  assert.deepEqual(await reviewSave(),restored,'an unfinished match cannot settle or charge REP');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await writeFile(`${out}/street-plaza-${input}.json`,JSON.stringify({input,liveInputs:realCards,
    deterministicClockOnly:true,allRounds:current.match.rounds,verdict:current.match.result.verdict,
    repDelta:after.career.last.repDelta,rating:after.career.rating,rebuttal,repeat,visibleMotion,continuePersisted:true,cancelUnchanged:true},null,2));
  console.log('PASS Cypher Street Plaza 1v1',input);
}finally{await browser.close();}
