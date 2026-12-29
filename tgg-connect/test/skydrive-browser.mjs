/** Real-browser acceptance. Start with a fresh isolated data folder. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../../world/package.json',import.meta.url));
const {chromium}=process.env.TGG_PLAYWRIGHT_MODULE?await import(process.env.TGG_PLAYWRIGHT_MODULE):require('playwright');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-skydrive-browser-'));
const out=process.env.TGG_SKYDRIVE_EVIDENCE_DIR?path.resolve(process.env.TGG_SKYDRIVE_EVIDENCE_DIR):null;
if(out)await fs.mkdir(out,{recursive:true});
const reserved=net.createServer();await new Promise(resolve=>reserved.listen(0,'127.0.0.1',resolve));
const port=reserved.address().port;await new Promise(resolve=>reserved.close(resolve));
const url='http://127.0.0.1:'+port,password='synthetic-browser-unlock-phrase';
const child=spawn(process.execPath,[fileURLToPath(new URL('../skydrive/launch.mjs',import.meta.url)),'--data',dir,'--port',String(port)],
  {env:{...process.env,TGG_SKYDRIVE_PASSWORD:password},stdio:['ignore','pipe','pipe']});
let log='';child.stderr.on('data',c=>log+=c);
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok)break;}catch{}if(child.exitCode!==null)throw Error('server exited '+log);if(i===99)throw Error('server timeout '+log);await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 const page=await context.newPage();const errors=[],outside=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(!req.url().startsWith(url+'/')&&!req.url().startsWith('blob:'))outside.push(req.url());});
 const capture=async(name)=>{if(out)await page.screenshot({path:path.join(out,name+'.png')});};
 await page.goto(url+'/skydrive/');await page.getByLabel('Local unlock phrase').fill(password);await page.getByRole('button',{name:'Unlock SkyDrive'}).click();
 await page.getByRole('heading',{name:'My drive',exact:true}).waitFor();await capture('01-unlocked');
 await page.getByRole('button',{name:'＋ Folder',exact:true}).click();
 await page.getByLabel('Folder name').fill('Studio projects');await page.getByRole('button',{name:'Create folder'}).click();
 await page.locator('#folders').getByRole('button',{name:/Studio projects/}).click();
 await page.locator('#breadcrumbs').getByRole('button',{name:'Studio projects',exact:true}).waitFor();
 assert.equal(await page.locator('#upload').isEnabled(),true);
 await page.locator('#file-input').setInputFiles({name:'session-notes.txt',mimeType:'text/plain',buffer:Buffer.from('Original TGG browser QA notes')});
 await page.getByRole('button',{name:'session-notes.txt',exact:true}).waitFor();await capture('02-files');
 await page.getByRole('button',{name:'session-notes.txt',exact:true}).click();
 await page.getByRole('button',{name:'Preview latest'}).click();await page.getByText('Original TGG browser QA notes',{exact:true}).waitFor();
 await capture('03-private-preview');
 page.once('dialog',d=>d.accept());
 await page.locator('#version-input').setInputFiles({name:'session-notes-v2.txt',mimeType:'text/plain',buffer:Buffer.from('Revision two via browser')});
 await page.getByText('New version saved; earlier bytes retained.').waitFor();
 await page.locator('#versions').getByText('Earlier version').waitFor();
 await page.getByLabel('Rename file').fill('session-final.txt');await page.getByRole('button',{name:'Rename',exact:true}).click();
 await page.getByText('File renamed.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Preview latest'}).click();await page.getByText('Revision two via browser',{exact:true}).waitFor();
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Download latest'}).click();const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'session-final.txt');assert.equal(await fs.readFile(await download.path(),'utf8'),'Revision two via browser');
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByLabel('Search managed files').fill('session-final');await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.getByText('Search results for session-final').waitFor();await page.getByRole('button',{name:/session-final.txt/}).waitFor();
 await page.getByRole('button',{name:'AI search access'}).click();await page.getByRole('button',{name:'Grant folder search'}).click();
 await page.getByLabel('One-time display: local agent pairing code').waitFor();const code=await page.getByLabel('One-time display: local agent pairing code').inputValue();assert.match(code,/^tggsd_/);
 const destination='http://127.0.0.1:42072/?open=work-desk';const handoff=page.getByRole('link',{name:/Open Astro Work Desk/});
 assert.equal(await handoff.getAttribute('href'),destination);assert.equal(await handoff.getAttribute('target'),'_blank');assert.equal(await handoff.getAttribute('rel'),'noopener noreferrer');assert.equal(await handoff.getAttribute('referrerpolicy'),'no-referrer');
 let actualHandoff;await context.route(destination,async route=>{actualHandoff={url:route.request().url(),referer:route.request().headers().referer,authorization:route.request().headers().authorization};await route.fulfill({contentType:'text/html',body:'<h1>Synthetic Astro destination</h1>'});});
 const opened=context.waitForEvent('page');await handoff.click();const astro=await opened;await astro.getByRole('heading',{name:'Synthetic Astro destination'}).waitFor();assert.deepEqual(actualHandoff,{url:destination,referer:undefined,authorization:undefined});assert.equal(await astro.evaluate(()=>window.opener===null),true);assert.equal(actualHandoff.url.includes(code),false);await astro.close();await context.unroute(destination);
 const api=await fetch(url+'/v1/skydrive/search?q=session-final',{headers:{authorization:'Bearer '+code}});assert.equal(api.status,200);assert.equal((await api.json()).files.length,1);
 await page.getByRole('button',{name:'Revoke',exact:true}).click();await page.getByText('No active search grants.').waitFor();
 assert.equal((await fetch(url+'/v1/skydrive/list',{headers:{authorization:'Bearer '+code}})).status,401);
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.evaluate(()=>navigator.serviceWorker.ready);
 const privateStorage=await page.evaluate(async()=>({local:localStorage.length,session:sessionStorage.length,caches:await caches.keys(),dbs:await indexedDB.databases(),scroll:document.documentElement.scrollWidth>window.innerWidth}));
 assert.deepEqual(privateStorage,{local:0,session:0,caches:[],dbs:[],scroll:false});
 await capture('04-mobile-search');
 await page.setViewportSize({width:1280,height:800});await page.locator('#home').click();const studio=page.locator('#folders').getByRole('button',{name:/Studio projects/});await studio.waitFor();assert.equal(await page.locator('#files .file-row').count(),0);await studio.click();await page.locator('#breadcrumbs').getByRole('button',{name:'Studio projects',exact:true}).waitFor();await page.getByRole('button',{name:'session-final.txt',exact:true}).waitFor();await capture('05-desktop-files');
 await page.getByRole('button',{name:'Lock',exact:true}).click();await page.getByRole('heading',{name:/Welcome to/}).waitFor();
 await page.reload();await page.getByRole('heading',{name:/Welcome to/}).waitFor();assert.equal(await page.getByLabel('Local unlock phrase').inputValue(),'');
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 if(out)await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify({browser:'Chromium',mobileViewport:[390,844],desktopViewport:[1280,800],syntheticDataOnly:true,
   actions:['unlock','folder','upload','preview','version','rename','download','search','grant','fixed Astro handoff without code/referrer','scope search','revoke','lock','reload locked'],
   privateStorage,errors,outside,scope:'loopback; no physical device or model claim'},null,2));
 console.log('PASS real Chromium SkyDrive app: folder, upload, text preview, immutable version, rename, byte-identical download, search grant/revoke, lock/reload and no private storage/network leakage.');
}finally{
 if(browser)await browser.close();
 if(child.exitCode===null){const stopped=new Promise(resolve=>child.once('exit',resolve));child.kill();await stopped;}
 await fs.rm(dir,{recursive:true,force:true});
}
