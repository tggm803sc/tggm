import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';
import { createServer } from 'vite';

const vite=await createServer({server:{host:'127.0.0.1',port:0,strictPort:true}});
await vite.listen();
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({...devices['Pixel 7']});
 page.setDefaultTimeout(45_000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/builder-api/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.addInitScript(()=>localStorage.setItem('tgg-world:saves:v1','unchanged-jordan-career'));
 await page.goto(new URL('builder.html#furniture-image-maker',vite.resolvedUrls.local[0]).href);
 await page.evaluate(()=>{window.deskStorage=JSON.stringify(Object.entries(localStorage).sort());});
 await page.getByRole('button',{name:'Open Jordan bedroom Mobile Low test'}).click();
 const room=page.getByRole('region',{name:'Disposable Jordan bedroom Mobile Low test'});
 await room.getByText(/The original Jordan bedroom is open in Mobile Low/).waitFor();
 const canvas=page.getByLabel('Chester bedroom disposable Mobile Low viewport');
 await page.getByRole('button',{name:'Place test desk'}).click();
 await room.getByText(/doorway and near approach remain clear/).waitFor();
 await page.getByRole('button',{name:'Measure before and after'}).click();
 const output=page.getByLabel('Mobile Low matched frame receipt');
 await output.waitFor({timeout:75_000});
 const receipt=JSON.parse(await output.inputValue());
 assert.equal(receipt.result,'matched','matched before and after resolution, profile and camera path');
 assert.equal(receipt.profile,'mobile-low');
 assert.equal(receipt.baseline.samples,48);assert.equal(receipt.withDesk.samples,48);
 assert.equal(receipt.route.ok,true);assert.equal(receipt.route.originalFurnitureRetained,true);
 assert.equal(receipt.route.baselineBlock,null);assert.equal(receipt.route.deskPathBlock,null);assert.equal(receipt.route.approachBlock,null);
 assert.equal(receipt.reachM??receipt.route.reachM,.6);
 assert.equal(receipt.desk.width,1.05);assert.equal(receipt.desk.depth,.50);assert.equal(receipt.desk.height,.74);
 assert.equal(receipt.desk.triangles,72);
 assert.ok(receipt.baseline.p50Ms>0&&receipt.withDesk.p95Ms>0);
 assert.ok(receipt.delta.p50Draws>=0&&receipt.delta.p50Draws<=1,'the desk shares one material and adds at most one median draw');
 assert.ok(receipt.delta.p50Triangles>=0&&receipt.delta.p50Triangles<=72,'generated desk has a bounded geometry delta');
 assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),await page.evaluate(()=>window.deskStorage));
 assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'unchanged-jordan-career');
 await mkdir('model-evidence',{recursive:true});
 await canvas.screenshot({path:'model-evidence/jordan-bedroom-generated-desk-mobile-low.png'});
 await writeFile('model-evidence/jordan-bedroom-mobile-low-frame-receipt.json',JSON.stringify({...receipt,
  evidence:{browser:'Chromium Pixel 7 emulation',gpu:'SwiftShader software WebGL',physicalAndroid:false}},null,2));
 assert.deepEqual(errors,[]);
 console.log('PASS: actual Chester scene, original furniture retained, doorway and usable desk approach unchanged; mobile evidence',JSON.stringify(receipt));
}finally{await browser.close();await vite.close();}
