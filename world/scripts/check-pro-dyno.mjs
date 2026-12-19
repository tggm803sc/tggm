import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { CHESTER_MOTORS_YARD as MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';

const url=new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1','Use a disposable loopback game only');
const views=process.env.TGG_DYNO_VIEW==='portrait'?[true]:process.env.TGG_DYNO_VIEW==='desktop'?[false]:[false,true];
for(const mobile of views){
  const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[])]});
  try{
    const {save}=createCareerSave({profile:{
      id:'dyno-qa',name:'Jordan Dyno QA',careerId:'music-producer',avatar:defaultAvatarConfig(),cash:721
    },stage:'chester'});
    save.world.entry.starterGaragePending=false;
    save.world.position={version:1,sceneId:'scene-neighborhood',mode:'foot',
      player:{x:MOTORS_YARD.x,y:0,z:MOTORS_YARD.z,heading:0},vehicle:null,seatId:null};
    save.settings.profile='mobile-low';
    save.settings.displayProfile='performance';
    save.settings.reducedMotion=true;
    save.settings.sound=false;
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},
      reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
    await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
    await context.addInitScript(({save,key})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        format:'tgg-world-save',version:1,slots:[save],
      }));
      window.__TGG_GEO__=false;
    },{save,key:process.env.TGG_DYNO_QA==='1'?'tgg-world:qa:family-house:saves:v1':SAVE_KEY});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(65000);
    const openYard=async()=>{
      const prompt=page.locator('.w-prompt:not(.hidden)').filter({hasText:'TGG Motors Yard'});
      await prompt.waitFor();
      mobile?await prompt.tap():await page.keyboard.press('e',{delay:100});
      const summary=page.locator('.w-pro-dyno summary').first();
      await summary.waitFor();
      mobile?await summary.tap():await summary.click();
      return page.locator('.w-pro-dyno').first();
    };
    const continueGame=async()=>{
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const resume=page.getByRole('button',{name:/continue/i}).first();
      mobile?await resume.tap():await resume.click();
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.()?.scene==='scene-neighborhood');
    };
    await continueGame();
    let panel=await openYard();
    const initial=await panel.locator('.w-pro-reading path').nth(6).getAttribute('d');
    const engines=panel.getByLabel('Engine package');
    const swap=await engines.locator('option').nth(1).getAttribute('value');
    assert.ok(swap && swap!=='stock');
    await engines.selectOption(swap);
    assert.notEqual(await panel.locator('.w-pro-reading path').nth(6).getAttribute('d'),initial,
      'An engine swap must immediately redraw the simulated horsepower curve');
    const boost=Math.min(10,Number(await panel.getByLabel('Turbo target').getAttribute('max')));
    assert.ok(boost>0);
    await panel.getByLabel('Turbo target').fill(String(boost));
    await panel.getByLabel('Ride height drop').fill('17');
    await panel.getByLabel('Final drive').selectOption('close');
    await panel.getByLabel('Negative camber').fill('1.5');
    await panel.getByLabel('Nitrous kit').selectOption('violet');
    await panel.getByLabel('Paint and lighting').selectOption('signal-neon');
    assert.notEqual(await panel.locator('.w-pro-reading path').nth(6).getAttribute('d'),initial);
    mobile?await panel.getByRole('button',{name:'Apply fitment'}).tap():await panel.getByRole('button',{name:'Apply fitment'}).click();
    await panel.getByText(`Fitment saved · ${boost} PSI target`).waitFor();
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.garage.vehicles[0].proTune.engineSwap),swap);
    await continueGame();
    panel=await openYard();
    assert.equal(await panel.getByLabel('Engine package').inputValue(),swap);
    assert.equal(await panel.getByLabel('Turbo target').inputValue(),String(boost));
    assert.equal(await panel.getByLabel('Ride height drop').inputValue(),'17');
    assert.equal(await panel.getByLabel('Nitrous kit').inputValue(),'violet');
    const cash=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
    assert.equal(cash,721);
    if(process.env.TGG_DYNO_SHOTS){
      await panel.getByRole('img').scrollIntoViewIfNeeded();
      await page.screenshot({path:`${process.env.TGG_DYNO_SHOTS}/dyno-${mobile?'portrait':'desktop'}.png`});
    }
    const reset=panel.getByRole('button',{name:'Restore factory fitment'});
    mobile?await reset.tap():await reset.click();
    await panel.getByText('Fitment saved · 0 PSI target').waitFor();
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.garage.vehicles[0].proTune),undefined);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${mobile?'mobile portrait touch':'desktop pointer'}: Yard world prompt, live swap curve, fitment apply, Continue persistence, cash and factory restore`);
  }finally{await browser.close();}
}
