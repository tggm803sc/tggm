import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const browser=await chromium.launch({args:['--no-sandbox']});
try {
 const page=await browser.newPage({acceptDownloads:true});
 await page.goto(process.argv[2]||'http://127.0.0.1:4190/game-studio/index.html');
 await page.getByLabel('Width (m)').fill('0.72');
 await page.getByLabel('Height (m)').fill('1.70');
 await page.getByLabel('Separate freezer door').check();
 const [download]=await Promise.all([
   page.waitForEvent('download'),
   page.getByRole('button',{name:'Generate and download fridge GLB'}).click(),
 ]);
 assert.equal(download.suggestedFilename(),'tgg-fridge.glb');
 const data=await readFile(await download.path());
 assert.equal(data.toString('ascii',0,4),'glTF');
 assert.equal(data.readUInt32LE(4),2);
 const json=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)).trim());
 const model=json.nodes.find(n=>n.name==='tgg-generated-fridge');
 assert.equal(model.extras.generator,'tgg-asset-lab-v1');
 assert.deepEqual(model.extras.meters,{w:.72,d:.5,h:1.7});
 assert.ok(json.nodes.some(n=>n.name==='door-1'));
 console.log('PASS: browser generated an original dimensioned TGG fridge and downloaded a valid GLB.');
} finally {await browser.close();}
