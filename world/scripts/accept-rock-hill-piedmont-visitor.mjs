import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {ROCK_HILL_PIEDMONT_VISITOR as site} from '../src/world/game/rock-hill-piedmont-visitor.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
url.hash='debug';
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'rock-hill-piedmont-visitor-qa',name:'Jordan QA',careerId:'producer'}});
const seed={...save,settings:{...save.settings,displayProfile:'mobile',sound:false},world:{
  ...save.world,entry:{...save.world.entry,stage:'corridor',vehicleId:'family-sedan',starterGaragePending:false}
}};
const fixture=new Map(),regular='rock-hill-piedmont-visitor-normal-save-sentinel';
assert.ok(writeSave(withWorldPosition(seed,{version:1,sceneId:'scene-corridor',mode:'foot',
  player:{...site.approach,y:.113,heading:-Math.PI/2},vehicle:null,seatId:null,
}),{getItem:k=>fixture.get(k),setItem:(k,v)=>fixture.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:790,height:490},serviceWorkers:'block',storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:fixture.get(SAVE_KEY)},{name:SAVE_KEY,value:regular},
  ]},
]}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function shot(name,view){
  const frame=await page.evaluate(view=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve(view);
    return s.captureFrame();
  },view);
  assert.ok(frame?.startsWith('data:image/png;base64,'));
  await writeFile(out+'/'+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
}
async function walk(key,axis,goal,sign){
  await page.keyboard.down(key);
  try{
    return await page.evaluate(({axis,goal,sign})=>{
      const s=window.__TGG_WORLD__.session;
      for(let i=0;i<1350;i++){
        const p=s.debugPose().player;
        if(sign*(p[axis]-goal)>=0) return p;
        s.debugTick(1/60);
      }
      throw Error('Walk did not reach '+goal+': '+JSON.stringify({pose:s.debugPose(),identity:s.playerIdentity,focused:document.activeElement?.tagName,blocked:window.__TGG_WORLD__.hud?.paused}));
    },{axis,goal,sign});
  }finally{await page.keyboard.up(key);}
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click({force:true,timeout:70000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-corridor',null,{timeout:110000,polling:250});
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:70000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.playerIdentity?.status &&
    window.__TGG_WORLD__.session.playerIdentity.status!=='loading',null,{timeout:85000,polling:250});
  const initial=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(14);
    return s.debugPose();
  });
  assert.equal(initial.mode,'foot');
  assert.ok(Math.hypot(initial.player.x-site.approach.x,initial.player.z-site.approach.z)<.35,JSON.stringify(initial));
  const atTurn=await walk('w','x',site.walkTurn.x+.02,-1);
  assert.ok(Math.abs(atTurn.z-site.approach.z)<.5,JSON.stringify(atTurn));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugCamera({yaw:-Math.PI/2}));
  await shot('frontage',{x:-151.4,y:3.7,z:633.7,tx:-158,ty:2.60,tz:623.8});
  const inside=await walk('w','z',site.visitor.z+.12,-1);
  assert.ok(Math.abs(inside.x-site.visitor.x)<.55&&Math.abs(inside.y-.137)<.04,JSON.stringify(inside));
  await page.getByText(/Read the visitor directory/i).first().waitFor({state:'visible',timeout:22000});
  await page.keyboard.down('e');
  try{await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
  finally{await page.keyboard.up('e');}
  await page.getByText(/222 South Herlong Avenue/i).first().waitFor({state:'visible',timeout:16000});
  await shot('lobby',{x:-157.8,y:2.30,z:622.2,tx:-158,ty:1.54,tz:614.33});
  await walk('s','z',site.walkTurn.z-.12,1);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugCamera({yaw:0}));
  const returned=await walk('s','x',site.approach.x-.12,1);
  assert.ok(Math.abs(returned.x-site.approach.x)<.65&&Math.abs(returned.z-site.approach.z)<.55,JSON.stringify(returned));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  console.log('ROCK_HILL_PIEDMONT_VISITOR_PASSED',JSON.stringify({initial:initial.player,inside,returned,regularSaveUntouched:true,errors}));
}finally{await browser.close();}
