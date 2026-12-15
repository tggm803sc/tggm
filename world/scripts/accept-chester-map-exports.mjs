import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { join } from 'node:path';

const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:3000/real-city.html',{waitUntil:'networkidle'});
 const status=page.locator('#tgg-map-result');
 await status.getByText(/Original Chester block opened · 3 buildings/).waitFor();
 assert.ok(await page.locator('canvas').isVisible());
 await page.locator('#tgg-map-lot').selectOption('southwest');
 await page.locator('#tgg-map-building').selectOption('studio');
 await page.getByRole('button',{name:'Place / replace'}).click();
 await status.getByText(/4 buildings/).waitFor();
 async function file(button,name){
  const wait=page.waitForEvent('download');
  await page.getByRole('button',{name:button,exact:true}).click();
  const d=await wait;
  assert.equal(d.suggestedFilename(),name);
  return readFile(await d.path());
 }
 const png=await file('Render PNG','tgg-chester-render.png');
 assert.ok(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
 assert.equal(png.readUInt32BE(16),1366);
 assert.equal(png.readUInt32BE(20),900);
 assert.ok(png.length>10000,'PNG should contain scene content');
 const glb=await file('Export 3D model (.glb)','tgg-chester-model.glb');
 assert.equal(glb.toString('ascii',0,4),'glTF');
 assert.equal(glb.readUInt32LE(8),glb.length);
 const scene=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 const names=new Set(scene.nodes.map(x=>x.name));
 assert.equal(scene.meshes.length>=6,true);
 for(const n of ['building:northwest','building:northeast','building:southwest','building:southeast'])assert.ok(names.has(n),n);
 for(const id of ['northwest','northeast','southwest','southeast']){
  const building=scene.nodes.find(n=>n.name==='building:'+id);
  const panes=building.children?.map(i=>scene.nodes[i].name)??[];
  assert.ok(panes.includes('glazing:'+id),'Windows must be children of building:'+id);
 }
 assert.deepEqual(errors,[]);
 const evidence=process.env.TGG_EXPORT_EVIDENCE_DIR;
 if(evidence){
  await mkdir(evidence,{recursive:true});
  await Promise.all([writeFile(join(evidence,'tgg-chester-render.png'),png),writeFile(join(evidence,'tgg-chester-model.glb'),glb)]);
 }
 console.log('PASS: placed fourth original building, rendered PNG, and exported all four editable buildings in GLB.');
}finally{await browser.close();}
