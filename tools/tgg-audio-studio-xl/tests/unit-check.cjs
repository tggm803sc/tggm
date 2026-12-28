const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const checks=[];function check(n,fn){fn();checks.push({name:n,result:'PASS'});console.log('PASS',n)}
const html=fs.readFileSync(path.join(__dirname,'../app/index.html'),'utf8');
const src=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const sandbox={console,Math,ArrayBuffer,DataView,Float32Array,Uint8Array,URL,Blob,btoa,atob,document:{getElementById:()=>null}};
vm.createContext(sandbox);new vm.Script(src);new vm.Script(src.split("document.querySelectorAll('[data-bank]').forEach(b=>b.onclick=")[0]).runInContext(sandbox);
const run=code=>vm.runInContext(code,sandbox);
const buffer={length:8,numberOfChannels:1,sampleRate:8,duration:1,getChannelData(){return Float32Array.from([0,.5,-.5,1,-1,.25,-.25,0])}};
sandbox.buffer=buffer;
check('Full inline JavaScript parses',()=>assert.ok(src.length>10000));
check('Track defaults and actual waveform peaks',()=>{run("tracks=[makeTrack('Test',buffer)]");assert.equal(run('tracks[0].peaks.length'),1400);assert.equal(run('Math.max(...tracks[0].peaks)'),1);assert.equal(run('tracks[0].volume'),-6)});
check('Offset contributes to session duration',()=>{run('tracks[0].start=2');assert.equal(run('duration()'),3)});
check('dB to linear gain conversion',()=>assert.ok(Math.abs(run('dbGain(-6)')-.501187)<.00001));
check('Solo and mute dispatch',()=>{run("tracks.push(makeTrack('Other',buffer));tracks[1].solo=true");assert.equal(run('audible(tracks[0])'),false);assert.equal(run('audible(tracks[1])'),true);run('tracks[1].mute=true');assert.equal(run('audible(tracks[1])'),false)});
check('WAV RIFF header and PCM data',()=>{const b=Buffer.from(run('wav(buffer)'));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt16LE(34),16);assert.equal(b.readUInt32LE(24),8);assert.equal(b.readInt16LE(50),32767);assert.equal(b.readInt16LE(52),-32768)});
check('Project audio Base64 round trip',()=>{assert.deepEqual(Buffer.from(run('fromBase64(toBase64(wav(buffer)))')),Buffer.from(run('wav(buffer)')))});
check('MIDI fader and pan mapping',()=>{run("render=()=>{};syncAudio=()=>{};midiMessage({data:[0xb0,16,127]});midiMessage({data:[0xb0,24,0]});midiMessage({data:[0xb0,32,127]})");assert.equal(run('tracks[0].volume'),6);assert.equal(run('tracks[0].pan'),-1);assert.equal(run('masterDb'),6)});
check('MIDI mute press/release and solo mapping',()=>{run("midiMessage({data:[0xb0,40,127]});midiMessage({data:[0xb0,40,0]});midiMessage({data:[0xb0,48,127]})");assert.equal(run('tracks[0].mute'),true);assert.equal(run('tracks[0].solo'),true)});
check('24-track MIDI selected-bank and fixed XL mapping',()=>{run("tracks=Array.from({length:24},(_,i)=>makeTrack('Track '+i,buffer));bank=2;midiMode='banked';midiMessage({data:[0xb0,23,127]});midiMode='xl';midiMessage({data:[0xb1,16,0]});midiMessage({data:[0xb2,24,127]})");assert.equal(run('tracks[23].volume'),6);assert.equal(run('tracks[8].volume'),-60);assert.equal(run('tracks[16].pan'),1);assert.equal(run('tracks[0].volume'),-6);run("bank=0;midiMode='banked'")});
check('Audio graph topology and initial values (mock Web Audio nodes)',()=>{run(`class MockNode{constructor(){for(const k of ['frequency','Q','gain','threshold','knee','ratio','attack','release','pan'])this[k]={value:0,setTargetAtTime(v){this.value=v}};this.links=[]}connect(n){this.links.push(n);return n}}
const mockContext={createGain:()=>new MockNode(),createDynamicsCompressor:()=>new MockNode(),createAnalyser:()=>new MockNode(),createBufferSource:()=>new MockNode(),createBiquadFilter:()=>new MockNode(),createStereoPanner:()=>new MockNode()};
const dest=new MockNode(), m=createMaster(mockContext,dest,true);tracks[0].mute=false;tracks[0].solo=true;const graph=chain(mockContext,tracks[0],m.input,true)`);assert.equal(run('graph.source.links[0]===graph.low'),true);assert.equal(run('graph.gain.links[0]===graph.meter'),true);assert.equal(run('graph.meter.links[0]===m.input'),true);assert.equal(run('m.comp.links[0]===m.meter'),true);assert.equal(run('m.meter.links[0]===dest'),true);assert.equal(run('graph.low.type'),'lowshelf')});
check('Auto mix deterministic level calculation',()=>{run("status=()=>{};autoMix()");assert.equal(run('masterDb'),-6);assert.ok(run('tracks[0].volume<=0&&tracks[0].volume>=-60'))});
check('Manifest and service worker syntax',()=>{let m=JSON.parse(fs.readFileSync(path.join(__dirname,'../app/manifest.webmanifest')));assert.equal(m.display,'standalone');new vm.Script(fs.readFileSync(path.join(__dirname,'../app/sw.js'),'utf8'))});
const r={status:'PASS',checks,note:'Node VM code-level and mock graph checks only; actual audio rendering, UI, microphone, MIDI hardware and browser test remain unverified.'};
fs.writeFileSync(path.join(__dirname,'unit-receipt.json'),JSON.stringify(r,null,2));
