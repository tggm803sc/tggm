import assert from 'node:assert/strict';
import test from 'node:test';
import { collectKeys, moveInStep, setupStudio, signLease } from '../src/world/life/apartments.js';
import { apartmentSoundCue, playApartmentSound } from '../src/world/life/apartment-sound.js';
import { createAudio } from '../src/world/game/audio.js';

function fixture(sound=true) {
  const fresh={profile:{cash:0},settings:{sound},world:{day:1,hour:22,entry:{mode:'new-life',stage:'family-home'}}};
  const leased=signLease(fresh,{unitId:'2b',firstKey:true,at:10}).save;
  return {fresh,leased,keyed:collectKeys(leased,20).save};
}

test('the physical box and studio achievements get different one-time cues', () => {
  const {keyed}=fixture();
  const boxed=moveInStep(keyed,'boxes',30);
  const studio=setupStudio(boxed.save,40);
  const calls=[];
  const audio={cue:(...args)=>calls.push(args)};
  const frozen=structuredClone(studio.save);
  assert.equal(playApartmentSound(audio,keyed,boxed,'boxes'),true);
  assert.equal(playApartmentSound(audio,boxed.save,studio,'studio'),true);
  assert.deepEqual(calls,[['apartment-box',{gain:0.7}],['apartment-studio-ready',{gain:0.55}]]);
  assert.deepEqual(studio.save,frozen);
  assert.equal(studio.save.profile.cash,keyed.profile.cash);
});

test('locked, repeated, out-of-scope and continued careers never replay a cue', () => {
  const {leased,keyed}=fixture();
  const deny=moveInStep(leased,'boxes',30);
  const first=moveInStep(keyed,'boxes',40);
  const continued=JSON.parse(JSON.stringify(first.save));
  for(const result of [deny,moveInStep(continued,'boxes',90),{ok:true,save:continued}]) {
    assert.equal(apartmentSoundCue(continued,result,'boxes'),null);
  }
  assert.equal(apartmentSoundCue(leased,deny,'boxes'),null);
  assert.equal(apartmentSoundCue(keyed,first,'rain'),null);
  assert.equal(apartmentSoundCue(keyed,first,'studio'),null);
});

test('the player mute setting and a failing audio sink cannot modify the save', () => {
  const muted=fixture(false).keyed;
  const allowed=fixture().keyed;
  const done=moveInStep(allowed,'boxes',40);
  const frozen=structuredClone(done.save);
  const cannotPlay={cue(){throw new Error('Audio device unavailable');}};
  assert.equal(apartmentSoundCue(muted,moveInStep(muted,'boxes',40),'boxes'),null);
  assert.equal(playApartmentSound(cannotPlay,allowed,done,'boxes'),false);
  assert.deepEqual(done.save,frozen);
});

test('procedural cues use the existing WebAudio master and create no voice nodes when muted', () => {
  let contexts=0,starts=0;
  const param = () => ({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node = () => ({gain:param(),frequency:param(),connect(other){return other;},start(){starts++;},stop(){}});
  const context = () => {
    contexts++;
    return {state:'running',currentTime:1,sampleRate:8000,destination:{},createGain:node,createOscillator:node,
      createBufferSource:node,createBiquadFilter:node,createBuffer(_,n){ return { getChannelData:()=>new Float32Array(n) }; }};
  };
  const audio=createAudio({enabled:false,createContext:context});
  audio.cue('apartment-box');
  assert.equal(contexts,0);
  audio.setMuted(false);
  audio.cue('apartment-box');
  audio.cue('apartment-studio-ready');
  assert.equal(contexts,1);
  assert.equal(starts,4);
  audio.setMuted(true);
  audio.cue('apartment-studio-ready');
  assert.equal(starts,4);
});
