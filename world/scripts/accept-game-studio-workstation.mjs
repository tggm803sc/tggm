/** Real existing Game Studio route and reusable Family House review. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const base=new URL(process.argv[2]);
assert.equal(base.hostname,'127.0.0.1');assert.equal(base.protocol,'http:');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(45000);
 await page.goto(new URL('game-studio/index.html',base).href);
 const section=page.getByRole('region',{name:'TGG Game Studio · World Workstation'});await section.waitFor();
 assert.equal(await section.locator('[data-workspace]').count(),6);
 await section.getByText(/Live worker \/ Auto Next status: unavailable/).waitFor();
 assert.match(await section.getByLabel('Served checkout revision').innerText(),/Checkout at build\/start: [a-f0-9]{40}/);
 await section.getByText(/Live status unavailable. Configure a local source/).waitFor();
 assert.equal(await section.locator('[data-workspace="co-build"] button,[data-workspace="co-build"] a').count(),0);
 assert.equal(await page.getByRole('heading',{name:'AI Director & Build Desk'}).count(),1);
 // Explicit local proxy fixture: its status is synthetic QA, not controller proof.
 await section.getByRole('button',{name:'Start local status refresh'}).click();
 await section.getByLabel('Live status source').filter({hasText:'Read-only local status received'}).waitFor();
 assert.match(await section.getByLabel('Live task checklist').innerText(),/7\/150 verified live/);
 assert.match(await section.getByLabel('Live task checklist').innerText(),/Human estimate: 5–10 minutes/);
 assert.match(await section.getByLabel('Live task checklist').innerText(),/physical keyboard NOT verified/);
 await section.getByRole('button',{name:'Stop local status refresh'}).click();
 assert.equal(await section.getByLabel('Live task checklist').innerText(),'');
 // Schema-invalid endpoint response is clearly refused, not shown as worker state.
 await page.route('**/__tgg_chester_progress',route=>route.fulfill({status:200,contentType:'application/json',body:'{"schema":"bad"}'}));
 await section.getByRole('button',{name:'Start local status refresh'}).click();
 await section.getByLabel('Live status source').filter({hasText:'Status schema or fields invalid'}).waitFor();
 await section.getByRole('button',{name:'Stop local status refresh'}).click();
 await page.unroute('**/__tgg_chester_progress');
 const before=await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort())));
 await section.getByRole('button',{name:'Open disposable 3D furnishing editor'}).click();
 const editor=page.getByRole('dialog',{name:'Disposable Family House Build and Buy review'});
 await editor.waitFor();
 const canvas=editor.getByLabel('Original Family House 3D furnishing preview');await canvas.waitFor();
 await page.waitForFunction(()=>Number(document.querySelector('.tgg-studio-review-canvas')?.dataset.drawCalls)>0);
 const drawCalls=Number(await canvas.getAttribute('data-draw-calls'));
 assert.ok(drawCalls>0);
 assert.match(await editor.getByText('GAME STUDIO · DISPOSABLE 3D REVIEW · no career or project changes').innerText(),/DISPOSABLE/);
 await editor.getByLabel('Furniture catalog',{exact:true}).selectOption('side-table');
 await editor.getByRole('button',{name:'Place / move',exact:true}).click();
 await editor.getByText('TGG Live & Unreal review',{exact:true}).click();
 await editor.getByRole('button',{name:'Prepare detached Unreal review'}).click();
 await editor.getByLabel('Unreal scene review status').filter({hasText:'Review ready'}).waitFor();
 const json=await editor.getByLabel('Detached scene package JSON').inputValue(),scene=JSON.parse(json);
 const receipt=JSON.parse(await editor.getByLabel('Scene package integrity receipt').inputValue());
 assert.equal(scene.schema,'tgg.scene.package.v1');
 assert.equal(receipt.sha256,createHash('sha256').update(json).digest('hex'));
 assert.ok(scene.actors.some(a=>a.item_id==='side-table'),'real catalog item staged');
 assert.equal(scene.actors.find(a=>a.item_id==='side-table').native_asset_path,null);
 await editor.getByRole('button',{name:'Return to Game Studio (B)',exact:true}).click();
 await editor.getByRole('button',{name:'Discard draft',exact:true}).click();
 await editor.waitFor({state:'detached'});await section.getByText(/Disposable furnishing session closed/).waitFor();
 assert.equal(await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort()))),before);
 await section.getByRole('link',{name:'Open existing GLB workshop'}).click();
 await page.getByLabel('Export Scene / Car to Unreal (.glb)').waitFor();
 await page.getByRole('link',{name:'Back to TGG World'}).click();
 await page.getByRole('button',{name:/^Game Modes/}).waitFor();
 assert.deepEqual(errors,[]);
 // A mobile layout checks the same existing workspace, without claiming a real device.
 const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 await mobile.goto(new URL('game-studio/index.html',base).href);await mobile.getByRole('region',{name:'TGG Game Studio · World Workstation'}).waitFor();
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS same Game Studio workspace, authored 3D scene '+drawCalls+' draws, real catalog placement and scene receipt, disposable close leaves storage unchanged, actual GLB and World routes, mobile viewport');
}finally{await browser.close();}
