/** Actual Game Studio selected-task export and pinned AI Studio #35 importer compatibility. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const [address,out]=process.argv.slice(2),base=new URL(address);
assert.equal(base.hostname,'127.0.0.1');assert.equal(base.protocol,'http:');await mkdir(out,{recursive:true});
const fixturePath=new URL('../game-studio/test/fixtures/astro-work-ticket-importer-911eb643.cjs',import.meta.url),fixture=await readFile(fixturePath);
assert.equal(createHash('sha1').update('blob '+fixture.length+'\0').update(fixture).digest('hex'),'731b1a87889dc5587b3833c6ac9277ac16314b26');
const importer=createRequire(import.meta.url)(fileURLToPath(fixturePath));
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1280,height:920},acceptDownloads:true,serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
const page=await context.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(45000);
await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===base.origin||!['http:','https:'].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
const storage=()=>page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort())));
const storageKey='tgg-game-production-supervisor-v1',saveKey='tgg-world:saves:v1',sentinel='synthetic-ordinary-career-untouched-ticket';
async function add(title,owner,definition){
 await page.getByRole('button',{name:'+ Add production task',exact:true}).click();
 // The existing dialog uses its form label, not a separate aria-label.
 const form=page.locator('#task-dialog');await form.waitFor();
 await form.getByLabel('Task title').fill(title);await form.getByLabel('Owner / team').fill(owner);
 await form.getByLabel('Definition of done').fill(definition);
 await form.getByRole('button',{name:'Add task',exact:true}).click();await form.waitFor({state:'hidden'});
}
try{
 await page.goto(new URL('game-studio/index.html',base).href);await page.getByRole('region',{name:'TGG Game Studio · World Workstation'}).waitFor();
 await page.evaluate(([key,value])=>localStorage.setItem(key,value),[saveKey,sentinel]);
 const chosen='Review controller route · 2027',other='Unselected fixture task';
 await add(chosen,'private-fixture-owner','private-fixture-definition');
 await add(other,'unselected-owner','unselected-definition');
 await page.waitForLoadState('networkidle');const before=await storage();
 const taskIds=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).tasks.map(t=>({id:t.id,title:t.title})),storageKey);
 assert.equal(taskIds.length,2);const selected=taskIds.find(t=>t.title===chosen);
 const seen=[];const observe=req=>{if(/^https?:/.test(req.url()))seen.push(req.url());};page.on('request',observe);
 const panel=page.locator('#local-work-ticket');await panel.locator('summary').click();
 const select=panel.getByLabel('Selected backlog task'),project=panel.getByLabel('Matching Work Desk project'),lane=panel.getByLabel('Review lane');
 const objective=panel.getByLabel('Non-sensitive objective'),evidence=panel.getByLabel('Expected evidence (non-sensitive)');
 const review=panel.getByRole('button',{name:'Review local work ticket'}),download=panel.getByRole('button',{name:'Download reviewed ticket'}),copy=panel.getByRole('button',{name:'Copy reviewed ticket'});
 assert.equal(await download.isDisabled(),true);assert.equal(await review.isDisabled(),true);
 await select.selectOption(selected.id);assert.equal(await objective.inputValue(),chosen);assert.equal(await evidence.inputValue(),'');
 await project.selectOption('world');await lane.selectOption('test');
 const expected='Normal controller prompts, exact revision, no ordinary save changes.';
 await evidence.fill(expected);await review.click();
 await page.waitForFunction(()=>document.querySelector('#local-work-ticket-hash')?.textContent.startsWith('Canonical SHA-256:'));
 const json=await panel.locator('#local-work-ticket-json').inputValue(),sha=createHash('sha256').update(json).digest('hex');
 assert.equal(await panel.locator('#local-work-ticket-hash').innerText(),'Canonical SHA-256: '+sha);
 const expectedTicket={schema:'tgg.local-work-ticket.v1',project:'world',task_id:selected.id,lane:'test',objective:chosen,expected_evidence:expected};
 const imported=importer.parseTicket(json,'world');assert.deepEqual(imported.ticket,expectedTicket);assert.equal(imported.canonical,json);
 assert.ok(!['private-fixture-owner','private-fixture-definition',other,'unselected-owner','unselected-definition',sentinel,saveKey].some(v=>json.includes(v)));
 await copy.click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),json);
 const pending=page.waitForEvent('download');await download.click();const file=await pending;
 assert.equal(file.suggestedFilename(),'tgg-local-work-ticket.json');await file.saveAs(out+'/tgg-local-work-ticket.json');
 assert.equal(await readFile(out+'/tgg-local-work-ticket.json','utf8'),json);
 await panel.locator('#local-work-ticket-json').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/reviewed-ticket.png'});
 await evidence.fill("password = 'fixture-not-real'");assert.equal(await download.isDisabled(),true);
 await review.click();await panel.locator('#local-work-ticket-status').filter({hasText:'Possible credential data detected'}).waitFor();assert.equal(await copy.isDisabled(),true);
 await evidence.fill(expected);await review.click();await page.waitForFunction(()=>document.querySelector('#local-work-ticket-hash')?.textContent.startsWith('Canonical SHA-256:'));
 await project.selectOption('studio');assert.equal(await download.isDisabled(),true);assert.equal(await panel.locator('#local-work-ticket-json').inputValue(),'');
 assert.equal(await storage(),before);assert.equal(await page.evaluate(key=>localStorage.getItem(key),saveKey),sentinel);
 page.off('request',observe);assert.deepEqual(seen,[],'ticket review/copy/download made no HTTP requests');
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 await page.reload();await panel.locator('summary').click();assert.equal(await panel.locator('#local-work-ticket-json').inputValue(),'');assert.equal(await download.isDisabled(),true);
 // Actual mobile layout, not a physical phone.
 const mobileContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',storageState:await context.storageState()});
 const mobile=await mobileContext.newPage();await mobile.goto(new URL('game-studio/index.html',base).href);await mobile.locator('#local-work-ticket summary').tap();
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await mobile.screenshot({path:out+'/mobile-ticket.png'});await mobileContext.close();
 const receipt={schema:'tgg.local-work-ticket.export-proof.v1',importerCommit:'911eb6437fce1875fe923c27a5bd6bd3b08f7cda',importerBlob:'731b1a87889dc5587b3833c6ac9277ac16314b26',ticket:expectedTicket,sha256:sha,actualGameStudio:true,actualCopyDownload:true,pinnedImporterAccepted:true,heldCredential:true,editInvalidated:true,ordinarySaveUntouched:true,productionBoardUnchangedDuringExport:true,networkRequests:seen,external,errors,mobileLayout:true,physicalDevice:false,actualModelInference:false};
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));console.log('PASS actual Game Studio local work ticket '+JSON.stringify(receipt));
}finally{await browser.close();}
