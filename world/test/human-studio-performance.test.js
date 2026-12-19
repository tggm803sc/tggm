import test from 'node:test';
import assert from 'node:assert/strict';
import { generateHumanPopulation, POPULATION_REGIONS, populationLimit } from '../src/world/human-studio/population.js';
import { validateAvatarConfig } from '../src/world/avatar-config.js';
import { DRIP_CATALOG } from '../src/world/avatar/drip.js';
import { sampleMouthSignal, smoothMouthCues, QUIET_MOUTH } from '../src/world/human-studio/mouth-cues.js';
import { createHumanPerformanceAudio, isLocalPerformanceAudio } from '../src/world/human-studio/performance-audio.js';
import { HUMAN_MOTIONS, humanPoseSample, applyHumanPerformanceFrame } from '../src/world/human-studio/pose-preview.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { disposeGroup } from '../src/world/game/meshes.js';

test('population is reproducible, grows by prefix, uses legal varied rigs, and caps Mobile Low',()=>{
  const seed='Original 803',args={seed,region:'chester',count:32};
  const full=generateHumanPopulation(args);
  assert.deepEqual(full,generateHumanPopulation(args));
  assert.deepEqual(full.slice(0,12),generateHumanPopulation({...args,mobile:true}));
  assert.equal(populationLimit(true),12);
  assert.equal(generateHumanPopulation({...args,count:9999}).length,32);
  assert.equal(generateHumanPopulation({...args,count:-1}).length,1);
  assert.equal(new Set(full.map(row=>row.avatar.skin)).size>=7,true);
  assert.equal(new Set(full.map(row=>row.avatar.castOutfit)).size,4);
  assert.equal(new Set(full.map(row=>row.avatar.drip.hair)).size>=6,true);
  assert.equal(new Set(full.map(row=>row.id)).size,full.length);
  assert.notDeepEqual(full,generateHumanPopulation({...args,seed:'other seed'}));
  for(const {avatar,region} of full){
    assert.equal(validateAvatarConfig(avatar).ok,true);
    assert.equal(region,'chester');
    for(const [slot,id] of Object.entries(avatar.drip))assert.ok(DRIP_CATALOG[slot].some(item=>item.id===id));
  }
});
test('Carolina regions change clothes, not face or skin variation, and do not mutate the same seed',()=>{
  const matches=POPULATION_REGIONS.map(({id})=>generateHumanPopulation({seed:'shared',region:id,count:8}));
  const body=({avatar})=>[avatar.skin,avatar.bodyType,avatar.faceRig,avatar.drip.hair,avatar.castOutfit];
  assert.deepEqual(matches[0].map(body),matches[1].map(body));
  assert.deepEqual(matches[1].map(body),matches[2].map(body));
  assert.notDeepEqual(matches[0].map(({avatar})=>avatar.drip.top),matches[1].map(({avatar})=>avatar.drip.top));
});
test('silence closes the jaw, level and tone give different bounded shapes, and transitions are smooth',()=>{
  const silent=new Uint8Array(1024).fill(128),low=new Uint8Array(512),high=new Uint8Array(512);
  low.fill(180,4,18);high.fill(215,30,65);
  assert.deepEqual(sampleMouthSignal(silent,low),QUIET_MOUTH);
  const tone=Uint8Array.from(silent,(_,i)=>Math.round(128+55*Math.sin(i/13)));
  const a=sampleMouthSignal(tone,low),b=sampleMouthSignal(tone,high);
  assert.ok(a.open>0&&a.open<=.55);
  assert.ok(a.round>b.round&&b.spread>a.spread);
  let next=smoothMouthCues(QUIET_MOUTH,a,.033);
  assert.ok(next.open>0&&next.open<a.open);
  for(let i=0;i<25;i++)next=smoothMouthCues(next,QUIET_MOUTH,.05);
  assert.deepEqual(next,QUIET_MOUTH);
});
test('four advertised pose choices move an actual procedural avatar and honor reduced motion',()=>{
  assert.deepEqual(HUMAN_MOTIONS.map(clip=>clip.id),['rap','dj','basketball','sparring']);
  const avatar=buildStudioCharacter(generateHumanPopulation({count:1})[0].avatar,{detail:'mobile'});
  try{
    const rig=avatar.userData.rig,cues={open:.42,round:.4,spread:.1,level:.6};
    for(const {id} of HUMAN_MOTIONS){
      const sample=time=>{
        assert.equal(applyHumanPerformanceFrame(avatar,{pose:id,mouth:cues,time,delta:.05}),true);
        return rig.arms[0].rotation.x;
      };
      assert.notEqual(sample(.19),sample(.84),id);
      assert.equal(applyHumanPerformanceFrame(avatar,{pose:id,time:12,reducedMotion:true}),true);
      const still=rig.arms[0].rotation.x;
      applyHumanPerformanceFrame(avatar,{pose:id,time:20,reducedMotion:true});
      assert.equal(rig.arms[0].rotation.x,still);
    }
    assert.ok(rig.studio.face.jawPivot.rotation.x>0);
    const a=humanPoseSample('basketball',2.5);
    assert.ok(a.aim>0&&a.knee.every(Number.isFinite));
    assert.equal(applyHumanPerformanceFrame({userData:{}},{pose:'dj',mouth:cues}),false);
  }finally{disposeGroup(avatar);}
});

