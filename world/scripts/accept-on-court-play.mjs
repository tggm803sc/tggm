/** Real Chromium: Chester and West End through disposable local Continue. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { CHESTER_COURT, WEST_END_COURT } from '../src/world/game/streetball-venues.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address='http://127.0.0.1:42560/world.html',out='../.proof/evidence',mode='both']=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Only use an isolated loopback QA build.');
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='original career stays untouched';
const errors=[];
const evidence={};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const preset=createCareerSave({profile:{id:'chester-on-court-qa',name:'Jordan',careerId:'producer',cash:1000}}).save;
const career={...preset,settings:{...preset.settings,sound:false,displayProfile:'mobile-low'},
  world:{...preset.world,entry:{...preset.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const button=(page,id,value)=>page.evaluate(([index,pressed])=>{
  const b=window.__onCourtPad.buttons[index];b.value=Number(pressed);b.pressed=pressed;
},[id,value]);
const wait=(page,pred,arg)=>page.waitForFunction(pred,arg,{timeout:60000});
const view=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCourtView());

async function open({portrait=false,anchor=CHESTER_COURT}={}){
  const west=anchor===WEST_END_COURT;
  const sceneId=west?'scene-district':'scene-neighborhood';
  const memory=new Map();
  assert.ok(writeSave(withWorldPosition(career,{version:1,sceneId,mode:'foot',
    player:{x:anchor.x,y:.08,z:anchor.z,heading:west?Math.PI/2:0},
    vehicle:{x:49,z:13.2,id:'family-sedan',heading:0},seatId:null,
  }),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
  const ctx=await browser.newContext({
    viewport:portrait?{width:390,height:844}:{width:980,height:620},isMobile:portrait,hasTouch:portrait,
    serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:'tgg-world:saves:v1',value:sentinel},
    ]}]},
  });
  await ctx.route('**/*',route=>{
    const target=new URL(route.request().url());
    return target.origin===url.origin||['blob:','data:'].includes(target.protocol)?route.continue():route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(35000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  await page.addInitScript(()=>{
    window.__TGG_GEO__=false;
    const pad={index:0,id:'Xbox standard proof',connected:false,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))};
    window.__onCourtPad=pad;
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad.connected?[pad]:[null]});
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(page,id=>window.__TGG_WORLD__?.session?.debugPose().scene===id,sceneId);
  await page.evaluate(()=>{
    window.__TGG_WORLD__.session.debugSetHour(13);
    window.__TGG_WORLD__.session.applyProfile('mobile-low');
  });
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.dispatchEvent('click');
  // Charlotte can restore an earlier journey's sidewalk marker on Continue.
  // Stage only the disposable actor at the existing public court entrance.
  if(west)await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(-79.3,23,Math.PI/2));
  await wait(page,label=>{
    const btn=document.querySelector('.w-prompt:not(.hidden)');
    return btn?.textContent.includes(label);
  },anchor.label);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
  return {ctx,page};
}

async function settledCamera(page,id){
  await wait(page,id=>{
    const v=window.__TGG_WORLD__?.session?.debugCourtView();
    if(v?.courtId!==id||!v.mesh)return false;
    const [x,y,z]=v.position,[mx,my,mz]=v.mesh;
    const dx=x-v.hero.x,dz=z-v.hero.z;
    return v.playing&&Math.hypot(dx,dz)<5.85&&Math.hypot(dx,dz)>3 &&
      y-v.hero.y>1.95&&y-v.hero.y<3.5 &&
      Math.hypot(mx-v.hero.x,mz-v.hero.z)<.055&&my>=v.hero.y-.02 &&
      (v.hoop.x-v.hero.x)*dx+(v.hoop.z-v.hero.z)*dz<0;
  },id);
  return view(page);
}

async function assertClean(page,portrait){
  const rects=await page.evaluate(()=>{
    const dialog=document.querySelector('.s4-live-3d'),box=dialog.querySelector('.s4-controls');
    const hud=document.querySelector('.w-hud'),scoreboard=dialog.querySelector('[data-court-scoreboard]');
    return {largeBox:getComputedStyle(box).display,
      transparent:getComputedStyle(dialog).backgroundColor,
      verdicts:[...dialog.querySelectorAll('[data-court-control]')].filter(b=>b.getBoundingClientRect().width>0).length,
      scoreboard:scoreboard.getBoundingClientRect().toJSON(),
      promptVisible:!!document.querySelector('.w-prompt:not(.hidden)'),
      hudVisibility:getComputedStyle(hud).visibility};
  });
  assert.equal(rects.transparent,'rgba(0, 0, 0, 0)');
  assert.equal(rects.largeBox,portrait?'contents':'none');
  assert.equal(rects.verdicts,portrait?9:0);
  assert.equal(rects.hudVisibility,'hidden');
  assert.equal(rects.promptVisible,false);
  assert.ok(rects.scoreboard.y<31 && rects.scoreboard.height<38,JSON.stringify(rects));
  assert.ok(Math.abs(rects.scoreboard.x+rects.scoreboard.width/2-page.viewportSize().width/2)<2);
  return rects;
}

