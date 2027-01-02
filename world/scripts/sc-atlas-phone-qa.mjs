
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
const origin='http://127.0.0.1:8797',out=new URL('../sc-browser-evidence/',import.meta.url),label=process.argv[2]||'first';
const raw=createCareerSave({profile:{id:'sc-map-qa',name:'SC Map QA',careerId:'music-producer',cash:3000}}).save;
const stores=new Map();assert.ok(writeSave(raw,{getItem:k=>stores.get(k)||null,setItem:(k,v)=>stores.set(k,v)}).ok);const rec=stores.get(SAVE_KEY);
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const e={passed:false,steps:[],pageErrors:[],consoleErrors:[],httpErrors:[],failedRequests:[]};
try {
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({key,rec})=>{if(!localStorage.getItem(key))localStorage.setItem(key,rec);},{key:SAVE_KEY,rec});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',x=>e.pageErrors.push(String(x)));page.on('console',m=>{if(m.type()==='error')e.consoleErrors.push(m.text())});page.on('response',x=>{if(x.status()>=400)e.httpErrors.push({url:x.url(),status:x.status()})});page.on('requestfailed',x=>e.failedRequests.push({url:x.url(),error:x.failure()?.errorText}));
 await page.goto(origin+'/world.html',{waitUntil:'domcontentloaded'});
 const before=await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY);
 await page.getByRole('button',{name:/world map/i}).first().tap();
 const map=page.locator('.tgg-map-root');await map.waitFor({state:'visible'});
 await map.locator('.tgg-map-layer[data-layer="south-carolina"]').tap();
 await map.getByRole('button',{name:'Charleston, planned',exact:true}).tap();
 const rail=map.locator('.tgg-map-rail');
 const text=await map.innerText();
 for(const n of ['Rainbow Row','The Battery','Port of Charleston','Waterfront Park','City Market','Ravenel Bridge','Charleston Harbor','PLANNED'])assert.ok(text.includes(n),n);
 const unavailable=map.getByRole('button',{name:/NOT IN THIS BUILD/i});
 assert.ok(await unavailable.isDisabled(),'planned destination must remain blocked');
 assert.equal(await map.locator('.wm-state').count(),14);
 assert.equal(await map.getAttribute('data-selected-south-carolina'),'charleston');
 e.steps.push({name:'south_carolina_charleston',pins:14,harborLandmarks:7,plannedBlocked:true});
 await page.screenshot({path:new URL(label+'-charleston-map.png',out).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
 const regionalRows=map.locator('.tgg-rail-index-row');assert.equal(await regionalRows.count(),14);
 for(let i=0;i<14;i++){const row=regionalRows.nth(i);await row.tap();assert.equal(await row.getAttribute('aria-pressed'),'true','regional row '+i+' selectable');}
 e.steps.push({name:'phone_regional_list',places:14,touch:true});
 await map.getByRole('button',{name:'Chester, playable',exact:true}).tap();
 await map.getByRole('button',{name:/OPEN EXISTING CORRIDOR/i}).tap();
 assert.ok((await map.locator('.tgg-map-layer[data-layer="corridor"]').getAttribute('class')).includes('is-active'));
 e.steps.push({name:'existing_corridor',preserved:true});
 await map.locator('.tgg-map-layer[data-layer="atlas"]').tap();
 const sc=map.getByRole('button',{name:'South Carolina, planned',exact:true});
 const chester=map.getByRole('button',{name:'Chester, playable',exact:true});
 const nc=map.getByRole('button',{name:'North Carolina, planned',exact:true});
 const charlotte=map.getByRole('button',{name:'Charlotte, playable',exact:true});
 for(const [state,city,stateId,cityId] of [[sc,chester,'SC','chester'],[nc,charlotte,'NC','charlotte']]){
  const a=await state.boundingBox(),b=await city.boundingBox();
  assert.ok(await state.locator('.wm-state-label').isVisible());assert.ok(await city.locator('.wm-state-label').isVisible(),'phone paired labels visible');
  assert.ok(a&&b&&a.x+a.width<=b.x,'co-located controls have disjoint actual bounds');
  await state.tap();assert.equal(await map.getAttribute('data-selected-atlas'),stateId);
  await city.tap();assert.equal(await map.getAttribute('data-selected-atlas'),cityId);
  await state.tap();assert.equal(await map.getAttribute('data-selected-atlas'),stateId);
  e.steps.push({name:'shared_pin_'+stateId,disjoint:true,touch:true});
 }
 await sc.tap();assert.equal(await map.getAttribute('data-selected-atlas'),'SC');
 await page.screenshot({path:new URL(label+'-separated-atlas.png',out).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
 await map.locator('.tgg-rail-index-row').filter({hasText:/South Carolina/}).tap();
 await map.getByRole('button',{name:/OPEN SOUTH CAROLINA REGION/i}).tap();
 assert.ok((await map.locator('.tgg-map-layer[data-layer="south-carolina"]').getAttribute('class')).includes('is-active'));
 e.steps.push({name:'atlas_regional_entry',preserved:true});

 await map.getByRole('button',{name:/CLOSE MAP/i}).last().tap();
 await map.waitFor({state:'detached'});
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),before);
 e.steps.push({name:'close_no_save_mutation',unchanged:true});
 assert.deepEqual(e.pageErrors,[]);assert.deepEqual(e.consoleErrors,[]);assert.deepEqual(e.httpErrors,[]);assert.deepEqual(e.failedRequests,[]);
 e.passed=true;await context.close();
} catch(x){e.failure=String(x);throw x} finally {await writeFile(new URL(label+'-map-receipt.json',out),JSON.stringify(e,null,2));console.log(JSON.stringify(e));await browser.close()}
