import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { UNDERTOW_EXITS } from '../src/world/game/undertow.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:4193/world.html');
assert.equal(url.hostname,'127.0.0.1');
const entry=UNDERTOW_EXITS.find(row=>row.id==='808-avenue');
const start=createCareerSave({profile:{name:'Jordan',id:'undertow-qa',careerId:'producer',cash:700},stage:'chester'}).save;
const scenario=withWorldPosition({...start,world:{...start.world,entry:{...start.world.entry,starterGaragePending:false}}},
  {version:1,sceneId:'scene-district',mode:'foot',player:{...entry.surface,y:.22},vehicle:null,seatId:null});
const stored=new Map();assert.ok(writeSave(scenario,{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}).ok);
const sentinel='regular-career-must-not-change';
const browser=await chromium.launch({...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const ctx=await browser.newContext({ viewport:{width:760,height:540}, reducedMotion:'reduce', serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:stored.values().next().value},{name:'tgg-world:saves:v1',value:sentinel},
    ]}]}});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-district',null,{timeout:85000});
  console.log('Loaded the disposable 808 Avenue approach');
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  await page.locator('.w-prompt-label').filter({hasText:'enter The Undertow · 808 Avenue'}).waitFor({timeout:45000});
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-undertow');
  await page.locator('.w-minimap-wrap[data-signal="no-fix"]').waitFor();
  console.log('Entered Undertow from 808 Avenue through normal interaction; Mobile Low radar shows no fix');
  await page.keyboard.down('w');
  try {await page.locator('.w-prompt-label').filter({hasText:'climb out · Harbor Row'}).waitFor({timeout:75000});}
  finally{await page.keyboard.up('w');}
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-district');
  await page.locator('.w-minimap-wrap[data-signal="ready"]').waitFor();
  const result=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose().player,
    cash:window.__TGG_WORLD__.save.profile.cash}));
  const harbor=UNDERTOW_EXITS.find(row=>row.id==='harbor-row').surface;
  assert.ok(Math.hypot(result.pose.x-harbor.x,result.pose.z-harbor.z)<1.5);
  assert.equal(result.cash,700);assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
  assert.deepEqual(errors,[]);
  console.log('Walked across physical tunnel and climbed out at Harbor Row; radar restored, game wallet and regular save unchanged');
} finally{ await browser.close(); }
