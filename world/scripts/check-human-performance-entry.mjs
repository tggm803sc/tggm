/** Run after a local World production build. No real saves, media, or microphone. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url=new URL(process.argv[2]||'http://127.0.0.1:4261/world.html');
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const source=Buffer.alloc(44+16000*2*4),data=source.subarray(44);
source.write('RIFF',0);source.writeUInt32LE(source.length-8,4);source.write('WAVEfmt ',8);
source.writeUInt32LE(16,16);source.writeUInt16LE(1,20);source.writeUInt16LE(1,22);
source.writeUInt32LE(16000,24);source.writeUInt32LE(32000,28);
source.writeUInt16LE(2,32);source.writeUInt16LE(16,34);source.write('data',36);source.writeUInt32LE(data.length,40);
for(let i=0;i<data.length/2;i++)data.writeInt16LE(Math.round(Math.sin(i/16000*440*Math.PI*2)*9800),i*2);
const browser=await chromium.launch({headless:true,executablePath:process.env.TGG_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const context=await browser.newContext({viewport:{width:1240,height:800},deviceScaleFactor:.75,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],outbound=[],downloads=[];
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(target.origin===url.origin||target.protocol==='blob:'||target.protocol==='data:')return route.continue();
    outbound.push(target.origin);return route.abort('blockedbyclient');
  });
  await context.addInitScript(()=>{
    window.__tggPerfEntryQA={urls:[],released:[],micCalls:0};
    const evidence=window.__tggPerfEntryQA;
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=blob=>{
      const value=create(blob);
      if(blob.type==='audio/wav')evidence.urls.push(value);
      return value;
    };
    URL.revokeObjectURL=value=>{
      if(evidence.urls.includes(value))evidence.released.push(value);
      return revoke(value);
    };
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{
      evidence.micCalls++;throw new Error('This test never opens a real microphone.');
    };
  });
  const page=await context.newPage();
  page.setDefaultTimeout(48000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/THREE.WebGLProgram|shader error/.test(message.text()))errors.push(message.text());});
  page.on('download',download=>downloads.push(download));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).click();
  await page.getByRole('button',{name:'Advanced editor',exact:true}).click();
  const studio=page.getByRole('dialog',{name:'Avatar creator',exact:true});
  const entry=studio.getByRole('button',{name:'Population & performance',exact:true});
  assert.equal(await studio.locator('.w-human-performance-entry').isHidden(),true,
    'A licensed/default look must not claim editable performance control.');
  await studio.getByRole('button',{name:'Human Sculpt',exact:true}).click();
  const store=()=>page.evaluate(()=>[Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort()]);
  const before=await store();
  await entry.click();
  const panel=studio.locator('[data-human-performance]');
  await panel.waitFor({state:'visible'});
  const out=studio.getByRole('button',{name:'Export avatar GLB',exact:true});
  const save=studio.getByRole('button',{name:'Save look',exact:true});
  await panel.getByRole('combobox',{name:'Region',exact:true}).selectOption('charlotte');
  await panel.getByRole('button',{name:'Generate seeded group',exact:true}).click();
  await panel.getByRole('button',{name:'Preview generated character',exact:true}).click();
  await page.waitForFunction(()=>/Charlotte extra 01.*temporary actor/.test(document.querySelector('.w-studio-status')?.textContent||''));
  assert.equal(await out.isDisabled(),true);
  assert.equal(await save.isDisabled(),true);
  await panel.getByRole('combobox',{name:'Motion',exact:true}).selectOption('dj');
  await panel.getByText('Original TGG preview loop · game pose preview, not motion capture.',{exact:true}).waitFor();
  if(process.env.TGG_HUMAN_ENTRY_PROOF)await studio.locator('.w-studio-stage canvas').screenshot({
    path:process.env.TGG_HUMAN_ENTRY_PROOF,timeout:26000,animations:'allow',
  });
  const count=()=>page.evaluate(()=>({active:window.__tggPerfEntryQA.urls.length,
    released:window.__tggPerfEntryQA.released.length,micCalls:window.__tggPerfEntryQA.micCalls}));
  const wav=()=>panel.locator('input[type=file]').setInputFiles({name:'synthetic-only.wav',mimeType:'audio/wav',buffer:source});
  const play=async()=>{
    await panel.getByRole('button',{name:'Play local track',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-human-audio-state]')?.dataset.humanAudioState==='file'&&
      Number(document.querySelector('meter[aria-label="Local audio activity"]')?.value)>.015);
  };
  await wav();
  assert.deepEqual(await count(),{active:0,released:0,micCalls:0});
  await play();
  await panel.getByRole('button',{name:'Stop audio',exact:true}).click();
  await page.waitForFunction(()=>window.__tggPerfEntryQA.released.length===1);
  assert.deepEqual(await count(),{active:1,released:1,micCalls:0});
  await play();
  await entry.click();
  await panel.waitFor({state:'detached'});
  await page.waitForFunction(()=>window.__tggPerfEntryQA.released.length===2);
  assert.equal(await out.isEnabled(),true);
  assert.equal(await save.isDisabled(),true,'The opening route remains guarded by the core sculpt preview.');
  await entry.click();await panel.waitFor({state:'visible'});await wav();await play();
  await studio.getByRole('button',{name:'Close avatar creator',exact:true}).click();
  await studio.waitFor({state:'detached'});
  await page.waitForFunction(()=>window.__tggPerfEntryQA.released.length===3);
  assert.deepEqual(await count(),{active:3,released:3,micCalls:0});
  assert.deepEqual(await store(),before);
  assert.deepEqual(outbound,[]);assert.deepEqual(downloads,[]);assert.deepEqual(errors,[]);
  console.log('PASS Avatar Maker → Human Sculpt → seeded Charlotte actor → stage pose → synthetic local track. Stop, close panel and close editor each released their audio URL; no storage, upload, download, or mic activity.');
}finally{await browser.close();}
