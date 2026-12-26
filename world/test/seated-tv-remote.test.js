import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyTvRemote,createSeatedTvRemote,FAMILY_TV_REMOTE,isFamilyTvRemoteSeat} from '../src/world/game/seated-tv-remote.js';
import {HOME_FURNITURE_SEATS} from '../src/world/game/furniture-seating.js';
import {createTvCaptionVoice} from '../src/world/game/tv-caption-voice.js';
import {tvProgramAt} from '../src/world/game/home-tv-program.js';
const seat=HOME_FURNITURE_SEATS.find(s=>isFamilyTvRemoteSeat(s));
function scene(){
 const root=new THREE.Group(),actor=new THREE.Group(),upper=new THREE.Group(),lower=new THREE.Group(),hand=new THREE.Group();
 const prop=buildFamilyTvRemote();root.add(prop,actor);actor.add(upper);upper.add(lower);lower.add(hand);
 actor.position.set(seat.x,seat.y,seat.z);upper.position.set(.20,.45,0);lower.position.set(0,-.35,0);hand.position.set(0,-.35,0);
 actor.userData.rig={arms:[null,upper],elbows:[null,lower],palms:[null,hand]};
 root.updateMatrixWorld(true);return {root,actor,prop,upper,lower,hand};
}
test('authored original sofa-remote prop attaches to real reachable palm and restores position/pose on stand',()=>{
 const f=scene(),remote=createSeatedTvRemote(),rest=f.prop.position.clone(),arm=f.upper.quaternion.clone(),actor=f.actor.position.clone();
 assert.equal(f.prop.name,FAMILY_TV_REMOTE);assert.equal(f.prop.isMesh,true);assert.equal(f.prop.children.length,0);
 assert.equal(remote.begin({...f,seat:HOME_FURNITURE_SEATS[0]}),false);
 assert.equal(remote.begin({...f,seat}),true);assert.equal(remote.snapshot().phase,'reaching');
 for(let i=0;i<50;i++)remote.update(1/60,f.actor);
 assert.equal(remote.snapshot().held,true);assert.ok(remote.snapshot().gripGap<.001);
 assert.ok(f.prop.position.distanceTo(rest)>.01);assert.ok(f.actor.position.equals(actor));
 remote.press();remote.update(.12,f.actor);assert.equal(remote.snapshot().buttonPulse,true);
 remote.release();assert.equal(remote.held,false);assert.ok(f.prop.position.equals(rest));assert.ok(f.upper.quaternion.equals(arm));
});
test('reduced motion uses a still grip and refuses a missing or replaced body',()=>{
 const f=scene(),remote=createSeatedTvRemote();
 assert.equal(remote.begin({...f,seat,reduced:true}),true);remote.update(.01,f.actor);
 assert.equal(remote.held,true);assert.ok(remote.snapshot().gripGap<.001);
 remote.update(.01,new THREE.Group());assert.equal(remote.held,false);assert.equal(remote.active,false);
});
test('only local-service voice for original fictional captions; no network fallback',()=>{
 let calls=[],cancelled=0;class Utterance{constructor(text){this.text=text;}}
 const local={lang:'en-US',localService:true},online={lang:'en-US',localService:false};
 let voices=[online];const synth={getVoices:()=>voices,speaking:false,pending:false,speak:u=>{calls.push(u);synth.speaking=true;u.onstart?.();},cancel:()=>{cancelled++;synth.speaking=false;}};
 const voice=createTvCaptionVoice({speechSynthesis:synth,SpeechSynthesisUtterance:Utterance});
 const original=tvProgramAt(4,{day:1,hour:12}).dialogue;
 assert.match(original,/TGG News/);assert.equal(voice.speak(original).ok,false);assert.equal(calls.length,0);
 voices=[online,local];assert.equal(voice.speak(original).ok,true);assert.equal(calls[0].voice,local);
 assert.equal(calls[0].text,original);assert.equal(voice.speak('Another').ok,false);voice.stop();assert.equal(cancelled,1);
 assert.equal(createTvCaptionVoice({}).speak(original).ok,false);
});
