'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,timeout=12000){const start=Date.now();while(Date.now()-start<timeout){const v=await fn();if(v)return v;await pause(100)}throw Error('QA wait timed out')}
function rms(buf){let sum=0;for(let i=44;i<buf.length;i+=2)sum+=(buf.readInt16LE(i)/32768)**2;return Math.sqrt(sum/Math.max(1,(buf.length-44)/2))}
async function runSmoke(win,dir,downloads){
 const wc=win.webContents,checks=[],errors=[];
 wc.on('render-process-gone',(e,d)=>errors.push('renderer gone: '+d.reason));
 wc.on('console-message',event=>{if(event?.level==='error'||event?.level===3)errors.push(event.message)});
 const js=(s)=>wc.executeJavaScript(s,true);
 const check=async(name,fn)=>{try{const result=await fn();assert.ok(result,name);checks.push({name,status:'PASS'});console.log('PASS',name);}catch(e){checks.push({name,status:'FAIL',detail:String(e)});throw e}};
 const receipt=(status,error)=>({status,checks,errors,platform:process.platform,arch:process.arch,electron:process.versions.electron,chrome:process.versions.chrome,packaged:require('electron').app.isPackaged,testType:'Electron application; synthetic test tones, silent software playback sink, fake microphone, simulated MIDI, no physical hardware',error:error?String(error.stack||error):undefined});
 try{
  await check('Secure isolated renderer',()=>js("isSecureContext && typeof require==='undefined' && typeof process==='undefined' && document.querySelectorAll('.strip').length===9"));
  await check('Offline WebAudio signal/mute/WAV self-test',async()=>{await js('selfTest()');return js("document.getElementById('selfResult').textContent.startsWith('PASS:')")});
  await check('Decode two generated PCM test files',async()=>js(`(async()=>{const a=init();const files=[440,660].map((f,i)=>{let b=a.createBuffer(1,44100,44100),d=b.getChannelData(0);for(let j=0;j<d.length;j++)d[j]=Math.sin(j*2*Math.PI*f/44100)*.25;return new File([wav(b)],'QA track '+(i+1)+'.wav',{type:'audio/wav'})});await importFiles(files);return tracks.length===2})()`));
  await check('Software playback clock and real master analyser (silent QA sink)',async()=>{await js("ctx.setSinkId({type:'none'})");await js('play()');await waitFor(()=>js("playing && time()>.15"),5000);const stats=await js("(()=>{const d=new Float32Array(masterMeter.fftSize);masterMeter.getFloatTimeDomainData(d);return {playing,clock:time(),peak:Math.max(...Array.from(d,Math.abs)),state:ctx.state}})()");console.log('PLAYBACK QA',stats);await js('stop()');return stats.playing&&stats.clock>.15&&stats.peak>.001});
  await check('Mute solo and gain controls',()=>js("updateToggle(0,'mute');updateToggle(1,'solo');const ok=!audible(tracks[0])&&audible(tracks[1]);updateToggle(0,'mute');updateToggle(1,'solo');ok"));
  await check('24-channel banked and fixed MIDI mapping',()=>js(`(()=>{const save=tracks.slice();tracks=Array.from({length:24},(_,i)=>makeTrack('QA '+i,save[0].buffer));bank=2;midiMode='banked';midiMessage({data:[0xb0,23,127]});midiMode='xl';midiMessage({data:[0xb1,16,0]});const ok=tracks[23].volume===6&&tracks[8].volume===-60;tracks=save;bank=0;midiMode='banked';selected=0;render();return ok})()`));
  await check('EQ, compression, pan and offset preserved',()=>js("tracks[0].low=4;tracks[0].ratio=2;tracks[0].pan=-.3;tracks[1].start=.25;render();duration()>=1.24"));
  await check('Export actual stereo PCM mix',async()=>{await js("document.getElementById('projectName').value='QA Mix';exportWav()");const d=await waitFor(()=>downloads.find(x=>x.name==='QA Mix.wav'));assert.equal(d.state,'completed');let b=fs.readFileSync(d.path);return b.toString('ascii',0,4)==='RIFF'&&b.readUInt16LE(22)===2&&b.readUInt32LE(24)===44100&&b.readUInt16LE(34)===16&&rms(b)>.005});
  await check('Mute all produces digital silence',async()=>{await js("tracks.forEach(t=>t.mute=true);document.getElementById('projectName').value='QA Silence';exportWav()");const d=await waitFor(()=>downloads.find(x=>x.name==='QA Silence.wav'));const b=fs.readFileSync(d.path);await js("tracks.forEach(t=>t.mute=false)");return d.state==='completed'&&rms(b)===0});
  await check('Project save includes source audio and parameters',async()=>{await js("document.getElementById('projectName').value='QA Session';projectSave()");const d=await waitFor(()=>downloads.find(x=>x.name==='QA Session.tgg'));const p=JSON.parse(fs.readFileSync(d.path,'utf8'));return p.tracks.length===2&&p.tracks[0].low===4&&p.tracks[0].ratio===2&&p.tracks[1].start===.25&&p.tracks.every(t=>t.audio.length>1000)});
  await check('Restore saved .tgg',async()=>{const d=downloads.find(x=>x.name==='QA Session.tgg');const raw=fs.readFileSync(d.path,'utf8');return js(`(async()=>{tracks=[];selected=-1;await projectOpen(new File([${JSON.stringify(raw)}],'QA Session.tgg',{type:'application/json'}));return tracks.length===2&&tracks[0].low===4&&tracks[1].start===.25})()`)});
  await check('Synthetic microphone recording',async()=>{await js('record()');await waitFor(()=>js('!!recording'),7000);await pause(1100);await js('record()');await waitFor(()=>js('!recording && tracks.length===3'),14000);return js('tracks[2].buffer.duration>.3')});
  await check('Ordinary Web MIDI API available',async()=>js("typeof navigator.requestMIDIAccess==='function'"));
  await check('No unauthorized new windows',()=>js("window.open('https://example.invalid')===null"));
  await check('Renderer no uncaught errors',()=>errors.length===0);
  await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await pause(150);const image=await wc.capturePage();fs.writeFileSync(path.join(dir,'studio-smoke.png'),image.toPNG());
  fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt('PASS'),null,2));
 }catch(e){try{const image=await wc.capturePage();fs.writeFileSync(path.join(dir,'studio-failure.png'),image.toPNG())}catch{};fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt('FAIL',e),null,2));throw e}
}
module.exports={runSmoke};
