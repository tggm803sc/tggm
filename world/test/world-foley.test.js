import test from 'node:test';
import assert from 'node:assert/strict';
import {createAudio} from '../src/world/game/audio.js';
import {
  createWorldFoley,FOLEY_KINDS,FOLEY_SAMPLE_RATE,FOLEY_VOICES,
  footstepKind,pickupMadeShot,renderWorldFoley,
} from '../src/world/game/world-foley.js';
import {createStreetballGame, stepStreetballGame} from '../src/world/streetball.js';

test('material and room metadata distinguish the four walking terrains',()=>{
  assert.equal(footstepKind({kind:'grass'}),'foot-grass');
  assert.equal(footstepKind({surface:{tag:'living-room-hardwood'}}),'foot-hardwood');
  assert.equal(footstepKind({tag:'continuous-home-floor'},{id:'kitchen'}),'foot-tile');
  assert.equal(footstepKind('sc9-road'),'foot-asphalt');
  assert.equal(footstepKind(null,'apartment-bathroom'),'foot-tile');
  assert.equal(footstepKind('unknown'),null);
});
test('gait is distance based, and falling, blocked movement or teleports stay silent',()=>{
  const runs=[];
  for(const fps of [30,60,120]){
    const seen=[], foley=createWorldFoley((kind,options)=>seen.push([kind,options]));
    const delta=1/fps;
    for(let i=0;i<4*fps;i++)foley.step({delta,speed:3.5,distance:3.5*delta,grounded:true,surface:'hardwood'});
    runs.push(seen.length);
    const previous=seen.length;
    for(let i=0;i<fps;i++)foley.step({delta,speed:3.5,distance:0,grounded:true,surface:'hardwood'});
    foley.step({delta,speed:3.5,distance:12,grounded:true,surface:'hardwood'});
    for(let i=0;i<fps;i++)foley.step({delta,speed:3.5,distance:3.5*delta,grounded:false,surface:'hardwood'});
    assert.equal(seen.length,previous);
    assert.ok(seen.every(([kind])=>kind==='foot-hardwood'));
    assert.ok(seen[0][1].pan*seen[1][1].pan<0);
  }
  assert.deepEqual(runs,[11,11,11]);
});
test('no stock release or held boost expiry triggers turbo; one charged throttle lift does',()=>{
  const events=[], foley=createWorldFoley(kind=>events.push(kind));
  const drive=(boosting,throttle,delta=.05,speed=19)=>foley.turbo({delta,boosting,throttle,speed});
  for(let i=0;i<8;i++)drive(false,.8);
  drive(false,0);
  assert.deepEqual(events,[]);
  for(let i=0;i<8;i++)drive(true,.9);
  for(let i=0;i<8;i++)drive(false,.9);
  drive(false,0);
  assert.deepEqual(events,[]);
  for(let i=0;i<6;i++)drive(true,.9);
  drive(false,0);
  for(let i=0;i<6;i++)drive(false,0);
  assert.deepEqual(events,['turbo-blowoff']);
});
test('interactive cues independently debounce using presentation time even when game is paused',()=>{
  let now=0;
  const events=[], foley=createWorldFoley((kind,options)=>events.push([kind,options]),{now:()=>now});
  foley.interaction('fridge-open',{id:'door'});
  foley.interaction('fridge-open',{id:'door'});
  foley.interaction('stove-sizzle',{id:'burner'});
  foley.interaction('basketball-swish',{id:'score1',pan:4});
  now=.2;
  foley.interaction('basketball-swish',{id:'score2',pan:-.22});
  foley.interaction('basketball-swish',{id:'score2'});
  foley.interaction('unknown');
  now=.38;
  foley.interaction('stove-sizzle',{id:'burner2'});
  assert.deepEqual(events.map(([k])=>k),['fridge-open','stove-sizzle','basketball-swish','basketball-swish']);
  assert.equal(events[2][1].pan,1);
  assert.equal(events[3][1].pan,-.22);
});
test('court emits on a real score transition and never on missed shots, redraw, or rewind',()=>{
  const game=createStreetballGame({courtId:'chester',mode:'1v1',seed:12});
  const shot={kind:'shot',shooterId:'jordan',team:'home',from:{x:0,z:7},to:{x:0,z:12.7},duration:.12,remaining:.001,points:2,corner:false,made:true};
  const scored=stepStreetballGame({...game,flight:shot},{},.016);
  assert.equal(scored.score.home,2);
  assert.deepEqual(pickupMadeShot(game.score,scored.score,'chester'),{team:'home',points:2,pan:.22,id:'chester:2:0'});
  const missed=stepStreetballGame({...game,flight:{...shot,made:false}},{},.016);
  assert.equal(pickupMadeShot(game.score,missed.score,'chester'),null);
  assert.equal(pickupMadeShot(scored.score,scored.score,'chester'),null);
  assert.equal(pickupMadeShot(scored.score,game.score,'chester'),null);
});
test('foley PCM is repeatable, bounded, distinct, and clickless at both ends',()=>{
  const fingerprints=new Set();
  for(const kind of FOLEY_KINDS){
    const output=renderWorldFoley(kind);
    const duplicate=renderWorldFoley(kind);
    assert.deepEqual(duplicate,output);
    assert.equal(output.sampleRate,FOLEY_SAMPLE_RATE);
    assert.ok(output.samples.length<=FOLEY_SAMPLE_RATE);
    assert.equal(Math.abs(output.samples[0]),0);
    assert.equal(Math.abs(output.samples.at(-1)),0);
    const peak=output.samples.reduce((max,x)=>Math.max(max,Math.abs(x)),0);
    assert.ok(peak>.03&&peak<1,kind);
    const another=renderWorldFoley(kind,{variation:1});
    assert.notDeepEqual(another.samples,output.samples);
    const signature=Array.from(output.samples.slice(374,389)).map(x=>x.toFixed(4)).join(',');
    fingerprints.add(signature);
  }
  assert.equal(fingerprints.size,FOLEY_KINDS.length);
});
test('live audio shares per-kind buffers, caps voices, and cleans them on mute',()=>{
  let created=0;
  const playing=new Set();
  const plain=()=>{
    const value={
      connect:target=>target,
      disconnect(){},
      gain:{value:0},
      pan:{value:0},
    };
    return value;
  };
  const ctx={
    state:'running',destination:plain(),createGain:plain,createStereoPanner:plain,
    createBuffer(_channels,size){created++; const samples=new Float32Array(size); return {getChannelData:()=>samples};},
    createBufferSource(){
      const source={...plain(),start(){playing.add(source);},stop(){playing.delete(source);source.onended?.();}};
      return source;
    },
    close(){},
  };
  const audio=createAudio({createContext:()=>ctx});
  for(let i=0;i<30;i++)audio.cue('foot-grass',{variation:i%2});
  assert.equal(created,2);
  assert.equal(playing.size,FOLEY_VOICES);
  audio.setMuted(true);
  assert.equal(playing.size,0);
  audio.cue('stove-sizzle');
  assert.equal(created,2);
  audio.setMuted(false);
  audio.cue('fridge-open',{gain:0});
  assert.equal(created,2);
  audio.dispose();
});