try{
  if(mode!=='touch'&&mode!=='westcast'){
    const {ctx,page}=await open();
    try{
      const outside=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
      await page.keyboard.press('e');
      const match=page.getByRole('button',{name:'Play 3v3',exact:true});
      await match.dispatchEvent('click');
      const live=page.locator('.s4-live-3d[open]');
      await live.waitFor();
      await wait(page,()=>window.__TGG_WORLD__.session.debugCourtView()?.cast?.filter(e=>e.visible&&e.status==='authored').length===5);
      const before=await settledCamera(page,'chester');
      assert.ok(new Set(before.cast.map(e=>e.outfit)).size>=2);
      assert.ok(before.cast.reduce((sum,e)=>sum+e.triangles,0)<35000);
      await page.screenshot({path:join(out,'chester-authored-court-cast.png'),timeout:30000});
      const compact=await assertClean(page,false);
      assert.equal(await live.locator('[data-actor]').count(),6);
      assert.match(await live.locator('[data-court-scoreboard]').innerText(),/HOME 0\s+–\s+0 AWAY\s+\d+s Shot Clock/);
      await page.evaluate(()=>{window.__onCourtPad.connected=true;window.__onCourtPad.axes[0]=.65;});
      await wait(page,z=>window.__TGG_WORLD__.session.debugCourtView().hero.z<z-.45,before.hero.z);
      await page.evaluate(()=>{window.__onCourtPad.axes[0]=0;});
      const after=await settledCamera(page,'chester');
      assert.equal(after.cast.filter(e=>e.visible&&e.status==='authored').length,5);
      await wait(page,()=>Number(document.querySelector('.s4-live-clock').textContent.match(/^\d+/)?.[0])<14);
      await button(page,2,true);
      await page.locator('.s4-hand-meter:not([hidden])').waitFor({state:'visible'});
      const meter=await page.locator('.s4-hand-meter').boundingBox();
      assert.ok(meter.x>150&&meter.x<840&&meter.y>130&&meter.y<500);
      await page.screenshot({path:join(out,'chester-authored-cast-in-play.png'),timeout:30000});
      await button(page,2,false);
      await wait(page,()=>Boolean(document.querySelector('.s4-shot-feedback')?.textContent));
      const release=await live.locator('.s4-shot-feedback').textContent();
      assert.ok(!await page.locator('.w-photo').isVisible());
      await live.getByRole('button',{name:'Leave court',exact:true}).dispatchEvent('click');
      await live.waitFor({state:'hidden'});
      const resumed=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
      assert.equal(resumed.scene,outside.scene);
      assert.ok(Math.hypot(resumed.player.x-outside.player.x,resumed.player.z-outside.player.z)<.3);
      assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugCourtView()),null);
      evidence.chester={before,after,meter,release,compact,resumed};
      console.log('CHESTER_BASELINE_X_AND_GAMEPAD_PASS',JSON.stringify({before,after,meter,release}));
    }finally{await ctx.close();}
  }
  if(mode==='westcast'){
    const {ctx,page}=await open({portrait:true,anchor:WEST_END_COURT});
    try{
      await page.getByRole('button',{name:/Play West End/i}).first().tap();
      await page.getByRole('button',{name:'Play 3v3',exact:true}).dispatchEvent('click');
      await wait(page,()=>window.__TGG_WORLD__.session.debugCourtView()?.cast?.filter(e=>e.visible&&e.status==='authored').length===5);
      const live=await settledCamera(page,'west-end');
      await assertClean(page,true);
      assert.ok(live.cast.reduce((sum,e)=>sum+e.triangles,0)<35000);
      await page.screenshot({path:join(out,'west-end-authored-court-cast.png'),timeout:30000});
      evidence.westCast=live;
      console.log('WEST_END_AUTHORED_CAST_PASS',JSON.stringify(live.cast));
    }finally{await ctx.close();}
  }
  if(mode!=='desktop'&&mode!=='westcast'){
    const {ctx,page}=await open({portrait:true,anchor:WEST_END_COURT});
    try{
      await page.getByRole('button',{name:/play west end pickup/i}).tap();
      await page.getByRole('button',{name:'Shootaround / Practice',exact:true}).tap();
      const live=page.locator('.s4-live-3d[open]');
      await live.waitFor();
      const before=await settledCamera(page,'west-end');
      const compact=await assertClean(page,true);
      assert.equal(await live.locator('[data-actor]').count(),1);
      assert.match(await live.locator('[data-court-scoreboard]').innerText(),/SHOOTAROUND\s+0\/0\s+Practice/);
      await page.keyboard.down('w');
      await wait(page,z=>window.__TGG_WORLD__.session.debugCourtView().hero.z>z+.40,before.hero.z);
      await page.keyboard.up('w');
      const target=live.getByRole('button',{name:'Hold to shoot',exact:true});
      const bounds=await target.boundingBox();
      const cdp=await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
      await page.locator('.s4-hand-meter:not([hidden])').waitFor({state:'visible'});
      await page.screenshot({path:join(out,'03-west-end-portrait-practice.png'),timeout:30000});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await wait(page,()=>document.querySelector('.s4-score')?.textContent.includes('/1'));
      assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.streetball?.games||0),0);
      evidence.west={before,compact,touchMeter:true,practiceDoesNotSettleCareer:true};
      console.log('WEST_END_PORTRAIT_PRACTICE_PASS',JSON.stringify(before));
    }finally{await ctx.close();}
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(out,mode+'-court-receipt.json'),JSON.stringify(evidence,null,2));
  console.log('ON_COURT_PLAY_PASS');
}finally{await browser.close();}
