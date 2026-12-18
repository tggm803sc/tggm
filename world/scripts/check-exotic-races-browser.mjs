/** Exact production route; use a disposable QA build on loopback only. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createCareerSave, SAVE_KEY, writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const entry=new URL(process.argv[2]||'http://127.0.0.1:42345/world.html');
assert.ok(entry.protocol==='http:'&&['127.0.0.1','localhost'].includes(entry.hostname));
const save=createCareerSave({profile:{id:'exotic-closed-proof',name:'Exotic Closed-Course QA',careerId:'music-producer',cash:2200},
  stage:'chester'}).save;
save.profile.cash=2200;
save.settings={...save.settings,profile:'mobile-low',displayProfile:'performance'};
save.world.entry.starterGaragePending=false;
const current=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:70,y:.06,z:-2.7,heading:0},vehicle:{id:'family-sedan',x:62,z:-5,heading:0},seatId:null});
assert.ok(current.world.position);
const storage=new Map();
assert.equal(writeSave(current,{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}).ok,true);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
  args:['--no-sandbox','--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const context=await browser.newContext({viewport:{width:960,height:780},serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===entry.origin||['blob:','data:'].includes(url.protocol)?route.continue():route.abort();
  });
  await context.addInitScript(raw=>{
    window.__TGG_GEO__=false;
    if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',raw);
    localStorage.setItem('tgg-world:saves:v1','ordinary save unchanged');
  },storage.get(SAVE_KEY));
  const page=await context.newPage();
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
  await page.goto(entry.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.locator('#world-loading').waitFor({state:'detached'});
  await page.keyboard.press('p');
  await page.locator('.w-phone [data-hub-app="garage"]').click();
  for(const route of [
    {button:'I-77 North · Rival races', title:/I-77 North · Closed Circuit/, rival:'static-order', prize:300, checkpoint:'3/3'},
    {button:'Harbor Row · Rival races', title:/Harbor Row · Closed Circuit/, rival:'salt-kings', prize:375, checkpoint:'4/4'},
  ]){
    await page.getByRole('button',{name:route.button,exact:true}).click();
    const dialog=page.getByRole('dialog',{name:route.title});
    await dialog.waitFor();
    await dialog.getByText('Rival teams · In-game cash and Pink Slips',{exact:true}).click();
    await dialog.locator('[data-rival]').selectOption(route.rival);
    await dialog.getByRole('button',{name:'Review wager'}).click();
    const confirm=dialog.getByRole('checkbox',{name:/I understand/});
    await confirm.press('Space');
    assert.equal(await confirm.isChecked(),true);
    await dialog.getByRole('button',{name:/Back up career/}).press('Enter');
    await dialog.getByText(/Career backup verified/).waitFor();
    console.log('EXOTIC_RACE_STAGED',route.rival);
    const prior=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
    await page.keyboard.down('w');
    try{
      await dialog.getByText(/Rolling pace/).waitFor();
      await page.keyboard.press('h');
      await dialog.getByText(/Rival beaten/).waitFor();
    }finally{await page.keyboard.up('w');}
    assert.match(await dialog.locator('[data-stats]').innerText(),new RegExp(route.checkpoint));
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),prior+route.prize);
    await dialog.getByRole('button',{name:'Back to Garage',exact:true}).click();
    await dialog.waitFor({state:'detached'});
    console.log('EXOTIC_RACE_PASS',route.rival,route.checkpoint,route.prize);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary save unchanged');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
