import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBooth, BOOTH_MISSION, BOOTH_SAVE_KEY, CAMPAIGN_SAVE_KEY, boothPreviewEnabled, musicCampaignEnabled, hasBoothAppointment, readBooth } from '../src/world/trippin-booth.js';
const make=()=>({profile:{id:'disposable-booth',cash:1250},world:{entry:{stage:'chester'}}});
const home={inMission:false,inChester:true,onFoot:true};
const desk={inMission:false,onFoot:true,insideStudio:true,atDesk:true};
const step=(s, action, place, cue) => {
  const r=advanceBooth(s,{action,cue},place); assert.equal(r.ok,true,r.reason); return r.save;
};
test('the standalone booth prototype opens on loopback only and has a different slot namespace',()=>{
  for(const host of ['localhost','127.0.0.1','[::1]']){
    assert.ok(boothPreviewEnabled(new URL('http://'+host+':41956/world.html?music-prototype='+BOOTH_MISSION)));
  }
  for(const u of [
    'https://tggm803sc.github.io/tggm/world.html?music-prototype=trippin-booth-check',
    'http://localhost.evil.example/world.html?music-prototype=trippin-booth-check',
    'http://localhost:41956/world.html?mission-preview=digital-mindset',
    'http://localhost:41956/world.html'
  ]) assert.equal(boothPreviewEnabled(new URL(u)),false,u);
  assert.notEqual(BOOTH_SAVE_KEY,'tgg-world:saves:v1');
  assert.notEqual(BOOTH_SAVE_KEY,'tgg-world:qa:digital-mindset:saves:v1');
});
test('a distinct booth job leads from Chester to a Studio 808 desk, not a recording',()=>{
  const original=make(),start=step(original,'accept',home);
  assert.equal(readBooth(original).step,'invite');
  assert.equal(readBooth(start).step,'travel');
  assert.ok(hasBoothAppointment(start));
  assert.equal(advanceBooth(start,{action:'arrive'},{...desk,insideStudio:false}).ok,false);
  assert.equal(advanceBooth(start,{action:'arrive'},{...desk,inMission:true}).ok,false);
  assert.equal(readBooth(step(start,'arrive',desk)).step,'check');
});
test('out-of-order/spoken cues fail without a write; approved order files a non-paying receipt once',()=>{
  const original=make();let s=step(step(original,'accept',home),'arrive',desk);
  const before=structuredClone(s);
  for(const cue of ['ready','headphones','speakers','anything']) assert.equal(advanceBooth(s,{action:'cue',cue},desk).ok,false);
  assert.deepEqual(s,before);
  s=step(s,'cue',desk,'input');
  assert.equal(advanceBooth(s,{action:'cue',cue:'input'},desk).ok,false);
  s=step(s,'cue',desk,'headphones');
  s=step(s,'cue',desk,'ready');
  assert.equal(readBooth(s).step,'review');
  assert.equal(advanceBooth(s,{action:'file'},home).ok,false);
  s=step(s,'file',desk);
  assert.deepEqual(readBooth(JSON.parse(JSON.stringify(s))),{step:'complete',cues:['input','headphones','ready']});
  assert.ok(!hasBoothAppointment(s));
  assert.equal(advanceBooth(s,{action:'file'},desk).ok,false);
  assert.deepEqual(s.profile,original.profile);
  assert.deepEqual(s.world.entry,original.world.entry);
  assert.equal(s.world.music,undefined);
  assert.equal(s.world.venues,undefined);
});
test('an invalid prototype receipt cannot advertise a completed media or venue result',()=>{
  const s=make();
  s.world.musicMissions={[BOOTH_MISSION]:{step:'complete',cues:['input','ready','headphones']}};
  assert.deepEqual(readBooth(s),{step:'invite',cues:[]});
});

test('campaign has its own loopback gate and the booth can follow Maya at the desk after the opening',()=>{
  assert.ok(musicCampaignEnabled(new URL('http://127.0.0.1:41956/world.html?music-prototype=studio-808-story')));
  assert.equal(musicCampaignEnabled(new URL('https://tggm803sc.github.io/world.html?music-prototype=studio-808-story')),false);
  assert.equal(new Set([CAMPAIGN_SAVE_KEY,BOOTH_SAVE_KEY,'tgg-world:saves:v1','tgg-world:qa:digital-mindset:saves:v1']).size,4);
  assert.equal(advanceBooth(make(),{action:'accept'},desk).ok,false);
  const s=step(make(),'accept',{...desk,campaignFollowOn:true});
  assert.equal(readBooth(s).step,'travel');
});
