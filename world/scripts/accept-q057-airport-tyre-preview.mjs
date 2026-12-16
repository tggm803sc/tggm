/** Verify the isolated, opt-in rolling stem with native browser PCM. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
await mkdir(out,{recursive:true});
const origin=new URL(url).origin;
const source=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const evidence={};
const mark='      rollingTyre={source,filter,gain,surface,target:0};';
const observer=`
      // Observe real samples without changing the game's own destination.
      const monitor=ctx.createScriptProcessor(1024,1,1);
      const silent=ctx.createGain();
      silent.gain.value=0;
      gain.connect(monitor);
      monitor.connect(silent);
      silent.connect(ctx.destination);
      const record={frames:0,peak:0,tail:[]};
      qaRollSignals.push(record);
      monitor.onaudioprocess=e=>{
        const pcm=e.inputBuffer.getChannelData(0);
        const energy=Math.sqrt(pcm.reduce((sum,x)=>sum+x*x,0)/pcm.length);
        record.frames++;
        record.peak=Math.max(energy,record.peak);
        record.tail.push(energy);
        if(record.tail.length>12)record.tail.shift();
      };
`;
async function fixture({name,preview,profile}) {
  const save=structuredClone(source),slot=save.slots[0],w=slot.world;
  Object.assign(w.position,{sceneId:'scene-airport',mode:'foot',player:{x:5.15,y:0,z:1.6,heading:0},
    vehicle:{id:'compact-sedan',x:7,z:1,heading:0},seatId:null});
  Object.assign(w.entry,{mode:'free-roam',stage:'arrived'});delete w.entry.starterGaragePending;
  slot.settings.sound=true;slot.settings.weatherFx=false;
  const page=await browser.newPage({viewport:{width:640,height:420},serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(save)}]}]}});
  page.setDefaultTimeout(85000);
  await page.bringToFront();
  let taps=0;
  const errors=[];
  const samples={};
  evidence[name]=samples;
  await page.route('**/*',async route=>{
    const req=new URL(route.request().url());
    if(req.origin!==origin)return route.abort();
    if(req.pathname!=='/src/world/game/audio.js')return route.continue();
    const original=await route.fetch();let text=await original.text();
    const anchor='  let rollingBuffer = null;';
    assert.equal(text.split(anchor).length,2);
    assert.equal(text.split(mark).length,2);
    text=text.replace(anchor,anchor+`
  const qaRollSignals=[];
  window.__TGG_ROLL_QA__={
    state:()=>({audio:vehicleAudioSnapshot(),tap:qaRollSignals.map(r=>({
      frames:r.frames,peak:r.peak,recent:r.tail.length?Math.max(...r.tail):0
    })),master:master?.gain?.value??null}),
    mute:value=>setMutedForProbe(value)
  };
  function setMutedForProbe(value){ audioProbeApi.setMuted(value); }
`).replace(mark,mark+observer);
    // Only the test response exposes existing public settings actions.
    const api='  return {\n    unlock,\n    blip,';
    assert.equal(text.split(api).length,2);
    text=text.replace(api,'  const audioProbeApi={\n    unlock,\n    blip,');
    const tail='  };\n}';
    const at=text.lastIndexOf(tail);
    assert.ok(at>0);
    text=text.slice(0,at)+text.slice(at).replace(tail,'  };\n  return audioProbeApi;\n}');
    taps++;
    return route.fulfill({response:original,body:text});
  });
  page.on('pageerror',e=>{errors.push(e.message);console.log('ROLL_PAGE_ERROR',e.message);});
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:85000});
  const snap=async label=>{
    const state=await page.evaluate(()=>{
      const world=window.__TGG_WORLD__,s=world.session;
      return {drive:s.debugDriveState(),paused:world.hud.paused,profile:s.graphics().profile,
        scene:s.debugState.sceneId,type:s.debugVehicle().id,...window.__TGG_ROLL_QA__.state()};
    });
    samples[label]=state;
    console.log('ROLL_STATE',name,label,JSON.stringify(state));
    await writeFile(join(out,'browser-receipt.json'),JSON.stringify(evidence,null,2));
    return state;
  };
  function quiet(s, label) {
    assert.equal(s.audio.rollingTyre,null,label);
    assert.ok(s.tap.every(t=>t.recent<.00002),'no residual branch signal: '+label);
  }
  async function waitQuiet(){
    await wait(()=>{const s=window.__TGG_ROLL_QA__.state();return !s.audio.rollingTyre&&s.tap.every(t=>t.recent<.00002);});
  }
  async function brake(){
    await page.keyboard.down('Space');
    try{await wait(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.04);}
    finally{await page.keyboard.up('Space');}
  }
  async function roll(){
    await page.keyboard.down('w');
    try{await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>4 &&
      window.__TGG_ROLL_QA__.state().tap.at(-1)?.peak>.00015);}
    finally{await page.keyboard.up('w');}
  }
  try{
    await page.goto(url+(preview?'?tyre-audio-preview=1':''),{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue\b/i}).first().click();
    await wait(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-airport');
    await page.evaluate(profile=>{
      const s=window.__TGG_WORLD__.session;
      s.applyDisplayProfile(profile,{silent:true});
      s.debugTeleport(5.15,1.6,0);
    },profile);
    await wait(()=>/get in/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
    quiet(await snap('foot-before-entry'),'no foot rolling');
    await page.keyboard.press('e',{delay:150});
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
    const idle=await snap('idle');
    assert.equal(idle.profile,profile);
    quiet(idle,'parked car silent');
    if(preview&&profile==='pc-high'){
      await roll();
      const moving=await snap('asphalt');
      assert.equal(moving.audio.rollingTyre.surface,'asphalt');
      assert.equal(moving.audio.rollingTyre.cutoff,1000);
      assert.ok(moving.audio.rollingTyre.target>0&&moving.audio.rollingTyre.target<=.024);
      assert.ok(moving.tap.at(-1).peak>.00015);
      assert.equal(moving.master,.5);
      assert.equal(moving.audio.brake,null);
      assert.equal(moving.audio.descriptors,null);
      assert.ok(moving.audio.engine.frequency>50);
      await page.keyboard.press('Escape',{delay:120});
      await wait(()=>window.__TGG_WORLD__.hud.paused);
      await waitQuiet();
      quiet(await snap('paused-moving'),'pause suppresses rolling at retained speed');
      await page.keyboard.press('Escape',{delay:120});
      await wait(()=>!window.__TGG_WORLD__.hud.paused);
      await roll();
      await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
      await waitQuiet();
      quiet(await snap('simulated-focus-loss'),'focus loss drops rolling stem');
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await roll();
      await page.evaluate(()=>window.__TGG_ROLL_QA__.mute(true));
      await waitQuiet();
      const muted=await snap('muted');
      quiet(muted,'master muted and rolling stem removed');
      assert.equal(muted.master,0);
      await page.evaluate(()=>window.__TGG_ROLL_QA__.mute(false));
      await brake();
      await waitQuiet();
      quiet(await snap('stopped'),'stopped silent');
      // Stage on the adjacent real concrete apron; W below is ordinary input.
      await page.evaluate(()=>window.__TGG_WORLD__.session.debugDrive({x:11,z:1,heading:0}));
      await page.keyboard.down('w');
      try {await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>4);}
      finally{await page.keyboard.up('w');}
      quiet(await snap('concrete-holds'),'unsupported concrete is not guessed as asphalt');
      await brake();
      await page.keyboard.press('e',{delay:150});
      await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
      quiet(await snap('foot-after-exit'),'exit cleans up');
    }else{
      await page.keyboard.down('w');
      try {await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>4);}
      finally{await page.keyboard.up('w');}
      const moving=await snap('moving-no-preview');
      quiet(moving,'no experimental audio without both opt-in and PC High');
      assert.equal(moving.tap.length,0,'no nodes allocated');
    }
    assert.deepEqual(errors,[]);
    assert.equal(taps,1);
  }finally{await page.close();}
}
try{
  await fixture({name:'enabled-desktop',preview:true,profile:'pc-high'});
  await fixture({name:'default-desktop',preview:false,profile:'pc-high'});
  await fixture({name:'mobile-low-opt-in',preview:true,profile:'mobile-low'});
  console.log('PASS_Q057_BOUNDED_AIRPORT_ASPHALT_PCM_AND_QUIET_GATES');
}finally{await browser.close();}
