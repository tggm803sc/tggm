/** Real Connect operator console in Chromium; policy fixtures only.
 * No native desktop/window access, actual input, capture or installed code.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../../world/package.json',import.meta.url));
const {chromium}=process.env.TGG_PLAYWRIGHT_MODULE?await import(process.env.TGG_PLAYWRIGHT_MODULE):require('playwright');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-control-browser-'));
const reserve=net.createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
const url='http://127.0.0.1:'+port,token='synthetic-connect-review-only-'.padEnd(48,'x');
const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],
  {env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:token,TGG_CONNECT_DATA:temp,
    TGG_SKYDRIVE_PASSWORD:'',TGG_CONTROL_REVIEW:'1',TGG_SOURCE_URL:'http://127.0.0.1:1',TGG_PROJECTS_URL:'http://127.0.0.1:1'},stdio:['ignore','pipe','pipe']});
let browser,log='';child.stderr.on('data',c=>log+=c);
const out=process.env.TGG_CONTROL_REVIEW_EVIDENCE_DIR?path.resolve(process.env.TGG_CONTROL_REVIEW_EVIDENCE_DIR):null;
if(out)await fs.mkdir(out,{recursive:true});
try{
 for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok)break;}catch{}if(child.exitCode!==null)throw Error(log);if(i===99)throw Error('startup timeout');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1200,height:900}});
 const outside=[],errors=[];page.on('request',r=>{if(!r.url().startsWith(url+'/'))outside.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
 const status=async()=>{const r=await fetch(url+'/v1/control-review/status',{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,200);return r.json();};
 const noNative=s=>assert.deepEqual([s.nativeConnected,s.captureAvailable,s.inputAvailable,s.forwarded],[false,false,false,false]);
 const screenshot=async(name)=>{if(out)await page.locator('#control-review').screenshot({path:path.join(out,name+'.png')});};
 await page.goto(url+'/console#control-review');
 assert.equal(await page.locator('#reviewAllow').isDisabled(),true);
 await page.getByLabel('TGG CONNECT operator token').fill(token);
 await page.getByRole('button',{name:'Connect',exact:true}).click();
 await page.waitForFunction(()=>!document.getElementById('reviewSelect').disabled);
 const initial=await status();assert.equal(initial.state,'unselected');noNative(initial);
 await page.getByRole('button',{name:'Select disposable fixture'}).click();
 await page.waitForFunction(()=>!document.getElementById('reviewAllow').disabled);
 assert.equal(await page.locator('#reviewMode').inputValue(),'view_only');
 assert.match(await page.locator('#reviewTarget').innerText(),new RegExp(initial.availableTarget.sessionId));
 await screenshot('01-view-only');
 await page.getByRole('button',{name:/Allow · rehearsal only/}).click();
 await page.waitForFunction(()=>document.getElementById('reviewStatus').textContent.includes('Synthetic receiver and game'));
 let state=await status();assert.equal(state.grant.mode,'view_only');assert.ok(state.grant.expiresInMs>0&&state.grant.expiresInMs<=30000);noNative(state);
 await screenshot('02-view-approval-rehearsal');
 await page.getByRole('button',{name:'Take Back',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('reviewLease').textContent.includes('No review lease'));
 assert.equal((await status()).grant,null);assert.equal(await page.locator('#reviewAllow').isDisabled(),true);
 await page.getByRole('button',{name:'Select disposable fixture'}).click();await page.waitForFunction(()=>!document.getElementById('reviewAllow').disabled);
 await page.locator('#reviewMode').selectOption('game_input');
 await page.getByRole('button',{name:/Allow · rehearsal only/}).click();
 await page.waitForFunction(()=>document.getElementById('reviewStatus').textContent.includes('Synthetic receiver and game'));
 state=await status();assert.equal(state.grant.mode,'game_input');noNative(state);
 await screenshot('03-game-policy-rehearsal');
 await page.getByRole('button',{name:'Simulate feed loss'}).click();
 await page.waitForFunction(()=>document.getElementById('reviewLease').textContent.includes('No review lease'));
 assert.equal((await status()).grant,null);assert.equal(await page.locator('#reviewAllow').isDisabled(),true);
 await page.getByRole('button',{name:'Select disposable fixture'}).click();await page.waitForFunction(()=>!document.getElementById('reviewAllow').disabled);
 await page.getByRole('button',{name:/Allow · rehearsal only/}).click();await page.waitForFunction(()=>document.getElementById('reviewStatus').textContent.includes('Synthetic receiver and game'));
 // Synthetic browser visibility/focus event checks the real console release hook.
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 for(let i=0;i<50&&(await status()).grant;i++)await page.waitForTimeout(50);
 assert.equal((await status()).grant,null);
 await page.getByRole('button',{name:'Refresh status',exact:true}).click();
 await page.waitForFunction(()=>!document.getElementById('reviewSelect').disabled);
 await screenshot('04-revoked');
 const storage=await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}));assert.deepEqual(storage,{local:0,session:0});
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 if(out)await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify({scope:'synthetic policy rehearsal in actual Connect console',steps:['authenticate existing Connect operator','exact synthetic target select','default view-only','owner Allow and dual synthetic ack','Take Back','game-only rehearsal','feed loss','blur revocation'],nativeConnected:false,captureAvailable:false,inputAvailable:false,forwarded:false,storage,errors,outside},null,2));
 console.log('PASS actual Connect selected-session permission review UI: exact synthetic target, default view, Allow, Take Back, game-only mode, feed loss and blur revocation; no native input/capture.');
}finally{
 if(browser)await browser.close();
 if(child.exitCode===null){const ended=new Promise(r=>child.once('exit',r));child.kill();await ended;}
 await fs.rm(temp,{recursive:true,force:true});
}
