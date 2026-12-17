import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:4173/world.html');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Disposable loopback QA build only');
const out=resolve(process.argv[3]||'artifacts/chester-night');
const expected='tgg-pro-tgg-night-rgb-totem-neon-cyberpunk-mint';
const sentinel='leave-the-regular-career-alone';
const save=createCareerSave({profile:{id:'chester-night-qa',name:'Jordan QA',cash:5000,careerId:'producer'}}).save;
const pos={version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-1.15,z:4.5,y:0,heading:Math.PI},vehicle:null,seatId:null};
const mem=new Map();
assert.ok(writeSave(withWorldPosition(save,pos),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({
 ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
await mkdir(out,{recursive:true});
const page=await browser.newPage({
 viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},
  {name:SAVE_KEY,value:sentinel},
 ]}]},
});
page.setDefaultTimeout(85000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const checkout=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__;return {cash:w.save.profile.cash,family:w.save.world.life?.familyFurniture?.room??null};});
const tap=(root,name)=>root.getByRole('button',{name,exact:true}).first().tap();
async function resume(){
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose().scene==='scene-family-home');
}
try{
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await checkout();
 await page.keyboard.press('b');
 const dock=page.getByRole('dialog',{name:'Chester Family House · Living room Build and Buy'});
 await dock.waitFor();console.log('B opened the actual Build / Buy dock');
 const category=dock.getByRole('button',{name:'Lighting',exact:true});
 await category.tap();
 await dock.getByLabel('Furniture collection',{exact:true}).selectOption('neon-cyberpunk');
 await dock.getByLabel('Signature color',{exact:true}).selectOption('mint');
 await dock.getByRole('searchbox',{name:'Search furniture'}).fill('rgb corner light tower');
 const candidate=dock.locator('[data-catalog-id="'+expected+'"]');
 await candidate.waitFor();
 const renderedCards=await dock.locator('[data-catalog-id]').count();
 assert.ok(renderedCards<=8,'Only the visible page exists in the DOM');
 const lookupOptions=await dock.getByLabel('Furniture catalog',{exact:true}).locator('option').count();
 assert.ok(lookupOptions<=141,'No thousands of hidden options');
 const at=Date.now();
 await candidate.tap();
 await tap(dock,'Pearl woven');
 await tap(dock,'Rotate 90°');
 await tap(dock,'Place / move');
 const apply=dock.locator('button').filter({hasText:/^Apply layout/i});
 await tap(dock,'Undo');assert.ok(await apply.isDisabled());
 await tap(dock,'Redo');assert.ok(await apply.isEnabled());
 await tap(dock,'Eyedropper (E)');
 assert.equal(await dock.getByRole('button',{name:'Pearl woven',exact:true}).getAttribute('aria-pressed'),'true');
 await tap(dock,'Select for sledgehammer');
 await page.keyboard.press('Delete');assert.ok(await apply.isDisabled(),'Delete works after the selected row is rebuilt');
 await tap(dock,'Undo');assert.ok(await apply.isEnabled());
 assert.deepEqual(await checkout(),before);
 await page.screenshot({path:resolve(out,'01-live-catalog.jpg'),type:'jpeg',quality:88});
 await tap(dock,'Apply layout');
 await dock.waitFor({state:'hidden'});
 const applied=await checkout();
 assert.equal(applied.family.items.length,1);
 assert.equal(applied.family.items[0].catalogId,expected);
 assert.equal(applied.family.items[0].swatch,'catalog-haze');
 assert.ok(applied.cash<before.cash);
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 assert.deepEqual(await checkout(),applied);
 const placed=applied.family.items[0];
 await page.evaluate(item=>{
   window.__TGG_WORLD__.session.enterScene('scene-family-home',{spawn:{x:item.x,z:item.z-.76,heading:0}});
 },placed);
 await page.locator('.w-prompt-label').filter({hasText:/switch the light/i}).waitFor({timeout:18000});
 await page.locator('.w-touch-btn.interact').tap();
 const on=()=>Object.values(window.__TGG_WORLD__.save.world.life.activities?.builtObjectPower??{}).includes(true);
 await page.waitForFunction(on,null,{timeout:12000});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 await page.waitForFunction(on,null,{timeout:12000});
 console.log('Live Mode light switch and power persist through Continue');
 const full=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.sceneId);
 assert.equal(full,'scene-family-home');
 console.log('Generated item, finish and cash persisted through actual Reload → Continue');

 await page.evaluate(()=>{
  const session=window.__TGG_WORLD__.session;
  session.enterScene('scene-neighborhood',{spawn:{x:12,z:18.7,heading:Math.PI}});
  session.debugSetHour(21.6);
 });
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.vehicles?.filter(v=>v.lightsOn).length>=3);
 const traffic=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.vehicles);
 assert.ok(new Set(traffic.map(v=>v.kind)).size>=4);
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:13,y:2.1,z:15.75,tx:-36,ty:1.4,tz:14}));
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
 await page.screenshot({path:resolve(out,'02-chester-night-traffic.png'),animations:'disabled'});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);
 await writeFile(resolve(out,'receipt.json'),JSON.stringify({
  exactSource:process.env.TGG_TEST_SHA??null,item:expected,balance:applied.cash,traffic:traffic.map(({id,kind,lightsOn})=>({id,kind,lightsOn})),
  notes:['actual B, filters, editor, Apply and Continue','night rendered in live scene after QA scene staging','unchanged fake regular save','emulated phone; timings not physical Android FPS'],
  renderedCards,lookupOptions,evidenceSessionMs:Date.now()-at,
 },null,2)+'\n');
 console.log('Actual night street rendered with lit traffic and regular save unchanged');
}catch(error){await page.screenshot({path:resolve(out,'failure.png'),timeout:7000}).catch(()=>{});throw error;}
finally{await browser.close();}
