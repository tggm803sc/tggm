import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const fixture=new URL(process.argv[2]||'http://127.0.0.1:4260/scripts/fixtures/human-performance.html');
assert.equal(fixture.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(fixture.hostname),'Use only the isolated loopback build.');

function syntheticWave(){
  const hz=16000,n=hz*8;
  const bytes=Buffer.alloc(44+n*2);
  bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(hz,24);bytes.writeUInt32LE(hz*2,28);
  bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++){
    const freq=Math.floor(i/(hz*.3))%2===0?270:2300;
    bytes.writeInt16LE(Math.round(11600*Math.sin(i*freq*Math.PI*2/hz)),44+i*2);
  }
  return bytes;
}
const browser=await chromium.launch({headless:true,executablePath:process.env.TGG_CHROMIUM,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const result={};
try{
  for(const [mode,viewport] of [['portrait',{width:393,height:800}],['desktop',{width:1280,height:720}]]){
    const context=await browser.newContext({viewport,deviceScaleFactor:.8,serviceWorkers:'block'});
    await context.grantPermissions(['microphone'],{origin:fixture.origin});
    await context.route('**/*',route=>{
      const origin=new URL(route.request().url()).origin;
      return origin===fixture.origin||origin==='null'?route.continue():route.abort('blockedbyclient');
    });
    await context.addInitScript(()=>{
      const seen={requests:0,streams:[],urls:[],revoked:[]};window.__audioSeen=seen;
      const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async constraints=>{
        seen.requests++;
        if(constraints.video!==false||constraints.audio!==true)throw Error('Unexpected capture constraints.');
        const stream=await original(constraints);
        seen.streams.push(stream);return stream;
      };
      const create=URL.createObjectURL.bind(URL), remove=URL.revokeObjectURL.bind(URL);
      URL.createObjectURL=file=>{const url=create(file);seen.urls.push(url);return url;};
      URL.revokeObjectURL=url=>{seen.revoked.push(url);return remove(url);};
      if(window.MediaRecorder)window.MediaRecorder=function(){throw new Error('No recording allowed.');};
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{if(msg.type()==='error'&&/THREE|WebGL/.test(msg.text()))errors.push(msg.text());});
    await page.goto(fixture.href);
    await page.waitForFunction(()=>window.__humanFixture?.state().frames>2);
    const panel=page.locator('[data-human-performance]');
    const population=panel.locator('select[name="human-population-character"]');
    const rows=()=>population.locator('option').allTextContents();
    const baseline=await rows();
    await page.getByRole('button',{name:'Generate seeded group'}).click();
    assert.deepEqual(await rows(),baseline);
    const nextRegion=mode==='portrait'?'rock-hill':'charlotte';
    const nextLabel=mode==='portrait'?'Rock Hill':'Charlotte';
    await panel.getByRole('combobox',{name:'Region',exact:true}).selectOption(nextRegion);
    await page.getByRole('button',{name:'Generate seeded group'}).click();
    assert.ok((await rows()).every(label=>label.startsWith(nextLabel+' extra')));
    await page.getByRole('button',{name:'Preview generated character'}).click();
    await page.waitForFunction(region=>window.__humanFixture.state().entry.region===region,nextRegion);
    console.log(mode+': reproducible roster, rendered '+nextLabel+' selection');
    const motion=panel.getByRole('combobox',{name:'Motion',exact:true});
    for(const pose of ['rap','dj','basketball','sparring']){
      await motion.selectOption(pose);
      await page.waitForFunction(value=>window.__humanFixture.state().pose===value,pose);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    if(mode==='portrait'){
      assert.equal(await page.evaluate(()=>window.__audioSeen.requests),0);
      await panel.locator('input[type=file]').setInputFiles({name:'generated-only.wav',mimeType:'audio/wav',buffer:syntheticWave()});
      assert.equal(await page.evaluate(()=>window.__audioSeen.urls.length),0,'Selecting alone cannot start playback.');
      await panel.getByRole('button',{name:'Play local track'}).click();
      await page.waitForFunction(()=>document.querySelector('[data-human-audio-state]').dataset.humanAudioState==='file');
      await page.waitForFunction(()=>window.__humanFixture.state().jaw>.025&&window.__humanFixture.state().history.length>2);
      const evidence=await page.evaluate(()=>window.__humanFixture.state().history);
      assert.ok(evidence.every(sample=>sample.open<=.55&&sample.level<=1));
      assert.equal(await page.evaluate(()=>window.__audioSeen.requests),0);
      console.log('portrait: generated WAV produces bounded live jaw movement without requesting mic');
      await panel.getByRole('button',{name:'Stop audio'}).click();
      await page.waitForFunction(()=>window.__audioSeen.revoked.length===1&&window.__humanFixture.state().mouth.level===0);
      await panel.getByRole('button',{name:'Enable microphone preview'}).click();
      await page.waitForFunction(()=>document.querySelector('[data-human-audio-state]').dataset.humanAudioState==='mic');
      assert.equal(await page.evaluate(()=>window.__audioSeen.requests),1);
      assert.equal(await page.evaluate(()=>window.__audioSeen.streams[0].getAudioTracks()[0].readyState),'live');
      if(process.env.TGG_HUMAN_PROOF)await page.screenshot({path:process.env.TGG_HUMAN_PROOF,timeout:20000});
      await panel.getByRole('button',{name:'Stop audio'}).click();
      await page.waitForFunction(()=>window.__audioSeen.streams[0].getAudioTracks()[0].readyState==='ended');
      console.log('portrait: explicit fake permission and Stop released the microphone track');
      // A second explicit grant followed by host disposal, not just Stop.
      await panel.getByRole('button',{name:'Enable microphone preview'}).click();
      await page.waitForFunction(()=>window.__audioSeen.streams.length===2);
      await page.evaluate(()=>window.__humanFixture.dispose());
      await page.waitForFunction(()=>!document.querySelector('[data-human-performance]')&&
        window.__audioSeen.streams.every(stream=>stream.getAudioTracks().every(track=>track.readyState==='ended')));
    }
    assert.deepEqual(errors,[]);
    result[mode]={generated:baseline.length,changedRegion:true,poseOptions:4,noHorizontalOverflow:true,
      localTrackAndFakeMic:mode==='portrait',closedStreamOnStopAndDisposal:mode==='portrait',errors};
    await context.close();
  }
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
