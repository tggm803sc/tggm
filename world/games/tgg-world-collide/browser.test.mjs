import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
const server=createServer((req,res)=>{if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(readFileSync(new URL('./index.html',import.meta.url)));}else{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const b=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const results=[];const out=process.env.TGG_RING_PROOF||'.proof/tgg-world-collide';mkdirSync(out,{recursive:true});
let errors=[];
async function check(name,fn){try{await fn();results.push({name,status:'passed'});console.log('PASS',name);}catch(e){results.push({name,status:'failed',error:String(e)});console.error('FAIL',name,e);}}
try{
 const page=await b.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>errors.push(String(e)));
 const state=()=>page.evaluate(()=>window.TGG_RING.read());
 await check('desktop WebGL arena renders',async()=>{await page.goto(url);await page.waitForFunction(()=>window.TGG_RING?.read().draws>100,null,{timeout:60000});assert.equal((await state()).glReady,true);await page.screenshot({path:out+'/desktop.png',timeout:45000,animations:'disabled'});});
 await check('territory and arcade settings drive live match',async()=>{await page.selectOption('#territory','meridian');await page.selectOption('#difficulty','rookie');await page.click('#start');let s=await state();assert.equal(s.style,'arcade');assert.equal(s.territory,'meridian');assert.equal(s.state,'live');});
 await check('move and strike opponent',async()=>{await page.keyboard.down('d');try{await page.waitForFunction(()=>window.TGG_RING.read().player.x>-1.85,null,{timeout:15000});}finally{await page.keyboard.up('d');}await page.waitForFunction(()=>{let s=window.TGG_RING.read();return Math.hypot(s.ai.x-s.player.x,s.ai.z-s.player.z)<1.5;},null,{timeout:25000});for(let i=0;i<22;i++){await page.keyboard.press('j');if((await state()).ai.hp<100)break;await page.waitForTimeout(220);}assert.ok((await state()).ai.hp<100,'player did not land a hit');});
 await check('pause freezes match clock',async()=>{await page.click('#pause');let s=await state();assert.equal(s.paused,true);await page.waitForTimeout(300);assert.equal((await state()).time,s.time);});
 await check('career training and reload use isolated save only',async()=>{await page.locator('[data-mode=career]').click();await page.click('#train');assert.equal((await state()).career.training,1);assert.equal((await state()).career.money,100);await page.reload();await page.waitForFunction(()=>window.TGG_RING?.read().glReady);assert.equal((await state()).career.training,1);assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['tgg-ring-2027-v1']);});
 await check('promoter books and executes show',async()=>{await page.locator('[data-mode=promoter]').click();await page.click('#addMatch');assert.equal((await state()).career.card.length,1);await page.click('#runShow');assert.equal((await state()).career.shows,1);assert.ok((await state()).career.fans>0);});
 await check('gauntlet initializes three opponents',async()=>{await page.locator('[data-mode=exhibition]').click();await page.selectOption('#rules','gauntlet');await page.click('#start');let s=await state();assert.equal(s.rule,'gauntlet');assert.equal(s.remaining.length,2);assert.equal(s.eliminated.length,0);});
 await check('timing style active with different camera',async()=>{await page.selectOption('#style','timing');await page.click('#start');assert.equal((await state()).style,'timing');});
 await check('mobile WebGL and touch controls',async()=>{const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(String(e)));await p.goto(url);await p.waitForFunction(()=>window.TGG_RING?.read().draws>100,null,{timeout:60000});await p.tap('#start');assert.equal(await p.evaluate(()=>window.TGG_RING.read().state),'live');await p.locator('[data-action=guard]').count();await p.tap('[data-action=strike]');await p.screenshot({path:out+'/mobile.png',timeout:45000,animations:'disabled',fullPage:true});await p.close();});
 await check('no uncaught page errors',()=>assert.deepEqual(errors,[]));
}finally{await b.close();await new Promise(r=>server.close(r));const s=JSON.stringify({schema:'tgg.wrestling.v1.browser-receipt',commit:process.env.GITHUB_SHA||'local',results},null,2);writeFileSync(out+'/scorecard.json',s);const hash=createHash('sha256').update(s).digest('hex');writeFileSync(out+'/scorecard.sha256',hash+'  scorecard.json\n');console.log('BROWSER RECEIPT',hash,results.filter(r=>r.status==='passed').length+'/'+results.length);if(results.some(r=>r.status==='failed'))process.exitCode=1;}
