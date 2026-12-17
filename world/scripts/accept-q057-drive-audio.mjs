/** Test-only taps in a disposable Web Audio graph. No live game or mic/capture. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const [url,out]=process.argv.slice(2);
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/);
assert.ok(out);
await mkdir(out,{recursive:true});
const origin=new URL(url).origin;
const fixture=JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json',import.meta.url),'utf8'));
const w=fixture.slots[0].world;
Object.assign(w.position,{sceneId:'scene-airport',mode:'foot',player:{x:5.15,y:0,z:1.6,heading:0},vehicle:{id:'compact-sedan',x:7,z:1,heading:0},seatId:null});
Object.assign(w.entry,{mode:'free-roam',stage:'arrived'});delete w.entry.starterGaragePending;
fixture.slots[0].settings.sound=true;
fixture.slots[0].settings.weatherFx=false;
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:640,height:420},serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tgg-world:saves:v1',value:JSON.stringify(fixture)}]}]}});
page.setDefaultTimeout(85000);
const err=[];
const samples={};
let injected=0;
const patch=`
  // Pull only a zero-output QA tap alongside a normal mix connection.
  // Never alter the application's gain or destination.
  const qaBranches={};
  const qaTaps=[];
  let qaDoorCount=0;
  const qaTap=(name,source)=>{
    const points=[];
    const branch={points,max:0,total:0};
    qaBranches[name]=branch;
    const meter=ctx.createScriptProcessor(1024,1,1);
    const silent=ctx.createGain();
    silent.gain.value=0;
    source.connect(meter);
    meter.connect(silent);
    silent.connect(ctx.destination);
    qaTaps.push([meter,silent]);
    meter.onaudioprocess=e=>{
      const pcm=e.inputBuffer.getChannelData(0);let sq=0;
      for(const n of pcm) sq+=n*n;
      const rms=Math.sqrt(sq/pcm.length);
      branch.total++;
      branch.max=Math.max(branch.max,rms);
      points.push({t:ctx.currentTime,rms});
      if(points.length>64)points.shift();
    };
  };
  window.__TGG_Q057_PCM__=()=>({
    audio:vehicleAudioSnapshot(),
    branches:Object.fromEntries(Object.entries(qaBranches).map(([id,b])=>[id,{
      total:b.total,max:b.max,
      recent:b.points.slice(-10).reduce((n,x)=>Math.max(n,x.rms),0)
    }]))
  });
`;
const marks=[
  ['  const AMBIENCE_MARK=0;',patch],
  ['    source.connect(filter).connect(gain).connect(master);\n    source.start();\n  }',
   `    source.connect(filter).connect(gain).connect(master);
    if(frequency===260 && duration===0.25)qaTap('door-'+qaDoorCount++,gain);
    source.start();
  }`],
  ['    engine = { osc, sub, gain, filter };','    engine = { osc, sub, gain, filter };\n    qaTap(\'engine\',gain);'],
  ['    tyreSource.connect(tyreFilter).connect(tyreGain).connect(master);','    tyreSource.connect(tyreFilter).connect(tyreGain).connect(master);\n    qaTap(\'tyre\',tyreGain);'],
];
try {
  await page.route('**/*',async route=>{
    const request=new URL(route.request().url());
    if(request.origin!==origin)return route.abort();
    if(request.pathname!=='/src/world/game/audio.js')return route.continue();
    const original=await route.fetch();
    let body=await original.text();
    const marker='  let latestVehicleAudio = null;';
    assert.equal(body.split(marker).length,2);
    body=body.replace(marker,marker+'\n  const AMBIENCE_MARK=0;');
    for(const [find,put] of marks){
      assert.equal(body.split(find).length,2,'one test-only Web Audio probe location');
      body=body.replace(find,put);
    }
    injected++;
    return route.fulfill({response:original,body});
  });
  page.on('pageerror',e=>{err.push(e.message);console.log('Q057_ERROR',e.message);});
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:85000});
  const snap=name=>page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {drive:s.debugDriveState(),player:s.debugPose().player,doors:s.debugDoors(),scene:s.debugState.sceneId,
      type:s.debugVehicle().id,prompt:document.querySelector('.w-prompt-label')?.textContent,pcm:window.__TGG_Q057_PCM__()};
  }).then(async state=>{
    samples[name]=state;
    console.log('Q057_AUDIO',name,JSON.stringify(state));
    await writeFile(join(out,'browser-receipt.json'),JSON.stringify({injected,err,samples},null,2));
    return state;
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue\b/i}).first().click();
  await wait(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-airport');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyDisplayProfile('mobile-low',{silent:true});
    s.debugTeleport(5.15,1.6,0);
  });
  await wait(()=>window.__TGG_Q057_PCM__?.().audio.context==='running');
  await snap('before');
  await wait(()=>/get in/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await page.keyboard.press('e',{delay:150});
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await snap('entered');
  await wait(()=>window.__TGG_Q057_PCM__().branches['door-0']?.max>.002 &&
    window.__TGG_Q057_PCM__().branches.engine?.total>20);
  const idle=await snap('idle');
  await page.keyboard.down('w');
  let driving;
  try {
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed>6 &&
      window.__TGG_Q057_PCM__().audio.engine.frequency>58);
    driving=await snap('driving');
  }finally{await page.keyboard.up('w');}
  await page.keyboard.down('Space');
  try {await wait(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.04);}
  finally {await page.keyboard.up('Space');}
  await snap('stopped');
  await wait(()=>/get out/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  await page.keyboard.press('e',{delay:150});
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot' &&
    window.__TGG_Q057_PCM__().branches['door-1']?.max>.002);
  const exited=await snap('exited');
  assert.equal(injected,1);assert.deepEqual(err,[]);
  assert.ok(driving.drive.z>idle.drive.z+1);
  assert.ok(driving.pcm.audio.engine.frequency>idle.pcm.audio.engine.frequency+8,'actual oscillator pitch rises with normal driving');
  assert.ok(idle.pcm.branches.engine.recent>0.004,'idle generates PCM');
  assert.ok(driving.pcm.branches.engine.recent>idle.pcm.branches.engine.recent*1.1,'engine gets louder under ordinary throttle');
  assert.ok(idle.pcm.branches['door-0'].max>.002 && exited.pcm.branches['door-1'].max>.002,'real entry and exit audibly drive separate door samples');
  for(const st of Object.values(samples)){
    assert.equal(st.scene,'scene-airport');
    assert.ok(!st.pcm.branches.tyre && !st.pcm.audio.descriptors && !st.pcm.audio.tyre,'known gap: tyre/surface graph not driven by the current gameplay path');
  }
  console.log('PASS_Q057_ENGINE_AND_DOOR_REAL_PCM_TYRE_SURFACE_OPEN');
} finally {await browser.close();}
