/** Actual Game Studio entry → deterministic prompt → original 3D preview → stage.
 * Ordinary browser storage remains unchanged. No native or external requests. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL(process.argv[2]),out=process.argv[3];
assert.equal(base.protocol,'http:');assert.equal(base.hostname,'127.0.0.1');assert.ok(out);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith(base.origin)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url());});
 page.setDefaultTimeout(45000);
 await page.goto(new URL('game-studio/index.html',base).href);
 const work=page.getByRole('region',{name:'TGG Game Studio · World Workstation'});await work.waitFor();
 const before=await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort())));
 await work.getByRole('button',{name:'Open disposable 3D furnishing editor'}).click();
 const editor=page.getByRole('dialog',{name:'Disposable Family House Build and Buy review'});await editor.waitFor();
 const canvas=editor.getByLabel('Original Family House 3D furnishing preview');
 await page.waitForFunction(()=>Number(document.querySelector('.tgg-studio-review-canvas')?.dataset.drawCalls)>0);
 assert.equal(await canvas.getAttribute('data-draft-items'),'0');
 await editor.getByText('TGG Prompt-to-World · disposable scene compiler',{exact:true}).click();
 const prompt=editor.getByLabel('Prompt-to-World request'),layout=editor.getByLabel('Editable prompt layout JSON'),status=editor.getByLabel('Prompt-to-World status');
 await prompt.fill('living room with side table and floor lamp; floor oak; wall sage; budget $400');
 await editor.getByRole('button',{name:'Compile prompt and preview 3D'}).click();
 await status.filter({hasText:'Unapplied 3D preview ready'}).waitFor();
 await page.waitForFunction(()=>document.querySelector('.tgg-studio-review-canvas')?.dataset.promptRendered==='true');
 assert.equal(await canvas.getAttribute('data-prompt-preview-items'),'2');
 assert.equal(await canvas.getAttribute('data-draft-items'),'0');
 const compiled=JSON.parse(await layout.inputValue());
 assert.equal(compiled.items.length,2);assert.deepEqual(compiled.finishes,{wall:'sage',floor:'oak'});
 assert.ok(compiled.items.some(i=>i.catalogId==='side-table'));
 assert.match(await editor.getByLabel('Prompt-to-World plan').innerText(),/\$129 of \$400/);
 await page.screenshot({path:out+'/unapplied-prompt-preview.png'});
 // Invalid editable geometry never stages or remains visually approved.
 const invalid=structuredClone(compiled);invalid.items[0].x=999;
 await layout.fill(JSON.stringify(invalid));await editor.getByRole('button',{name:'Validate edited prompt layout'}).click();
 await status.filter({hasText:'Edited layout refused'}).waitFor();
 assert.equal(await canvas.getAttribute('data-prompt-preview'),'none');
 assert.equal(await canvas.getAttribute('data-draft-items'),'0');
 assert.ok(await editor.getByRole('button',{name:'Apply prompt layout to disposable editor'}).isDisabled());
 // A legitimate swatch edit updates the same original model before explicit Apply.
 compiled.items[0].swatch='meridian-teal';
 await layout.fill(JSON.stringify(compiled));await editor.getByRole('button',{name:'Validate edited prompt layout'}).click();
 await status.filter({hasText:'Edited layout validated'}).waitFor();
 await page.waitForFunction(()=>document.querySelector('.tgg-studio-review-canvas')?.dataset.promptRendered==='true');
 await editor.getByRole('button',{name:'Apply prompt layout to disposable editor'}).click();
 await status.filter({hasText:'Prompt layout applied to disposable editor draft'}).waitFor();
 assert.equal(await canvas.getAttribute('data-draft-items'),'2');assert.equal(await canvas.getAttribute('data-prompt-preview'),'none');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 assert.equal(await canvas.getAttribute('data-draft-items'),'0');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 assert.equal(await canvas.getAttribute('data-draft-items'),'2');
 // Existing scene package validates the staged scene, not fabricated output.
 await editor.getByText('TGG Live & Unreal review',{exact:true}).click();
 await editor.getByRole('button',{name:'Prepare detached Unreal review'}).click();
 await editor.getByLabel('Unreal scene review status').filter({hasText:'Review ready'}).waitFor();
 const json=await editor.getByLabel('Detached scene package JSON').inputValue();
 const receipt=JSON.parse(await editor.getByLabel('Scene package integrity receipt').inputValue()),manifest=JSON.parse(json);
 assert.equal(manifest.actors.length,2);assert.ok(manifest.actors.every(a=>a.native_asset_path===null));
 assert.equal(receipt.sha256,createHash('sha256').update(json).digest('hex'));
 await writeFile(out+'/scene-review.json',json);await writeFile(out+'/scene-review-receipt.json',JSON.stringify(receipt));
 await page.screenshot({path:out+'/applied-disposable-editor.png'});
 // Unsupported generative request fails closed; no extra item.
 await prompt.fill('generate entire city terrain and NPC AI');
 await editor.getByRole('button',{name:'Compile prompt and preview 3D'}).click();
 await status.filter({hasText:'Prompt refused'}).waitFor();
 assert.equal(await canvas.getAttribute('data-draft-items'),'2');
 await editor.getByRole('button',{name:'Return to Game Studio (B)',exact:true}).click();
 await editor.getByRole('button',{name:'Discard draft',exact:true}).click();
 await editor.waitFor({state:'detached'});await work.getByText(/Disposable furnishing session closed/).waitFor();
 assert.equal(await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort()))),before);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS TGG Prompt-to-World actual Game Studio → two original model previews, zero draft items before Apply, invalid edit refused, swatch edit revalidated, real stage/undo/redo, existing SHA scene package, unsupported prompt refused, ordinary storage unchanged, zero external requests.');
}finally{await browser.close();}
