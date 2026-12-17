import assert from 'node:assert/strict';
import test from 'node:test';
import { AMBIENCE_PROFILES, ambienceRain } from '../../src/world/ambience.js';
import { AUDITION_SECONDS, TONE_PROFILES, createToneAudition, describeTone } from '../src/room-tone-library.js';

test('library IDs and metadata are sourced from World, including the different rain treatments', () => {
  assert.deepEqual(TONE_PROFILES.map(({id})=>id), Object.keys(AMBIENCE_PROFILES));
  const studio = describeTone('studio','rain');
  const outside = describeTone('i77-open-road','rain');
  assert.equal(studio.profileLabel, 'Studio 808 control room');
  assert.equal(studio.effectiveRain, ambienceRain(AMBIENCE_PROFILES.studio,{rain:0.7}));
  assert.ok(studio.effectiveRain < outside.effectiveRain);
  assert.equal(describeTone('studio','dry').effectiveRain,0);
  assert.equal(studio.containsAudio,false);
  assert.throws(() => describeTone('prototype', 'rain'), /Choose a valid/);
  assert.throws(() => describeTone('studio', 'storm-not-in-catalog'), /Choose a valid/);
});
test('default is silent until explicit opt-in/Play; mute stops and never auto-resumes',()=>{
  const calls=[];
  const stopped=[];
  let timerMs, callback;
  const player=createToneAudition({
    makeAudio:(config)=>({unlock:()=>calls.push('unlock'), startAmbience:(args)=>{calls.push([config,args]);return args.venueId;},
      setMuted:(value)=>calls.push(['mute',value]),dispose:()=>calls.push('dispose')}),
    setTimer:(cb,ms)=>{callback=cb;timerMs=ms;return 7;},
    clearTimer:(key)=>calls.push(['clear',key]), onStop:(why)=>stopped.push(why),
  });
  assert.equal(player.muted,true);
  assert.deepEqual(player.play('studio','drizzle'),{ok:false,reason:'muted'});
  assert.deepEqual(calls,[]);
  player.setMuted(false);
  assert.deepEqual(calls,[]);
  assert.equal(player.play('studio','drizzle').ok,true);
  assert.deepEqual(calls,['unlock',[{enabled:true},{venueId:'studio',weather:{rain:0.25}}]]);
  assert.equal(timerMs,AUDITION_SECONDS*1000);
  player.setMuted(true);
  assert.deepEqual(stopped,['muted']);
  assert.equal(player.active,false);
  assert.deepEqual(calls.slice(-3),[['mute',true],['clear',7],'dispose']);
  player.setMuted(false);
  assert.equal(player.active,false);
  player.play('neon-room','dry');
  callback();
  assert.deepEqual(stopped,['muted','ended']);
  assert.equal(player.active,false);
});
test('an unavailable engine leaves no active audition',()=>{
  const events=[];
  const player=createToneAudition({makeAudio:()=>({unlock(){},startAmbience:()=>null,dispose:()=>events.push('disposed')})});
  player.setMuted(false);
  assert.deepEqual(player.play('the-current','dry'),{ok:false,reason:'unavailable'});
  assert.deepEqual(events,['disposed']);
  assert.equal(player.active,false);
});
