/** Real world.html New Life → Advanced Editor → local Human Sculpt GLB exchange. */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { inspectHumanGLB } from '../src/world/avatar/human-glb.js';

const url=new URL(process.argv[2]), out=process.argv[3];
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const ctx=await browser.newContext({viewport:{width:1040,height:720},deviceScaleFactor:.8,
    serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(), errors=[];
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(/THREE.WebGLProgram|shader error/.test(msg.text()))errors.push(msg.text());});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ?r.continue():r.abort());
  await page.addInitScript(()=>localStorage.setItem('human-studio-ordinary-save-sentinel','unchanged'));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).click();
  await page.getByRole('button',{name:'Advanced editor',exact:true}).click();
  const studio=page.getByRole('dialog',{name:'Avatar creator',exact:true});
  await studio.getByRole('button',{name:'Human Sculpt',exact:true}).click();
  await studio.getByRole('slider',{name:'Jaw width',exact:true}).fill('1.17');
  await studio.locator('[data-category=body]').click();
  await studio.getByRole('slider',{name:'Height',exact:true}).fill('1.1');
  await studio.getByRole('button',{name:'Face detail',exact:true}).click();
  await studio.getByRole('button',{name:'Front view',exact:true}).click();
  await studio.locator('canvas').screenshot({path:out+'/portrait.png',animations:'allow',timeout:45000});
  const downloadPromise=page.waitForEvent('download');
  await studio.getByRole('button',{name:'Export avatar GLB',exact:true}).click();
  const download=await Promise.race([
    downloadPromise,
    studio.getByRole('status').filter({hasText:/exceeds|could not|only|invalid|requires|extension/i}).waitFor({timeout:25000})
      .then(async()=>{throw new Error(await studio.locator('.w-human-exchange-status').textContent());}),
  ]);
  assert.equal(download.suggestedFilename(),'tgg-avatar.glb');
  const model=out+'/tgg-avatar.glb';
  await download.saveAs(model);
  const bytes=await readFile(model);
  const {look,triangles}=inspectHumanGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  assert.equal(look.faceRig.jawWidth,1.17);assert.equal(look.heightScale,1.1);
  assert.ok(triangles>1000);
  await studio.getByRole('slider',{name:'Height',exact:true}).fill('1.02');
  await studio.locator('input[type=file]').setInputFiles(model);
  await studio.getByText('Editable TGG sculpt restored. No career data changed.',{exact:true}).waitFor();
  await studio.locator('[data-category=body]').click();
  assert.equal(await studio.getByRole('slider',{name:'Height',exact:true}).inputValue(),'1.1');
  assert.equal(await studio.getByRole('button',{name:'Save look',exact:true}).isDisabled(),true);
  const other=Buffer.from(bytes), generator=other.indexOf('TGG Human Studio');
  assert.ok(generator>=0);other.write('OTHER LAB AVATAR',generator);
  await studio.locator('input[type=file]').setInputFiles({name:'external.glb',mimeType:'model/gltf-binary',buffer:other});
  await studio.getByText('External GLB preview only. Not imported into your career.',{exact:true}).waitFor();
  assert.equal(await studio.getByRole('button',{name:'Save look',exact:true}).isDisabled(),true);
  await studio.getByRole('button',{name:'Return to my avatar',exact:true}).click();
  await studio.locator('input[type=file]').setInputFiles({name:'broken.glb',mimeType:'model/gltf-binary',buffer:Buffer.alloc(60)});
  await studio.getByText('Not a valid version 2 GLB.',{exact:true}).waitFor();
  await studio.getByRole('button',{name:'Back to playable look',exact:true}).click();
  assert.equal(await studio.getByRole('button',{name:'Save look',exact:true}).isEnabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('human-studio-ordinary-save-sentinel')),'unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS real world.html creator sculpt, render, GLB download/import, malformed file rejection and playable rig guard.',{triangles,bytes:bytes.length});
}finally{await browser.close();}
