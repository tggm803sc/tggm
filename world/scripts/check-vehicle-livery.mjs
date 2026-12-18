import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { CHESTER_MOTORS_YARD as MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';

const url=new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1','Use a disposable loopback game only');
const views=process.env.TGG_LIVERY_VIEW==='portrait'?[true]:process.env.TGG_LIVERY_VIEW==='desktop'?[false]:[false,true];
for(const mobile of views){
  const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[])]});
  try{
    const {save}=createCareerSave({profile:{
      id:'livery-qa',name:'Jordan Wrap QA',careerId:'music-producer',avatar:defaultAvatarConfig(),cash:721
    },stage:'chester'});
    save.world.entry.starterGaragePending=false;
    save.world.position={version:1,sceneId:'scene-neighborhood',mode:'foot',
      player:{x:MOTORS_YARD.x,y:0,z:MOTORS_YARD.z,heading:0},
      vehicle:{id:save.world.garage.activeVehicleId,x:MOTORS_YARD.x+4,y:0,z:MOTORS_YARD.z,heading:0},seatId:null};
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
    },{save,key:process.env.TGG_LIVERY_QA==='1'?'tgg-world:qa:family-house:saves:v1':SAVE_KEY});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(/WebGLProgram|VALIDATE_STATUS|WebGL.*context lost/i.test(message.text()))errors.push(message.text());});
    page.setDefaultTimeout(65000);
    const openYard=async()=>{
      const prompt=page.locator('.w-prompt:not(.hidden)').filter({hasText:'TGG Motors Yard'});
      await prompt.waitFor();
      mobile?await prompt.tap():await page.keyboard.press('e',{delay:100});
      const summary=page.locator('.w-livery summary').first();
      await summary.waitFor();
      mobile?await summary.tap():await summary.click();
      return page.locator('.w-livery').first();
    };
    const continueGame=async()=>{
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const resume=page.getByRole('button',{name:/continue/i}).first();
      mobile?await resume.tap():await resume.click();
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.()?.scene==='scene-neighborhood');
    };
    await continueGame();
    let panel=await openYard();
    const visuals=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugVehicleLivery());
    const expected={pattern:'numbered',primary:'#28476a',accent:'#eab760',number:17};
    assert.equal(await visuals(),null);
    const pick=async (group,name)=>{
      const target=panel.getByRole('group',{name:group,exact:true}).getByRole('button',{name,exact:true});
      mobile?await target.tap():await target.click();
    };
    await pick('Wrap pattern','Track number');
    await pick('Primary color','Carolina blue');
    await pick('Accent color','Champagne gold');
    for(const name of ['Add 10 to race number','Subtract 1 from race number']){
      const step=panel.getByRole('button',{name,exact:true});
      mobile?await step.tap():await step.click();
    }
    await panel.getByRole('img').getByText('17',{exact:true}).waitFor();
    assert.equal(await visuals(),null,'Preview must not modify the live fitted vehicle');
    const fit=panel.getByRole('button',{name:'Apply wrap'});
    mobile?await fit.tap():await fit.click();
    await panel.getByText('Wrap applied',{exact:true}).waitFor();
    const worn=await visuals();
    assert.ok(worn?.surfaces>0,'No 3D paint surfaces were wrapped');
    assert.deepEqual(worn.livery,expected);
    await continueGame();
    assert.deepEqual((await visuals())?.livery,expected);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    panel=await openYard();
    assert.equal(await panel.getByRole('button',{name:'Track number',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await panel.getByRole('spinbutton',{name:'Race number',exact:true}).inputValue(),'17');
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),721);
    const remove=panel.getByRole('button',{name:'Remove wrap'});
    mobile?await remove.tap():await remove.click();
    await panel.getByText('Wrap removed',{exact:true}).waitFor();
    assert.equal(await visuals(),null);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${mobile?'mobile portrait touch':'desktop pointer'}: preview, live 3D paint surfaces, Continue persistence, unchanged cash and removal`);
  }finally{await browser.close();}
}
