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

const goal=(choice)=>[['open-goals'],['goals-choice',choice]].reduce((s,[type,value])=>transition(s,type,value),play());
test('Goals is gated behind the Digital Mindset receipt and ignores unknown plans',()=>{
  const empty=newMission();
  assert.equal(transition(empty,'open-goals'),empty);
  const goals=transition(play(),'open-goals');
  assert.equal(transition(goals,'goals-confirm'),goals);
  assert.equal(transition(goals,'goals-choice','__proto__'),goals);
});
test('Goals preview changes no balance and each confirmed plan has a distinct one-time outcome',()=>{
  const listen=goal('listen');
  assert.equal(listen.goalsReceipt,undefined);
  const invest=transition(listen,'goals-choice','invest');
  for(const [s,balance,feedback,time] of [[listen,120,2,0],[invest,40,0,1]]){
    const done=transition(s,'goals-confirm');
    assert.deepEqual([done.goalsReceipt.credits,done.goalsReceipt.feedback,done.goalsReceipt.studioTime],[balance,feedback,time]);
    assert.equal(transition(done,'goals-confirm'),done);
    assert.equal(transition(done,'goals-choice','listen'),done);
  }
});
test('Goals preview and confirmed choices restore without replacing the first receipt',()=>{
  for(const choice of ['listen','invest']){
    const s=store();const review=goal(choice), done=transition(review,'goals-confirm');
    for(const value of [review,done]){
      assert.ok(checkpoint(s,value));
      assert.deepEqual(resume(s),value);
      assert.equal(resume(s).receipt.title,'Jordan · Digital Mindset');
    }
    assert.equal(s.getItem('tgg-world:saves:v1'),'sentinel');
  }
});
