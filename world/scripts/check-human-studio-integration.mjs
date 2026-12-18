/** Local combined rehearsal. Synthetic texture and tone only; no live save/media. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const url=new URL(process.argv[2]), dir=process.argv[3];
assert.equal(url.origin,'http://127.0.0.1:'+url.port);
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:1240,height:800},deviceScaleFactor:.75,reducedMotion:'reduce',serviceWorkers:'block'});
  const captured=[], errors=[], paths=[];
  await context.route('**/*',r=>{
    const req=new URL(r.request().url());
    if(req.origin===url.origin||req.protocol==='blob:'||req.protocol==='data:')return r.continue();
    paths.push(req.origin);return r.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/THREE.WebGLProgram|shader error/.test(m.text()))errors.push(m.text());});
  page.on('download',entry=>captured.push(entry));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).click();
  await page.getByRole('button',{name:'Advanced editor',exact:true}).click();
  const studio=page.getByRole('dialog',{name:'Avatar creator',exact:true});
  await studio.getByRole('button',{name:'Human Sculpt',exact:true}).click();
  const storageSnapshot=()=>page.evaluate(()=>[
    Object.fromEntries(Object.entries(localStorage).sort()),
    Object.fromEntries(Object.entries(sessionStorage).sort()),
  ]);
  const before=await storageSnapshot();
  const exportButton=studio.getByRole('button',{name:'Export avatar GLB',exact:true});
  await studio.getByRole('button',{name:'Photo & artwork',exact:true}).click();
  await studio.getByText('Local Photo Projection & Custom Drip',{exact:true}).click();
  const panel=studio.locator('.w-human-photo-tools');
  await panel.getByRole('checkbox').check();
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=180;c.height=200;
    const x=c.getContext('2d');x.fillStyle='#aa6249';x.fillRect(0,0,180,200);
    x.fillStyle='#302635';x.fillRect(38,80,29,16);x.fillRect(112,80,29,16);
    return c.toDataURL().split(',')[1];
  });
  const synthetic=Buffer.from(png,'base64');
  await panel.getByLabel('Front photo',{exact:true}).setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:synthetic});
  await panel.getByText('Image ready. Mark the requested landmarks.',{exact:true}).waitFor();
  for(const [x,y] of [[30,42],[70,42],[50,85],[55,62]]){
    await panel.getByLabel('Horizontal percentage').fill(String(x));await panel.getByLabel('Vertical percentage').fill(String(y));
    await panel.getByRole('button',{name:'Mark point',exact:true}).click();
  }
  await panel.getByRole('button',{name:'Project onto 3D head',exact:true}).click();
  await studio.getByText('Temporary stage preview only. Clear photo and artwork before saving or exporting.',{exact:true}).waitFor();
  assert.equal(await studio.locator('#studio-human-addons').getAttribute('data-face-applied'),'true');
  assert.equal(await exportButton.isDisabled(),true);
  assert.equal(captured.length,0);
  assert.equal(await panel.locator('canvas').isHidden(),true);
  await panel.getByRole('button',{name:'Clear face preview',exact:true}).click();
  assert.equal(await exportButton.isEnabled(),true);
  await panel.getByLabel('Artwork image',{exact:true}).setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:synthetic});
  await studio.getByText('Temporary stage preview only. Clear photo and artwork before saving or exporting.',{exact:true}).waitFor();
  assert.equal(await exportButton.isDisabled(),true);
  assert.equal(await studio.locator('#studio-human-addons').getAttribute('data-artwork-applied'),'true');
  await studio.getByRole('button',{name:'Population & performance',exact:true}).click();
  await panel.waitFor({state:'detached'});
  const performance=studio.locator('[data-human-performance]');
  await performance.getByRole('button',{name:'Preview generated character',exact:true}).click();
  assert.match(await studio.locator('.w-studio-status').textContent(),/temporary actor/);
  assert.equal(await exportButton.isDisabled(),true);
  await performance.locator('[name=human-performance-motion]').selectOption('basketball');
  await studio.locator('.w-studio-stage canvas').screenshot({path:dir+'/generated-actor.png',timeout:45000,animations:'allow'});
  const wav=Buffer.alloc(44+16000*2*2), data=wav.subarray(44);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);
  wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(data.length,40);
  for(let i=0;i<data.length/2;i++)data.writeInt16LE(Math.round(Math.sin(i/16000*320*Math.PI*2)*9000),i*2);
  await performance.locator('[name=human-performance-track]').setInputFiles({name:'synthetic.wav',mimeType:'audio/wav',buffer:wav});
  await performance.getByRole('button',{name:'Play local track',exact:true}).click();
  await page.waitForFunction(()=>Number(document.querySelector('meter[aria-label="Local audio activity"]')?.value)>.01);
  await studio.getByRole('button',{name:'Population & performance',exact:true}).click();
  await performance.waitFor({state:'detached'});
  assert.equal(await exportButton.isEnabled(),true);
  assert.equal(await studio.getByRole('button',{name:'Save look',exact:true}).isDisabled(),true);
  assert.deepEqual(await storageSnapshot(),before);
  assert.deepEqual(captured,[]);assert.deepEqual(errors,[]);assert.deepEqual(paths,[]);
  console.log('PASS real Avatar Maker shares the editable stage across private photo, artwork, seeded temporary actor, pose and audio; export guards on private/temporary data, controls restore.');
} finally { await browser.close(); }
