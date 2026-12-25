import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url=new URL(process.argv[2]);assert.equal(url.hostname,'127.0.0.1');
const out=process.argv[3]||'/tmp/tgg-terrain-lab-proof';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href);await page.getByRole('button',{name:'Open Terrain & Material Lab'}).waitFor();
 const before=await page.evaluate(()=>JSON.stringify(localStorage));
 await page.getByRole('button',{name:'Open Terrain & Material Lab'}).click();
 await page.getByText(/Actual local WebGL terrain preview ready/).waitFor();
 const dlg=page.getByRole('dialog',{name:'Terrain & Material Lab'}),summary=dlg.getByLabel('Terrain draft summary');
 assert.equal(await summary.getAttribute('data-rendered'),'true');
 await dlg.getByLabel('Terrain template prompt').fill('rolling hills grass sunset');await dlg.getByRole('button',{name:'Generate local terrain template'}).click();
 await dlg.getByText(/Created hills using a deterministic local template/).waitFor();
 assert.ok(Number(await summary.getAttribute('data-max-cm'))>Number(await summary.getAttribute('data-min-cm')));
 async function json(){
  const d=page.waitForEvent('download');await dlg.getByRole('button',{name:'Export terrain JSON'}).click();return JSON.parse(await readFile(await (await d).path(),'utf8'));
 }
 const initial=await json(),center=16*33+16;
 await dlg.getByLabel('Terrain brush X',{exact:true}).fill('16');await dlg.getByLabel('Terrain brush Z',{exact:true}).fill('16');
 await dlg.getByRole('button',{name:'Apply terrain brush'}).click();
 const sculpted=await json();assert.ok(sculpted.heightsCm[center]>initial.heightsCm[center]);
 await dlg.getByRole('button',{name:'Undo terrain edit'}).click();assert.deepEqual(await json(),initial);
 await dlg.getByRole('button',{name:'Redo terrain edit'}).click();assert.deepEqual(await json(),sculpted);
 const canvas=dlg.locator('canvas');await canvas.click();await dlg.getByText(/height samples changed in this draft/).waitFor();const pointed=await json();assert.notDeepEqual(pointed.heightsCm,sculpted.heightsCm);
 await dlg.getByLabel('Terrain brush mode').selectOption('paint');await dlg.getByLabel('Terrain PBR swatch').selectOption('granite');await dlg.getByRole('button',{name:'Apply terrain brush'}).click();
 assert.equal(await summary.getAttribute('data-material-groups'),'2');
 await dlg.getByLabel('Terrain weather').selectOption('rain');await page.waitForTimeout(200);await dlg.getByLabel('Terrain weather').selectOption('fog');
 await dlg.getByRole('button',{name:'Orbit terrain right'}).click();
 const doc=await json();assert.equal(doc.weather,'fog');assert.ok(doc.swatches.includes('granite'));
 await dlg.getByLabel('Terrain draft JSON').fill(JSON.stringify({...doc,scope:'live-Chester'}));await dlg.getByRole('button',{name:'Validate terrain JSON'}).click();
 await dlg.getByText(/Invalid, nonlocal or oversized terrain draft/).waitFor();
 const dl=page.waitForEvent('download');await dlg.getByRole('button',{name:'Export terrain GLB'}).click();
 const bytes=await readFile(await (await dl).path());assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);
 const length=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.toString('utf8',20,20+length));
 assert.equal(gltf.meshes[0].primitives.length,2);assert.ok(gltf.materials.length>=2);
 await page.screenshot({path:out+'/terrain-lab-real-webgl.png'});
 await dlg.getByRole('button',{name:'Close terrain draft'}).click();await page.locator('#tgg-terrain-review-dialog').waitFor({state:'detached'});assert.equal(await page.locator('#tgg-terrain-review-dialog canvas').count(),0);
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
 assert.deepEqual(errors,[]);console.log('PASS actual Game Studio route, local WebGL terrain, template, coordinate and pointer sculpt, undo/redo, PBR paint, weather/light, scoped JSON and valid two-material GLB, no save changes');
}finally{await browser.close();}
