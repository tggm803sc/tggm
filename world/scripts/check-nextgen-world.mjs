/** Real World production entry test. Software Chromium can exercise material
 * and scene paths but must not opt the renderer into production SSR/DOF. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave } from '../src/world/save.js';
import { weatherAt } from '../src/world/weather.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';

const [entry,out,only] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
if(out) await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const seed=17, hour=22.6;
const day=Array.from({length:400},(_,i)=>i+1).find(day=>weatherAt({day,hour,seed}).wetness>=0.4);
assert.ok(day,'fixture needs a real wet night');
const saveKey='tgg-world:qa:act2-batch-a:saves:v1';

async function run(mobile) {
  const mode=mobile?'portrait':'desktop', viewport=mobile?{width:390,height:844}:{width:1280,height:800};
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    serviceWorkers:'block',reducedMotion:mobile?'reduce':'no-preference'});
  const {save}=createCareerSave({profile:{id:'nextgen-'+mode,name:'Jordan Graphics QA',careerId:'music-producer',
    cash:500,avatar:defaultAvatarConfig()},stage:'chester'});
  save.world.entry.starterGaragePending=false;
  save.world.day=day;save.world.hour=hour;save.world.weatherSeed=seed;
  save.settings={...save.settings,displayProfile:mobile?'mobile':'desktop',profile:mobile?'mobile-low':'pc-high',
    realisticLighting:true,nextgenBloom:true,nextgenDepth:true,reducedMotion:mobile};
  save.world.position={version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:7,y:0,z:13,heading:0},vehicle:null,seatId:null};
  await context.addInitScript(({save,saveKey})=>{
    if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,JSON.stringify({format:'tgg-world-save',version:1,slots:[save]}));
    if (!localStorage.getItem('tgg-world:saves:v1')) localStorage.setItem('tgg-world:saves:v1','ordinary save unchanged');
  },{save,saveKey});
  const page=await context.newPage(), errors=[], warnings=[], external=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',entry=>{
    if(entry.type()==='error') errors.push(entry.text());
    if(entry.type()==='warning') warnings.push(entry.text());
  });
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(['http:','https:'].includes(target.protocol)&&target.origin!==url.origin){
      external.push(target.origin);return route.abort();
    }
    return route.continue();
  });
  page.setDefaultTimeout(60000);
  const click=locator=>mobile?locator.tap():locator.click();
  const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.session.graphics());
  const checkAt=async (sceneId, spawn, shots) => {
    await page.evaluate(({sceneId,spawn,day,hour})=>{
      const session=window.__TGG_WORLD__.session;
      session.debugSetDay(day);session.debugSetHour(hour);
      session.enterScene(sceneId,{spawn});
    },{sceneId,spawn,day,hour});
    await page.waitForFunction(id=>window.__TGG_WORLD__?.session.debugPose()?.scene===id,sceneId);
    await page.waitForFunction(want=>window.__TGG_WORLD__?.session.graphics()?.nextgen?.dressing===want,!mobile);
    // The weather and proximity readouts refresh on the ordinary clock.
    if(!mobile) await page.waitForFunction(()=>window.__TGG_WORLD__.session.graphics().nextgen.ssrTargets>0);
    const g=await state();
    if(mobile){
      assert.equal(g.nextgen.ssr,false);
      assert.equal(g.nextgen.ssrBuffer,null);
      assert.equal(g.nextgen.depthOfField,false);
      assert.equal(g.nextgen.bloom,false);
      assert.equal(g.nextgen.materials.tiles,0);
      assert.equal(g.post,false);
    } else {
      assert.equal(g.nextgen.dressing,true);
      assert.ok(g.nextgen.ssrTargets<=16);
      if (/swiftshader|llvmpipe|software/i.test(g.renderer || '')) {
        assert.equal(g.nextgen.ssr,false,'production software renderer falls back to environment lighting');
        assert.equal(g.nextgen.depthOfField,false);
      }
    }
    if(out) await page.screenshot({path:`${out}/${mode}-${shots}.png`});
    console.log('NEXTGEN_WORLD_SCENE',JSON.stringify({mode,sceneId,profile:g.profileId||g.id||g.profile,
      selectors:g.nextgen.ssrTargets,dressing:g.nextgen.dressing,ssr:g.nextgen.ssr,reason:g.nextgen.ssrReason,materials:g.nextgen.materials.tiles}));
  };

  try {
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await click(page.getByRole('button',{name:/^Continue\b/i}).first());
    await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose()));
    await page.locator("#world-loading").waitFor({state:"detached"});
    await page.evaluate(id=>window.__TGG_WORLD__.session.applyDisplayProfile(id,{silent:true}),mobile?'mobile-low':'pc-high');
    if (!mobile) {
      await page.evaluate(() => {
        const session=window.__TGG_WORLD__.session;
        session.enterScene('scene-family-home',{spawn:{x:0,z:4.8,heading:Math.PI}});
        session.debugSetHour(12);
      });
      await page.waitForFunction(() => window.__TGG_WORLD__?.session.graphics()?.familyWindowLight === true);
      if(out) await page.screenshot({path:`${out}/desktop-chester-living-day.png`});
      const opening=await page.evaluate(() => window.__TGG_WORLD__.playCinematic('awakening'));
      assert.ok(opening?.ok,'the authored opening cutscene starts in Chester');
      await page.locator('.w-cinema:not([hidden])').waitFor();
      if(out) await page.screenshot({path:`${out}/desktop-chester-cutscene.png`});
      await page.evaluate(() => {
        window.__TGG_WORLD__.skipCinematic();
        window.__TGG_WORLD__.session.debugSetHour(22.6);
      });
      await page.waitForFunction(() => window.__TGG_WORLD__?.session.graphics()?.familyWindowLight === false);
      console.log('NEXTGEN_CHESTER_PROOF Chester daylight shaft, authored cutscene and night fade');
    }
    await checkAt('scene-district',{x:-124,z:-102,heading:Math.PI},'uptown');
    await checkAt('scene-venue-studio-808',{x:0,z:-2.2,heading:Math.PI},'studio');
    await checkAt('scene-corridor',{x:25,z:179,heading:Math.PI},'exit78');
    // The time trial has its own renderer; do not mistake a screenshot of the
    // travel corridor for checking the actual night race.
    await click(page.locator('button[title="Phone (P)"]'));
    const racePhone=page.getByRole('dialog',{name:'Phone',exact:true});
    const garageHome=page.locator('button.w-home-app[data-app="garage"]');
    if(await garageHome.isVisible()) await click(garageHome);
    else await click(racePhone.getByRole('tab',{name:/Garage/}));
    await click(racePhone.getByRole('button',{name:'Open Exit 78 time trial'}));
    const trial=page.getByRole('dialog',{name:'I-77 / Exit 78'});
    await trial.getByText('Flash headlights to start',{exact:true}).waitFor();
    assert.equal(await trial.getAttribute('data-nextgen-race'),mobile?null:'wet');
    if(out) await page.screenshot({path:`${out}/${mode}-exit78-trial.png`});
    await click(trial.getByRole('button',{name:'Back to Garage'}));
    await trial.waitFor({state:'hidden'});
    await page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(false));

    if(!mobile) {
      await page.evaluate(()=>{
        const session=window.__TGG_WORLD__.session;
        session.applyDisplayProfile('pc-ultra',{silent:true});
        session.enterScene('scene-apartments',{spawn:{x:10,z:7,heading:Math.PI}});
      });
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.graphics().nextgen.materials.tiles>=1);
      if(out) await page.screenshot({path:`${out}/desktop-ultra-apartment.png`});
      const phone=page.getByRole('dialog',{name:'Phone',exact:true});
      await page.locator('button[title="Phone (P)"]').click();
      const settingsHome=page.locator('button.w-home-app[data-app="settings"]');
      if(await settingsHome.isVisible()) await settingsHome.click();
      else await phone.getByRole('tab',{name:/Settings/}).click();
      const bloom=phone.getByRole('switch',{name:'Subtle bloom (desktop)'});
      await bloom.click();
      const off=await state();
      assert.equal(off.nextgen.bloomRequested,false);
      assert.equal(off.nextgen.bloom,false);
      await bloom.click();
      const on=await state();
      assert.equal(on.nextgen.bloomRequested,true);
      // Software rendering may already have shed the composer; the isolated
      // fixture proves real halo pixels independently of that budget fallback.
      if(on.post) assert.equal(on.nextgen.bloom,true);
      await page.evaluate(()=>{window.__TGG_WORLD__.hud.togglePhone(false);window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true});});
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.graphics().nextgen.materials.tiles===0);
      const shippedLow=await state();
      assert.equal(shippedLow.post,false);
      assert.equal(shippedLow.nextgen.ssrBuffer,null);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    const graphicsWarnings=warnings.filter(text=>/three|gl_invalid|framebuffer|shader|pmrem|sigmaRadians/i.test(text));
    assert.deepEqual(graphicsWarnings,[]);
    assert.deepEqual(warnings,[]);
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary save unchanged');
    console.log('NEXTGEN_WORLD_PROOF',JSON.stringify({mode,viewport,graphicsWarnings:graphicsWarnings.length,
      totalWarnings:warnings.length,ordinarySaveUntouched:true,wetDay:day,wetness:weatherAt({day,hour,seed}).wetness}));
  } catch(e) {
    if(out) await page.screenshot({path:`${out}/${mode}-failure.png`}).catch(()=>{});
    console.error('NEXTGEN_WORLD_FAILURE',JSON.stringify({mode,errors,warnings,external,graphics:await state().catch(()=>null)}));
    throw e;
  } finally { await context.close(); }
}
try {
  if(!only||only==='desktop') await run(false);
  if(!only||only==='portrait') await run(true);
} finally { await browser.close(); }
