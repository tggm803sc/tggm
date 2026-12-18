import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, SAVE_KEY, writeSave, loadSave } from '../src/world/save.js';
import { createAudio } from '../src/world/game/audio.js';
import { defaultPattern, reviewPattern } from '../src/world/game/sequencer.js';
import { CHESTER_PRACTICE_MIXES, keepChesterRehearsal, readChesterRehearsal } from '../src/world/life/chester-rehearsal.js';

const seed=()=>createCareerSave({profile:{id:'private-rehearsal',name:'Jordan',cash:149,careerId:'producer'}}).save;
const audition=(edits={})=>({auditioned:true,title:'Record Store Loop',bpm:92,pattern:defaultPattern(),mixId:'warm-keys',...edits});

test('uses a private life slice, awards one local plaque, and preserves all ordinary career and release data',()=>{
  const save=seed();
  assert.equal(readChesterRehearsal(save).first,null);
  const a=keepChesterRehearsal(save,audition(),{at:125});
  assert(a.ok&&a.earned);
  assert.equal(a.save.profile,save.profile);
  assert.equal(a.save.progress,save.progress);
  assert.equal(a.save.releases,save.releases);
  assert.equal(a.save.world.life.producer,save.world.life?.producer??null);
  assert.deepEqual(readChesterRehearsal(a.save).last,a.take);
  const same=keepChesterRehearsal(a.save,audition({title:'Renamed only'}),{at:150});
  assert(same.ok&&same.already);
  assert.equal(same.save,a.save);
  const b=keepChesterRehearsal(a.save,audition({mixId:'balanced'}),{at:155});
  assert(b.ok&&!b.earned);
  assert.equal(readChesterRehearsal(b.save).takes.length,2);
  assert.equal(readChesterRehearsal(b.save).first,125);
});

test('reload preserves exact pattern, no autoplay intent, and idempotent scope; no unsupported attachments',()=>{
  const p=audition({blob:'untrusted',source:'external',title:'II'});
  p.pattern.melody[1]=true;
  const outcome=keepChesterRehearsal(seed(),p,{at:100});
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  assert(writeSave(outcome.save,storage).ok);
  assert.ok(store.has(SAVE_KEY));
  const restored=loadSave('slot-1',storage).save;
  const take=readChesterRehearsal(restored).last;
  assert.deepEqual(take.pattern,p.pattern);
  assert.equal(take.mixId,'warm-keys');
  assert.equal(take.blob,undefined);
  assert.equal(take.source,undefined);
  assert.equal(take.auditioned,undefined);
  assert.equal(keepChesterRehearsal(restored,p).save,restored);
});

test('practice rejects an incomplete audition or mono-lane edit without debiting or creating a release',()=>{
  const save=seed();
  for(const payload of [audition({auditioned:false}),audition({mixId:'real-track'}),audition({bpm:120}),audition({pattern:{kick:[true]}})]){
    const x=keepChesterRehearsal(save,payload);
    assert(!x.ok);assert.equal(x.save,save);
  }
  const mono=audition();
  mono.pattern.chord.fill(false);mono.pattern.melody.fill(false);mono.pattern.bass.fill(false);
  assert.equal(keepChesterRehearsal(save,mono).save,save);
  assert(CHESTER_PRACTICE_MIXES.every(mix=>Object.values(mix.gain).every(gain=>gain>0&&gain<=1)));
  assert.deepEqual(reviewPattern(defaultPattern(),92),reviewPattern(defaultPattern(),92));
});

test('actual procedural audio gain changes with mix without allocating muted or zero-level playback',()=>{
  const played=[];
  const gain=()=>({setValueAtTime(value){played.push(value);},exponentialRampToValueAtTime(){}});
  let created=0;
  const osc=()=>({
    frequency:gain(),connect(next){return next;},start(){},stop(){},
  });
  const createContext=()=>{
    created++;return {state:'running',currentTime:3,destination:{},
      createGain:()=>({gain:gain(),connect(next){return next;}}),
      createOscillator:osc,createBiquadFilter:()=>({frequency:{value:0},connect(next){return next;}})};
  };
  const a=createAudio({createContext});
  a.step('kick',0,0,0);
  createAudio({enabled:false,createContext}).step('kick',0,0,.4);
  assert.equal(created,0);
  a.step('kick',0,0,CHESTER_PRACTICE_MIXES[1].gain.kick);
  a.step('kick',0,0,CHESTER_PRACTICE_MIXES[2].gain.kick);
  assert.equal(created,1);
  const volumes=played.filter(value=>value<1);
  assert.deepEqual(volumes,[.9*.68,.9*.43]);
});
