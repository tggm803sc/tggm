import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoopRooms, COOP_ROUTE } from '../server/lib/coop-rooms.mjs';
import { STUDIO_CHUNK_BYTES, STUDIO_MAX_TAKE_BYTES } from '../server/lib/studio-coop-recording.mjs';

function fixture(){
  let now=1000;
  const use=createCoopRooms({now:()=>now});
  const create=use('create',{kind:'recording',capacity:4,profile:{alias:'Engineer',outfit:'studio'}}).body;
  const guest=use('join',{room:create.room,profile:{alias:'Vocalist',outfit:'studio'}}).body;
  const pose={scene:'scene-venue-studio-808',x:0,y:0,z:0,heading:0,speed:0,onFoot:true};
  const send=(p,operation,body={})=>use(operation,{room:p.room,member:p.member,...body});
  const pulse=(p,change={})=>{now+=150;return send(p,'pulse',{pose:{...pose,...change}})};
  const studio=(p,action,body={})=>send(p,'studio',{action,...body});
  const audio=(p,action,body={})=>send(p,'studio-audio',{action,...body});
  return {create,guest,pulse,studio,audio,send,advance:ms=>{now+=ms}};
}
function group(f){
  const {create,guest,pulse,studio}=f;
  pulse(create);pulse(guest);
  assert.equal(studio(guest,'arm',{enabled:true}).status,200);
  const r=studio(create,'start',{title:'Studio Hook',bpm:120,durationMs:10000});
  assert.equal(r.status,200);
  return r.body.studio.take.id;
}
function review(f){
  const id=group(f);f.advance(2500);
  f.pulse(f.create);f.pulse(f.guest);
  assert.equal(f.studio(f.create,'finish').status,200);return id;
}
function upload(f,id,bytes,owner=f.guest){
  const begin=f.audio(owner,'begin',{take:id,mime:'audio/webm;codecs=opus',bytes:bytes.length,durationMs:1000,offsetMs:125});
  assert.equal(begin.status,200);
  const clip=begin.body.id;
  for(let i=0,index=0;i<bytes.length;i+=STUDIO_CHUNK_BYTES,index++){
    const data=bytes.subarray(i,i+STUDIO_CHUNK_BYTES).toString('base64');
    assert.equal(f.audio(owner,'chunk',{take:id,id:clip,index,data}).status,200);
  }
  assert.equal(f.audio(owner,'publish',{take:id,id:clip}).status,200);return clip;
}
test('room host starts shared count-in; only ready studio performers can record',()=>{
  const f=fixture();
  assert.equal(f.studio(f.guest,'arm',{enabled:true}).status,409,'non-studio rejected');
  f.pulse(f.create);f.pulse(f.guest);
  assert.equal(f.studio(f.create,'start',{title:'Recording',bpm:120,durationMs:10000}).status,409);
  assert.equal(f.studio(f.guest,'arm',{enabled:true}).status,200);
  assert.equal(f.studio(f.guest,'start',{title:'Recording',bpm:120,durationMs:10000}).status,403);
  const start=f.studio(f.create,'start',{title:'Recording',bpm:120,durationMs:10000}).body.studio;
  assert.equal(start.phase,'count-in');assert.equal(start.take.recordingForYou,false);
  let guest=f.pulse(f.guest).body.studio;
  assert.equal(guest.take.id,start.take.id);assert.equal(guest.take.recordingForYou,true);
  f.advance(2200);
  assert.equal(f.pulse(f.guest).body.studio.phase,'recording');
  assert.equal(f.studio(f.guest,'finish').status,403);
  assert.equal(f.studio(f.create,'finish').body.studio.phase,'review');
  assert.equal(f.studio(f.guest,'arm',{enabled:true}).body.studio.armed,true,'ready for next session');
  assert.ok(COOP_ROUTE.test('/__tgg/coop/studio-audio'));
});
test('recorded bytes are shared only by explicit complete publish and authorized download',()=>{
  const f=fixture(),id=review(f);
  const bytes=Buffer.alloc(STUDIO_CHUNK_BYTES+17,93);
  assert.equal(f.audio(f.create,'begin',{take:id,mime:'audio/webm',bytes:8,durationMs:1000,offsetMs:0}).status,403);
  const begin=f.audio(f.guest,'begin',{take:id,mime:'audio/webm',bytes:bytes.length,durationMs:1000,offsetMs:0});
  const clip=begin.body.id;
  assert.equal(f.pulse(f.create).body.studio.clips.length,0);
  assert.equal(f.audio(f.guest,'publish',{take:id,id:clip}).status,409);
  assert.equal(f.audio(f.create,'download',{take:id,id:clip,index:0}).status,404);
  assert.equal(f.audio(f.guest,'chunk',{take:id,id:clip,index:1,data:'AAAA'}).status,400);
  assert.equal(f.audio(f.guest,'chunk',{take:id,id:clip,index:0,data:bytes.subarray(0,STUDIO_CHUNK_BYTES).toString('base64')}).status,200);
  assert.equal(f.audio(f.guest,'chunk',{take:id,id:clip,index:0,data:'AAAA'}).status,400);
  assert.equal(f.audio(f.guest,'chunk',{take:id,id:clip,index:1,data:bytes.subarray(STUDIO_CHUNK_BYTES).toString('base64')}).status,200);
  assert.equal(f.audio(f.guest,'publish',{take:id,id:clip}).status,200);
  const host=f.pulse(f.create).body.studio;
  assert.equal(host.clips[0].alias,'Vocalist');
  const blocks=[0,1].map(index=>Buffer.from(f.audio(f.create,'download',{take:id,id:clip,index}).body.data,'base64'));
  assert.deepEqual(Buffer.concat(blocks),bytes);
  assert.equal(f.audio(f.create,'delete',{take:id,id:clip}).status,404);
  assert.equal(f.audio(f.guest,'delete',{take:id,id:clip}).status,200);
  assert.equal(f.pulse(f.create).body.studio.clips.length,0);
});
test('moderation, room membership, scene and byte budgets protect shared takes',()=>{
  const f=fixture(),id=review(f);
  assert.equal(f.audio(f.guest,'begin',{take:id,mime:'text/html',bytes:1,durationMs:200,offsetMs:0}).status,400);
  assert.equal(f.audio(f.guest,'begin',{take:id,mime:'audio/webm',bytes:STUDIO_MAX_TAKE_BYTES+1,durationMs:200,offsetMs:0}).status,400);
  const clip=upload(f,id,Buffer.alloc(40,12));
  const roster=f.pulse(f.create).body.roster;
  const guestId=roster.find(p=>p.profile.alias==='Vocalist').id;
  assert.equal(f.send(f.create,'moderate',{peer:guestId,mode:'mute',enabled:true}).status,200);
  assert.equal(f.pulse(f.create).body.studio.clips.length,0);
  assert.equal(f.audio(f.create,'download',{take:id,id:clip,index:0}).status,404);
  f.send(f.create,'moderate',{peer:guestId,mode:'mute',enabled:false});
  f.send(f.create,'moderate',{peer:guestId,mode:'block',enabled:true});
  assert.equal(f.audio(f.create,'download',{take:id,id:clip,index:0}).status,404);
  f.send(f.create,'moderate',{peer:guestId,mode:'block',enabled:false});
  f.pulse(f.create,{scene:'scene-district'});
  assert.equal(f.audio(f.create,'download',{take:id,id:clip,index:0}).status,409);
  f.pulse(f.create);
  assert.equal(f.send(f.guest,'leave').status,200);
  assert.equal(f.audio(f.create,'download',{take:id,id:clip,index:0}).status,404);
});
test('departing or disconnected host cancels capture and stale membership cannot access audio',()=>{
  const f=fixture(),id=group(f);
  f.pulse(f.create,{scene:'scene-district'});
  assert.equal(f.pulse(f.guest).body.studio.phase,'lobby');
  assert.equal(f.audio(f.guest,'begin',{take:id,mime:'audio/webm',bytes:8,durationMs:1000,offsetMs:0}).status,409);
  f.advance(16000);
  assert.equal(f.pulse(f.guest).status,404);
});
