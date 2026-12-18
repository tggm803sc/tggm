import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const url=new URL(process.argv[2] || 'http://127.0.0.1:48792/world.html');
assert.equal(url.hostname,'127.0.0.1');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:{width:1040,height:740}, serviceWorkers:'block', reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[];
  page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>{
    const req=new URL(route.request().url());
    if (req.origin!==url.origin) { external.push(req.origin); return route.abort(); }
    return route.continue();
  });
  await page.addInitScript(()=>{
    const pad={connected:true,mapping:'standard',index:0,id:'Synthetic Xbox Standard',
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    window.testPadPolls=0;
    Object.defineProperty(navigator,'getGamepads',{value:()=>{window.testPadPolls++;return [pad];}});
    window.testPadAxis=(index,value)=>{pad.axes[index]=value;};
    window.testPadButton=(index,value)=>{pad.buttons[index]={pressed:value>.5,value};};
    localStorage.setItem('creator-qa-unrelated-save','must remain unchanged');
  });
  const tapPad=async(index)=>{
    const pressed=await page.evaluate(i=>{window.testPadButton(i,1);return window.testPadPolls;},index);
    await page.waitForFunction(n=>window.testPadPolls>=n+2,pressed);
    const released=await page.evaluate(i=>{window.testPadButton(i,0);return window.testPadPolls;},index);
    await page.waitForFunction(n=>window.testPadPolls>=n+2,released);
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('body.w-controller').waitFor({state:'attached'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).focus();
  await tapPad(0);
  const canvas=page.getByLabel('3D avatar preview',{exact:true});
  try { await canvas.waitFor({timeout:12000}); } catch(error) { console.error(await page.evaluate(()=>({text:document.body.innerText.slice(0,1400),active:document.activeElement?.textContent?.slice(0,80),pad:window.__TGG_WORLD__?.controllerDebug})),errors); throw error; }
  await page.waitForFunction(()=>{
    const card=document.querySelector('.w-create-preview-card');
    return card?.querySelector('canvas')?.dataset?.frame==='full' && card.querySelector('[role=status]')?.textContent==='';
  });
  const box=await canvas.boundingBox();
  assert.ok(box.width>500 && box.height>430,JSON.stringify(box));
  const swatch=async()=>createHash('sha256').update(await page.screenshot({clip:{
    x:Math.round(box.x+box.width*.36),y:Math.round(box.y+box.height*.16),width:Math.round(box.width*.28),height:Math.round(box.height*.68),
  }})).digest('hex');
  const before=await swatch();
  await page.evaluate(()=>window.testPadAxis(2,1));
  await page.waitForFunction(()=>Number(document.querySelector('.w-create-preview canvas').dataset.orbit)>2.9);
  await page.evaluate(()=>window.testPadAxis(2,0));
  assert.notEqual(await swatch(),before,'rear orbit changes real rendered pixels');
  const z=Number(await canvas.getAttribute('data-zoom'));
  await tapPad(7);
  assert.ok(Number(await canvas.getAttribute('data-zoom'))<z);
  await tapPad(6);
  await page.getByRole('button',{name:'Face Close-Up',exact:true}).focus();
  await tapPad(0);
  assert.equal(await canvas.getAttribute('data-frame'),'face');
  await page.getByRole('button',{name:'Upper Body',exact:true}).click();
  assert.equal(await canvas.getAttribute('data-frame'),'upper');
  const oldOrbit=await canvas.getAttribute('data-orbit');
  await page.mouse.move(box.x+box.width*.49,box.y+box.height*.5);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.6,box.y+box.height*.5,{steps:5});
  await page.mouse.up();
  assert.notEqual(await canvas.getAttribute('data-orbit'),oldOrbit);
  const wheelZoom=Number(await canvas.getAttribute('data-zoom'));
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(v=>Number(document.querySelector('.w-create-preview canvas').dataset.zoom)<v,wheelZoom);
  await page.getByRole('button',{name:'Advanced editor',exact:true}).focus();
  await tapPad(0);
  const advanced=page.getByRole('dialog',{name:'Avatar creator',exact:true});
  await advanced.getByRole('tab',{name:/Preview/}).click();
  const zoomRange=advanced.getByRole('slider').filter({visible:true}).first();
  await zoomRange.focus();
  const previousZoom=Number(await zoomRange.inputValue());
  await tapPad(15);
  assert.ok(Number(await zoomRange.inputValue())>previousZoom,'D-pad adjusts the focused camera slider');
  await tapPad(1);
  await advanced.waitFor({state:'hidden'});
  await tapPad(5);
  const creator=page.locator('.w-creation');
  await page.waitForFunction(()=>document.querySelector('.w-creation')?.dataset.step==='background');
  await tapPad(9);
  assert.equal(await creator.getAttribute('data-step'),'background','Start respects required choice');
  const focus=await page.evaluate(()=>document.activeElement.dataset.choice);
  await tapPad(13);
  assert.notEqual(await page.evaluate(()=>document.activeElement.dataset.choice),focus);
  await tapPad(0);
  assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isEnabled(),true);
  await tapPad(9);
  assert.equal(await creator.getAttribute('data-step'),'origin');
  assert.equal(await page.evaluate(()=>localStorage.getItem('creator-qa-unrelated-save')),'must remain unchanged');
  assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
  console.log('PASS synthetic Xbox NEW LIFE, rendered rear orbit, LT/RT zoom, 3 framings, pointer drag/wheel, RB/Start progression and A/D-pad tiles.');
} finally { await browser.close(); }
