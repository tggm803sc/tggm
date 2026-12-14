import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {checkGlb} from '../src/world/builder/gltf.js';

// Run against an isolated Vite dev server; enter the same Builder overlay as
// Avatar Studio without needing a career save. No provider or live delivery.
const url=process.argv[2]||'http://127.0.0.1:4299/world.html';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.evaluate(async()=>{
  const {openWorldBuilder}=await import('/src/world/ui/world-builder.js');
  openWorldBuilder({storage:null});
 });
 const builder=page.getByRole('dialog',{name:'TGG 3D World Builder'});
 await builder.getByRole('tab',{name:/workshop/i}).tap();
 await builder.getByLabel('Street prop',{exact:true}).selectOption('bollard');
 await builder.getByLabel('Street finish',{exact:true}).selectOption('civic-green');
 await builder.getByRole('button',{name:'Bake street prop preview'}).tap();
 await builder.getByText(/Bollard — Civic green is ready to review/).waitFor();
 await builder.getByRole('tab',{name:/export/i}).tap();
 const pending=page.waitForEvent('download');
 await builder.getByRole('button',{name:'Export GLB',exact:true}).tap();
 const download=await pending;
 assert.match(download.suggestedFilename(),/bollard.*civic-green.*\.glb/);
 const raw=await readFile(await download.path());
 const report=checkGlb(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 assert.ok(report.ok,report.errors?.join('; '));
 assert.equal(report.counts.meshes,1);
 console.log('PASS: Workshop → street prop → named, valid single-mesh local GLB.');
} finally { await browser.close(); }
