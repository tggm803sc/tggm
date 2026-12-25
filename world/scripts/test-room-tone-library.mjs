import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server:{host:'127.0.0.1',port:0,strictPort:true} });
try {
  await server.listen();
  const browser = await chromium.launch({ args:['--no-sandbox','--disable-webgl'] });
  try {
    const origin = server.resolvedUrls.local[0];
    const page = await browser.newPage({ ...devices['Pixel 7'], acceptDownloads:true });
    page.setDefaultTimeout(8000);
    const external = [], errors = [];
    page.on('pageerror',(e)=>errors.push(e.message));
    page.on('request',(r)=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))external.push(r.url());});
    await page.addInitScript(() => {
      localStorage.setItem('tgg-world:saves:v1','disposable-career');
      window.__toneContexts=[];
      const Native=window.AudioContext;
      window.AudioContext=class InstrumentedContext extends Native {
        constructor(...args) { super(...args); window.__toneContexts.push(this); }
      };
      const nativeConnect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(destination,...args) {
        if (window.__toneContexts.includes(this.context) && destination===this.context.destination) {
          const analyser=this.context.createAnalyser();
          nativeConnect.call(this,analyser);
          this.context.__toneAnalyser=analyser;
        }
        return nativeConnect.call(this,destination,...args);
      };
    });
    await page.goto(new URL('game-studio/index.html#room-tone-library',origin).href);
    const panel=page.locator('#room-tone-library');
    const mute=panel.getByLabel('Mute preview',{exact:true});
    const play=panel.getByRole('button',{name:'Audition tone',exact:true});
    assert.equal(await play.isDisabled(), true);
    assert.equal(await mute.isChecked(), true);
    assert.equal(await page.evaluate(()=>window.__toneContexts.length),0);
    await panel.getByLabel('Room tone',{exact:true}).selectOption('studio');
    await panel.getByLabel('Weather layer',{exact:true}).selectOption('rain');
    await mute.uncheck();
    assert.equal(await page.evaluate(()=>window.__toneContexts.length),0);
    await play.click();
    await page.waitForFunction(() => {
      const c=window.__toneContexts[0];
      if (c?.state!=='running'||!c.__toneAnalyser) return false;
      const samples=new Float32Array(c.__toneAnalyser.fftSize);
      c.__toneAnalyser.getFloatTimeDomainData(samples);
      return samples.some((sample)=>Math.abs(sample)>0.0005);
    });
    await mute.check();
    await page.waitForFunction(() => window.__toneContexts[0].state==='closed');
    await mute.uncheck();
    assert.equal(await page.evaluate(()=>window.__toneContexts.length),1);
    const download=page.waitForEvent('download');
    await panel.getByRole('button',{name:'Download tone reference'}).click();
    const ref=await download;
    const doc=JSON.parse(await readFile(await ref.path(),'utf8'));
    assert.equal(ref.suggestedFilename(),'tgg-room-tone-studio-rain.json');
    assert.deepEqual([doc.profileId,doc.profileLabel,doc.effectiveRain,doc.containsAudio],['studio','Studio 808 control room',0.175,false]);
    await play.click();
    await panel.getByRole('button',{name:'Stop audition'}).click();
    await page.waitForFunction(() => window.__toneContexts[1].state==='closed');
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'disposable-career');
    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
    console.log('Game Production Supervisor: actual WebAudio master produced nonzero signal on Play only; Mute/Stop closed it; same Studio 808 rain reference and untouched save.');
  } finally { await browser.close(); }
} finally { await server.close(); }
