import assert from 'node:assert/strict';
import {chromium} from 'playwright';

import {fixture} from './fixtures/studio-local-glb.mjs';

const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try{
 const page=await browser.newPage();
 let remoteRequests=0;page.on('request',r=>{if(r.url().includes('example.invalid'))remoteRequests++;});
 await page.goto(process.argv[2]??'http://127.0.0.1:4173/game-studio/');
 const room=page.locator('[data-local-model-preview]');
 const input=room.locator('input[type=file]');
 const status=room.getByRole('status');
 await input.setInputFiles({name:'triangle.glb',mimeType:'model/gltf-binary',buffer:fixture()});
 await room.getByText('Model preview ready.',{exact:false}).waitFor();
 assert.equal(await room.locator('canvas').count(),1);
 await room.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 await room.getByRole('button',{name:'Place on preview floor'}).click();
 assert.match(await status.textContent(),/Model placed on the disposable preview floor/);
 await input.setInputFiles({name:'external.glb',mimeType:'model/gltf-binary',buffer:fixture({remote:true})});
 await room.getByText('Only local, unextended GLB models are supported.').waitFor();
 assert.equal(remoteRequests,0);
 await room.getByRole('button',{name:'Clear preview room'}).click();
 assert.equal(await status.textContent(),'Preview room cleared.');
 console.log('PASS: local GLB preview, rotation, placement, external resource rejection, and clear.');
}finally{await browser.close();}
