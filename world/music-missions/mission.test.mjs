import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {KEY,newMission,transition,checkpoint,resume} from './mission.mjs';

const store=()=>{
  const m=new Map([['tgg-world:saves:v1','sentinel']]);
  return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
};
const play=(reply='Tell my story',cue='Turn',direction='Raw')=>
  [['enter'],['reply',reply],['cue',cue],['direction',direction],['save']].reduce((s,[type,value])=>transition(s,type,value),newMission());

test('both branches produce an exact Jordan session with the original artist credited',()=>{
  for(const [reply,cue,direction] of [['Tell my story','Turn','Raw'],['Let the work speak','Finale','Clean']]){
    assert.deepEqual(play(reply,cue,direction).receipt,{title:'Jordan · Digital Mindset',artist:'Yung Superstar',reply,cue,direction});
  }
});
test('invalid and replayed actions do not skip stages or produce another receipt',()=>{
  const first=newMission();
  assert.equal(transition(first,'save'),first);
  const cue=transition(transition(first,'enter'),'reply','Tell my story');
  assert.equal(transition(cue,'cue','invalid'),cue);
  const end=play();
  assert.equal(transition(end,'save'),end);
});
test('resume restores exact choices without reading or changing the real game save',()=>{
  const s=store();
  const reads=[];
  const get=s.getItem;
  s.getItem=(k)=>{reads.push(k);return get(k);};
  let step=transition(newMission(),'enter');
  step=transition(step,'reply','Let the work speak');
  step=transition(step,'cue','Opening');
  assert.equal(checkpoint(s,step),true);
  assert.deepEqual(resume(s),step);
  assert.equal(checkpoint(s,play()),true);
  assert.deepEqual(resume(s),play());
  assert.deepEqual(reads,[KEY,KEY]);
  assert.equal(get('tgg-world:saves:v1'),'sentinel');
});
test('corrupt checkpoints and storage denial fail safely',()=>{
  const s=store();s.setItem(KEY,'{');
  assert.deepEqual(resume(s),newMission());
  s.setItem(KEY,JSON.stringify({version:1,state:{stage:'complete',cue:'invalid'}}));
  assert.deepEqual(resume(s),newMission());
  assert.equal(checkpoint({setItem(){throw Error('denied');}},play()),false);
});
test('the playable document is local, responsive and does not contain audio',async()=>{
  const html=await readFile(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/viewport/);
  assert.match(html,/studio-808\.svg/);
  assert.match(html,/role="status"/);
  assert.doesNotMatch(html,/<(?:audio|video|iframe)\b|(?:src|href)="https?:/i);
});
