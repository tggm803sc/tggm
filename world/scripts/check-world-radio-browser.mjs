/** Real Web Audio output + touch controls. Run against the loopback Vite server. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:42197').origin;
assert.equal(new URL(origin).hostname,'127.0.0.1','Use an isolated local build');
const browser = await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const portrait = process.argv[3] !== 'desktop';
  const context = await browser.newContext({
    viewport:portrait?{width:390,height:844}:{width:960,height:650},
    hasTouch:portrait,isMobile:portrait,serviceWorkers:'block',
  });
  await context.route('**/*',route=>{
    const url = new URL(route.request().url());
    return url.origin===origin || ['blob:','data:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route(origin+'/world-radio-fixture',r=>r.fulfill({
    contentType:'text/html',body:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body></html>',
  }));
  await page.goto(origin+'/world-radio-fixture');
  await page.evaluate(async ()=>{
    await import('/src/world/world.css');
    const {createWorldRadio} = await import('/src/world/game/world-radio.js');
    await import('/src/world/game/world-radio.css');
    const {openWorldRadio} = await import('/src/world/game/world-radio-ui.js');
    window.clickedContexts=0;
    const save={ world:{music:{tracks:[{id:'qa-mix',title:'Chester Night Test',status:'released',release:{day:2}}]},
      midnightRivals:{results:[{id:'qa-win',rivalId:'noir',outcome:'won',at:10}]}, streetball:{wins:2,games:3}} };
    const createContext = () => {
      const audio=new AudioContext();
      const analyzer=audio.createAnalyser();
      analyzer.fftSize=1024;
      analyzer.connect(audio.destination);
      window.meter=()=>{
        const wave=new Float32Array(analyzer.fftSize);
        analyzer.getFloatTimeDomainData(wave);
        return Math.sqrt(wave.reduce((sum,value)=>sum+value*value,0)/wave.length);
      };
      window.clickedContexts++;
      return new Proxy(audio,{get(target,key){
        if(key==='destination')return analyzer;
        const value=Reflect.get(target,key,target);
        return typeof value==='function'?value.bind(target):value;
      }});
    };
    window.radio=createWorldRadio({getSave:()=>save,createContext});
    window.radio.setMix({zone:'car'});
    window.radioPanel=()=>openWorldRadio({radio:window.radio});
    window.radioPanel();
  });
  const panel=page.getByRole('dialog',{name:'World Radio'});
  const press=node=>portrait?node.tap():node.click();
  assert.equal(await page.evaluate(()=>window.clickedContexts),0);
  await press(panel.getByRole('button',{name:'Listen live'}));
  await page.waitForFunction(()=>window.radio.snapshot().audioState==='running' && window.meter()>0.001);
  for (const id of ['808-velvet','i77-bass','cordell-talk']) {
    const station=panel.locator(`[data-world-station="${id}"]`);
    await press(station);
    assert.equal(await station.getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>window.meter()>0.001);
  }
  assert.match(await panel.locator('.w-world-radio-caption').textContent(),/Chester Night Test/);
  const baseline=await page.evaluate(()=>window.radio.snapshot());
  await press(panel.getByRole('button',{name:'Close World Radio'}));
  await panel.waitFor({state:'detached'});
  for (const zone of ['house','court']) {
    const played=await page.evaluate(zone=>{window.radio.setMix({zone}); return window.radio.snapshot()},zone);
    assert.equal(played.id,'cordell-talk'); assert.equal(played.segment,baseline.segment);
    assert.equal(played.zone,zone); assert.ok(played.elapsed>=baseline.elapsed);
  }
  await page.evaluate(()=>window.radio.setMix({zone:'outside'}));
  await page.waitForFunction(()=>window.meter()<.0005);
  const silence = await page.evaluate(()=>window.radio.snapshot());
  assert.equal(silence.listening,true); assert.equal(silence.audible,false);
  assert.equal(await page.evaluate(()=>window.clickedContexts),1);
  await page.evaluate(()=>window.radioPanel());
  await press(panel.getByRole('button',{name:'Mute radio'}));
  assert.equal(await page.evaluate(()=>window.radio.snapshot().listening),false);
  if (process.env.TGG_WORLD_RADIO_PNG) await page.screenshot({path:process.env.TGG_WORLD_RADIO_PNG});
  await page.evaluate(()=>window.radio.destroy());
  assert.deepEqual(errors,[]);
  console.log((portrait?'Portrait touch':'Desktop')+': four original programs, real Web Audio gain, one playback context across three speakers, mute, and verified local news passed.');
} finally {
  await browser.close();
}
