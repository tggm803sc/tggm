import test from 'node:test';
import assert from 'node:assert/strict';
import { mountMenu } from '../src/world/ui/menu.js';
import { installDom } from './fixtures/headless-dom.js';
import { LOST_HEIR_CHAPTERS, LOST_HEIR_SAVE_KEY, advanceLostHeir, normalizeLostHeir,
  readLostHeir, writeLostHeir } from '../src/world/story/lost-heir.js';

test('four exact §10 chapter titles and their interactive actions complete in order',()=>{
  assert.deepEqual(LOST_HEIR_CHAPTERS.map(c=>c.title),['The Prophecy','The Years of Silence','The Broken Letter','The King’s Grief']);
  let state=advanceLostHeir(null,{kind:'start'}).state;
  for(const [i,chapter] of LOST_HEIR_CHAPTERS.entries()){
    assert.equal(state.index,i);
    assert.equal(advanceLostHeir(state,{kind:'next'}).ok,false);
    assert.equal(advanceLostHeir(state,{kind:'choose',id:chapter.choices[0].id}).ok,false);
    for(const clue of [...chapter.clues].reverse())
      state=advanceLostHeir(state,{kind:'inspect',id:clue.id}).state;
    const chosen=chapter.choices[i%2];
    state=advanceLostHeir(state,{kind:'choose',id:chosen.id}).state;
    assert.equal(state.steps.at(-1).choice,chosen.id);
    assert.equal(advanceLostHeir(state,{kind:'choose',id:chapter.choices[(i+1)%2].id}).ok,false);
    state=advanceLostHeir(state,{kind:'next'}).state;
  }
  assert.equal(state.complete,true);
  assert.equal(advanceLostHeir(state,{kind:'next'}).ok,false);
  assert.match(LOST_HEIR_CHAPTERS.at(-1).choices[1].outcome,/mystery remains open/i);
});

test('checkpoint reads/writes never enumerate or alter career, Mystic, or missing keys',()=>{
  const initial={'tgg-world:saves:v1':'career-bytes\n','tgg-world:mystic:progress':'separate-mystic'};
  const map=new Map(Object.entries(initial));
  const calls=[];
  const storage={getItem:key=>{calls.push(['read',key]);return map.get(key)??null;},
    setItem:(key,value)=>{calls.push(['write',key]);map.set(key,value);}};
  assert.deepEqual(readLostHeir(storage),{ok:true,state:null});
  const state=advanceLostHeir(null,{kind:'start'}).state;
  const inspected=advanceLostHeir(state,{kind:'inspect',id:'cradle'}).state;
  assert.equal(writeLostHeir(inspected,storage).ok,true);
  assert.deepEqual(readLostHeir(storage).state,inspected);
  assert.deepEqual(calls,[['read',LOST_HEIR_SAVE_KEY],['write',LOST_HEIR_SAVE_KEY],['read',LOST_HEIR_SAVE_KEY]]);
  for(const [key,value] of Object.entries(initial))assert.equal(map.get(key),value);
});

test('corrupted, forged, and unwritable checkpoints fail closed',()=>{
  const state=advanceLostHeir(null,{kind:'start'}).state;
  assert.equal(normalizeLostHeir({...state,complete:true}),null);
  assert.equal(normalizeLostHeir({...state,index:3,steps:[{clues:[],choice:null}]}),null);
  assert.equal(normalizeLostHeir({...state,steps:[{clues:[],choice:'warning'}]}),null);
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
  assert.equal(readLostHeir(blocked).ok,false);
  assert.equal(writeLostHeir(state,blocked).ok,false);
  assert.equal(readLostHeir({getItem:()=>'{bad-json'}).ok,false);
  assert.ok(advanceLostHeir(state,{kind:'inspect',id:'window'}).ok,'play is possible without storage');
});

test('optional mainstream menu entry remains enabled even without Jordan',()=>{
  const dom=installDom();
  try{
    const host=document.createElement('div');
    mountMenu(host,{save:null,onLostHeir:()=>{}});
    const item=host.querySelectorAll('button').find(btn=>btn.getAttribute('aria-label')==='The Lost Heir Bonus Episode');
    assert.ok(item);
    assert.equal(item.getAttribute('aria-disabled'),'false');
  }finally{dom.restore();}
});
