// Browser-only review UI test. Does not open World or read real save data.
// The existing QA package launcher serves exact compiled test assets.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import { chromium } from 'playwright';
const [origin='http://127.0.0.1:4173',evidenceDir='']=process.argv.slice(2);
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const current='b'.repeat(40),tree='c'.repeat(40),qa='tgg-world:qa:family-house:saves:v1',ordinary='tgg-world:saves:v1',key='tgg-game-studio-candidate-review-v1';
const packet={commit:sha,tree,sourcePR:1402,mode:'family-house-qa',origin,saveKey:qa,normalSaveKeyUntouched:ordinary,viewport:'actual TGG World game',server:'repository scripts/slice5-localhost.mjs --solo',noInstall:true};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X64EAAAAASUVORK5CYII=','base64');
const browser=await chromium.launch({headless:true,...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),args:['--disable-gpu','--disable-dev-shm-usage','--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:980}}),errors=[],navigations=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.isNavigationRequest())navigations.push(r.url())});
 await page.addInitScript(({ordinary,qa})=>{if(location.hostname==='127.0.0.1'){localStorage.setItem(ordinary,'ordinary-sentinel');localStorage.setItem(qa,'qa-sentinel');}},{ordinary,qa});
 await page.goto(origin+'/game-studio/index.html');
 const board=page.locator('#candidate-review');await board.waitFor();await board.scrollIntoViewIfNeeded();
 assert.equal(await board.locator('#review-open-candidate').isVisible(),false);
 const select=async data=>board.locator('#review-package-file').setInputFiles({name:'BUILD.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await select({...packet,commit:current});
 await page.waitForFunction(()=>document.querySelector('#review-package-status')?.textContent.includes('HOLD'));
 assert.equal(await board.locator('#review-open-candidate').isVisible(),false);
 await select(packet);
 await page.waitForFunction(()=>document.querySelector('#review-package-status')?.textContent.includes('match.'));
 assert.equal(await board.locator('#review-candidate-sha').innerText(),sha);
 assert.equal(await board.locator('#review-open-candidate').getAttribute('href'),origin+'/world.html');
 assert.equal(await board.locator('#review-open-candidate').isVisible(),true);
 // Never click the gameplay link in this CPU-only board acceptance.
 await board.locator('#review-current-input').fill(current);await board.locator('#review-current-confirm').click();
 await board.locator('#review-before-file').setInputFiles({name:'before-fixture.png',mimeType:'image/png',buffer:png});
 await board.locator('#review-after-file').setInputFiles({name:'after-fixture.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>!document.querySelector('#review-before-image').hidden&&!document.querySelector('#review-after-image').hidden);
 assert.match(await board.locator('#review-before-image').getAttribute('src'),/^blob:/);
 await board.locator('#review-changes').fill('Fixture change\nNo automatic release.');
 await board.locator('[data-check=gameplay] select').selectOption('pass'); // no evidence => hold
 await board.locator('[data-check=visual] select').selectOption('pass');await board.locator('[data-check=visual] textarea').fill('Synthetic board test: selected evidence only.');
 await board.locator('#review-feedback').fill('Fixture-only feedback; actual gameplay not run.');
 await board.locator('#review-save').click();
 const timeline=board.locator('#review-timeline');
 assert.equal(await board.locator('#review-reference').getAttribute('href'),'https://www.youtube.com/watch?v=uKPGFfAUBFk');
 if(process.env.TGG_SEALED_REVIEW_FIXTURE==='1'){
  const beforeFeedback=await board.locator('#review-feedback').inputValue();
  await timeline.locator('#timeline-watch-sealed').click();
  await page.waitForFunction(()=>document.querySelector('#timeline-sealed-status')?.textContent.includes('Verified receipt hashes'));
  assert.match(await timeline.locator('#timeline-sealed-upper').innerText(),/blocked/i);
  assert.match(await timeline.locator('#timeline-sealed-lower').innerText(),/passed/i);
  assert.match(await timeline.locator('#timeline-sealed-upper-sha').textContent(),/a{40}/);
  assert.match(await timeline.locator('#timeline-sealed-lower-sha').textContent(),/b{40}/);
  assert.equal(await board.locator('#review-candidate-sha').innerText(),sha);
  assert.equal(await board.locator('#review-feedback').inputValue(),beforeFeedback);
  await timeline.locator('#timeline-pause-all').click();
  // Only this workflow-created synthetic fixed input is changed.
  const fixturePath=path.resolve('evidence/upper-partial-review-feed.json');
  const original=await fs.readFile(fixturePath,'utf8');
  assert.match(original,/Synthetic upper fixture/);
  await fs.writeFile(fixturePath,original+' ');
  await timeline.locator('#timeline-pause-all').click();
  await page.waitForFunction(()=>document.querySelector('#timeline-sealed-status')?.textContent.includes('stale'));
  assert.match(await timeline.locator('#timeline-sealed-upper').innerText(),/blocked/i);
  assert.match(await timeline.locator('#timeline-sealed-lower').innerText(),/passed/i);
  assert.equal(await board.locator('#review-feedback').inputValue(),beforeFeedback);
  assert.equal(await timeline.locator('#timeline-stop-sealed').isDisabled(),true);
  await fs.writeFile(fixturePath,original);
 }

 // Actual local production backlog: show recorded status, not a fake test result.
 await page.locator('#add-task').click();
 await page.locator('#task-form input[name=title]').fill('Synthetic review backlog fixture');
 await page.locator('#task-form select[name=status]').selectOption('Ready');
 await page.locator('#task-form button[type=submit]').click();
 assert.match(await timeline.locator('#timeline-backlog').innerText(),/Synthetic review backlog fixture.*ready/is);
 // Simulate a user-selected read-only metadata handle; never real owner files.
 const report=(revision,state,time)=>({schema:'tgg.game-studio.review-feed.v1',sha:revision,pr:1402,updatedAt:time,items:[{id:'walkthrough-fixture',kind:'walkthrough',title:'Synthetic walkthrough receipt fixture',state,evidence:'Test-only receipt fixture; not actual gameplay in this browser.',proof:state==='passed'?{renderedFrames:20,saveIsolation:true,route:'Synthetic route fixture'}:null}]});
 const next='d'.repeat(40),t0=Date.now()-5000;
 await page.evaluate(data=>{window.syntheticReviewFeed=data;Object.defineProperty(window,'showOpenFilePicker',{configurable:true,value:async()=>[{kind:'file',getFile:async()=>new File([JSON.stringify(window.syntheticReviewFeed)],'receipt.json',{type:'application/json'})}]});},report(sha,'running',new Date(t0).toISOString()));
 await timeline.locator('#timeline-follow-file').click();
 await page.waitForFunction(()=>document.querySelector('#timeline-local-rows')?.textContent.includes('running'));
 const feedbackBefore=await board.locator('#review-feedback').inputValue();
 const scrollBefore=await page.evaluate(()=>window.scrollY);
 await page.evaluate(data=>{window.syntheticReviewFeed=data;},report(next,'passed',new Date(t0+1000).toISOString()));
 await page.waitForFunction(()=>document.querySelector('#timeline-local-rows')?.textContent.includes('passed'),{timeout:10000});
 assert.equal(await board.locator('#review-candidate-sha').innerText(),sha);
 assert.equal(await board.locator('#review-feedback').inputValue(),feedbackBefore);
 assert.equal(await page.evaluate(()=>window.scrollY),scrollBefore,'automatic timeline must not force scroll');
 assert.match(await board.locator('#review-latest').innerText(),new RegExp(next));
 assert.match(await timeline.locator('#timeline-local-rows').innerText(),/Reported rendered frames 20/);
 await timeline.locator('#timeline-pause-all').click();
 await page.evaluate(data=>{window.syntheticReviewFeed=data;},report(next,'failed',new Date(t0+2000).toISOString()));
 await page.waitForTimeout(2200);assert.match(await timeline.locator('#timeline-local-rows').innerText(),/passed/i);
 await timeline.locator('#timeline-pause-all').click();
 await page.waitForFunction(()=>document.querySelector('#timeline-local-rows')?.textContent.includes('failed'));
 await timeline.locator('#timeline-stop-file').click();
 const stored=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.equal(stored.candidate.sha,sha);assert.equal(stored.current,current);assert.equal(stored.checks.gameplay.status,'hold');assert.equal(stored.checks.visual.status,'pass');
 assert.ok(!JSON.stringify(stored).includes(origin)&&!JSON.stringify(stored).includes('blob:')&&!JSON.stringify(stored).includes('before-fixture.png'));
 if(evidenceDir){await fs.mkdir(evidenceDir,{recursive:true});await board.screenshot({path:path.join(evidenceDir,'candidate-review-fixture.png')});}
 await page.reload();await board.waitFor();
 assert.equal(await board.locator('#review-feedback').inputValue(),'Fixture-only feedback; actual gameplay not run.');
 assert.equal(await board.locator('#review-open-candidate').isVisible(),false,'private launch is not persisted');
 assert.equal(await board.locator('#review-before-image').isVisible(),false,'image bytes are not persisted');
 // New candidate receipt explicitly switched archives metadata, rather than discarding local feedback.
 await page.evaluate(data=>{window.syntheticReviewFeed=data;Object.defineProperty(window,'showOpenFilePicker',{configurable:true,value:async()=>[{kind:'file',getFile:async()=>new File([JSON.stringify(window.syntheticReviewFeed)],'receipt.json',{type:'application/json'})}]});},report(next,'passed',new Date(Date.now()-500).toISOString()));
 await board.locator('#timeline-follow-file').click();await page.waitForFunction(()=>!document.querySelector('#review-switch').hidden);
 await board.locator('#review-switch').click();assert.equal(await board.locator('#review-candidate-sha').innerText(),next);assert.match(await board.locator('#review-history-items').textContent(),/Fixture-only feedback/);
 await board.locator('#timeline-stop-file').click();
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),ordinary),'ordinary-sentinel');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),qa),'qa-sentinel');
 assert.ok(navigations.every(n=>new URL(n).pathname==='/game-studio/index.html'),'board must not launch World automatically');
 assert.deepEqual(errors,[]);
 // Synthetic remote origin with no network: serve the exact local build bytes.
 const remote=await browser.newPage({viewport:{width:390,height:844}});
 const dist=path.resolve('dist');
 await remote.route('https://review-fixture.invalid/**',async r=>{
  const p=new URL(r.request().url()).pathname,local=path.resolve(dist,'.'+p);
  if(!local.startsWith(dist+path.sep))return r.abort();
  try{await fs.stat(local);await r.fulfill({path:local});}catch{await r.fulfill({status:404,body:'not found'});}
 });
 await remote.addInitScript(k=>{localStorage.setItem(k,'private-fixture-must-not-read');let gets=0;const orig=Storage.prototype.getItem;Storage.prototype.getItem=function(name){if(name===k)gets++;return orig.call(this,name)};Object.defineProperty(window,'reviewReads',{get:()=>gets});},key);
 await remote.goto('https://review-fixture.invalid/game-studio/index.html');
 await remote.locator('#candidate-review').waitFor();
 assert.equal(await remote.locator('#review-package-file').count(),0);assert.equal(await remote.locator('#review-feedback').count(),0);
 assert.equal(await remote.evaluate(()=>window.reviewReads),0);
 console.log('PASS actual QA Studio browser review: exact same-origin package identity, held wrong SHA, local before/after and feedback, evidence checklist, no automatic game launch, ordinary/QA save sentinels unchanged, remote private fields withheld.');
}finally{await browser.close();}