function fakeBrowser(){
  const counts={opened:0,closed:0,mic:0,stopped:0,played:0,paused:0,urls:0,revoked:0};
  const frames=new Map();let next=0,permission=null,lastMedia=null,fft=null;
  class Node {
    connect() {}
    disconnect() {}
  }
  class FakeContext {
    constructor(){counts.opened++;this.state='suspended';this.sampleRate=48000;this.destination={};}
    async resume(){this.state='running';}
    async close(){if(this.state!=='closed'){this.state='closed';counts.closed++;}}
    createAnalyser(){
      return Object.setPrototypeOf({
        get fftSize(){return fft;},set fftSize(value){fft=value;},
        get frequencyBinCount(){return fft/2;},
        getByteTimeDomainData(out){for(let i=0;i<out.length;i++)out[i]=128+42*Math.sin(i/8);},
        getByteFrequencyData(out){out.fill(170);},
      },Node.prototype);
    }
    createGain(){return Object.assign(new Node(),{gain:{value:1}});}
    createMediaElementSource(){return new Node();}
    createMediaStreamSource(){return new Node();}
  }
  class FakeMedia extends EventTarget {
    constructor(){super();lastMedia=this;}
    async play(){counts.played++;}
    load(){}
    pause(){counts.paused++;}
    removeAttribute(){}
  }
  const grant=()=>{
    const track=Object.assign(new EventTarget(),{stop(){counts.stopped++;}});
    return {getTracks:()=>[track],getAudioTracks:()=>[track]};
  };
  const browser={
    Audio:FakeMedia,AudioContext:FakeContext,isSecureContext:true,
    URL:{createObjectURL(){counts.urls++;return 'blob:synthetic';},revokeObjectURL(){counts.revoked++;}},
    navigator:{mediaDevices:{getUserMedia(spec){
      assert.deepEqual(spec,{audio:true,video:false});counts.mic++;
      return new Promise((res,rej)=>{permission={res,rej};});
    }}},
    requestAnimationFrame(fn){frames.set(++next,fn);return next;},
    cancelAnimationFrame(id){frames.delete(id);},
  };
  return {browser,counts,grant,permission:()=>permission,fft:()=>fft,media:()=>lastMedia,
    frame(time){for(const [id,fn] of [...frames]){frames.delete(id);fn(time);}},pending:()=>frames.size};
}

test('mic is requested only explicitly, uses a mobile-sized graph, and stop clears all streams and frames',async()=>{
  const f=fakeBrowser(), cues=[], statuses=[];
  const audio=createHumanPerformanceAudio({browser:f.browser,mobile:true,
    onMouth:value=>cues.push(value),onStatus:value=>statuses.push(value.status)});
  assert.equal(f.counts.mic,0);
  const waiting=audio.startMicrophone();
  assert.equal(f.counts.mic,1);
  f.permission().res(f.grant());
  assert.equal(await waiting,true);
  assert.equal(f.fft(),512);
  f.frame(40);f.frame(60);
  assert.equal(cues.length,1);
  assert.ok(cues[0].open>0);
  assert.equal(statuses.at(-1),'mic');
  audio.stop();
  assert.equal(f.counts.stopped,1);
  assert.equal(f.counts.closed,1);
  assert.equal(f.pending(),0);
  assert.deepEqual(cues.at(-1),QUIET_MOUTH);
  audio.dispose();
  assert.equal(f.counts.stopped,1);
});
test('a permission result arriving after disposal stops immediately, without scheduling frames',async()=>{
  const f=fakeBrowser(),audio=createHumanPerformanceAudio({browser:f.browser});
  const permission=audio.startMicrophone();audio.dispose();
  f.permission().res(f.grant());
  assert.equal(await permission,false);
  assert.equal(f.counts.stopped,1);
  assert.equal(f.counts.closed,1);
  assert.equal(f.pending(),0);
});
test('denied microphone tears down; track playback owns an ephemeral URL and releases on ended',async()=>{
  const f=fakeBrowser(),changes=[],audio=createHumanPerformanceAudio({browser:f.browser,onStatus:value=>changes.push(value)});
  const denied=audio.startMicrophone();
  f.permission().rej(Object.assign(new Error('denied'),{name:'NotAllowedError'}));
  assert.equal(await denied,false);
  assert.equal(changes.at(-1).status,'error');
  assert.equal(f.counts.closed,1);
  assert.equal(await audio.startFile({size:129*1024*1024,type:'audio/mpeg'}),false);
  assert.equal(isLocalPerformanceAudio({size:1,name:'invalid.exe'}),false);
  assert.equal(await audio.startFile({size:100,type:'audio/wav',name:'Sine.wav'}),true);
  assert.equal(f.counts.urls,1);
  assert.equal(f.counts.played,1);
  f.media().dispatchEvent(new Event('ended'));
  assert.equal(f.counts.revoked,1);
  assert.equal(f.counts.closed,2);
  assert.equal(f.counts.paused,1);
  assert.equal(f.pending(),0);
  audio.dispose();
});

test('an invalid replacement cannot conceal an active mic under an error state',async()=>{
  const f=fakeBrowser(),changes=[],audio=createHumanPerformanceAudio({browser:f.browser,onStatus:value=>changes.push(value.status)});
  const waiting=audio.startMicrophone();f.permission().res(f.grant());
  assert.equal(await waiting,true);
  assert.equal(await audio.startFile({size:128,name:'bad.exe'}),false);
  assert.equal(f.counts.stopped,1);
  assert.equal(audio.source(),null);
  assert.equal(changes.at(-1),'error');
  audio.dispose();
});
