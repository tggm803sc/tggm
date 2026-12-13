import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { collectKeys,signLease } from '../src/world/life/apartments.js';
import { withWorldPosition } from '../src/world/world-position.js';
export async function verifyMarketKitchen(url, out) {
 const location=new URL(url);
 assert.equal(location.hostname,'127.0.0.1','Use only the isolated local CI preview, never production');
 await mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(45000);
 const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
 let save=collectKeys(signLease(createCareerSave({profile:{id:'kitchen-market-qa',name:'Market QA',cash:4000,careerId:'producer'},stage:'first-apartment'}).save,{unitId:'2b',day:1}).save).save;
 // Staged testing clock/lease only. The initial kitchen and grocery inventory are empty.
 save.world.hour=12;
 save.world.life.activities={stats:{hunger:50}};
 const snapshot=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const count=s=>s.world.life.chesterGroceries?.['market-grocery-bag']??0;
 const stage=async(s,sceneId,x,z)=>{
  const position={version:1,sceneId,mode:'foot',player:{x,y:0,z,heading:Math.PI},vehicle:null,seatId:null};
  const mem=new Map(); assert.equal(writeSave(withWorldPosition(s,position),{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok,true);
  await page.evaluate(({key,json})=>localStorage.setItem(key,json),{key:SAVE_KEY,json:mem.get(SAVE_KEY)});
 };
 const resume=async()=>{await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().tap();};
 const act=()=>page.locator('.w-touch-btn.interact').tap();
 const prompt=async(pattern)=>page.locator('.w-prompt-label').filter({hasText:pattern}).waitFor();
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await stage(save,'scene-neighborhood',18,20.95);
 await resume(); await prompt(/shop at the checkout/i);
 const initial=await snapshot(); assert.equal(count(initial),0);
 await act();
 const buy=page.getByRole('button',{name:/bag of groceries/i}); await buy.waitFor();
 await page.screenshot({path:out+'/market-checkout.png'});
 await buy.tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life.chesterGroceries?.['market-grocery-bag']===1);
 const purchased=await snapshot(); assert.equal(purchased.profile.cash,initial.profile.cash-22);
 console.log('Normal checkout:',initial.profile.cash,'→',purchased.profile.cash,'and 0→1 grocery bag');
 await stage(purchased,'scene-apartments',10.3,-2.3); await resume(); await prompt(/stock the kitchen or cook/i);
 const before=await snapshot(); assert.equal(count(before),1); assert.equal(before.profile.cash,purchased.profile.cash);
 await act(); await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life.apartment.movedIn.includes('kitchen'));
 assert.equal(count(await snapshot()),1);
 await act(); await page.getByText(/cooked a meal at home/i).first().waitFor();
 const after=await snapshot(); assert.equal(count(after),0); assert.equal(after.profile.cash,purchased.profile.cash); assert.ok(after.world.life.activities.stats.hunger>before.world.life.activities.stats.hunger+30);
 await page.screenshot({path:out+'/normal-groceries-cooked.png'});
 await resume(); await prompt(/stock the kitchen or cook/i);
 const restored=await snapshot(); assert.equal(count(restored),0); assert.equal(restored.profile.cash,after.profile.cash); assert.ok(Math.abs(restored.world.life.activities.stats.hunger-after.world.life.activities.stats.hunger)<0.3);
 await act(); await page.getByText(/bring a bag of groceries from Chester Market/i).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,marketBefore:initial.profile.cash,marketAfter:purchased.profile.cash,cashAfterCooking:after.profile.cash,fullnessBefore:before.world.life.activities.stats.hunger,fullnessAfter:after.world.life.activities.stats.hunger,fullnessRestored:restored.world.life.activities.stats.hunger,viewport:[390,844],checkpoints:'staged leased career; saved position restaged from market to counter; normal checkout, ACT and reload; no preloaded inventory or continuous driving'}));
 } finally {await browser.close();}
}
