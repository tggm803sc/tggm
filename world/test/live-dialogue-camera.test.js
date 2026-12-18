import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogueGestures, liveDialogueShot } from '../src/world/game/live-dialogue-camera.js';

const listener={x:0,y:1.62,z:0};
const speaker={x:1.65,y:1.55,z:0};

test('live conversation starts over the shoulder then opens to a two-shot on the same side',()=>{
  const early=liveDialogueShot({listener,speaker,age:.47});
  const late=liveDialogueShot({listener,speaker,age:2.3,side:early.side});
  assert.equal(early.kind,'over-the-shoulder');
  assert.equal(late.kind,'two-shot');
  assert.equal(early.side,late.side);
  assert.ok(early.aim.x>late.aim.x);
  assert.ok(liveDialogueShot({listener,speaker,portrait:true,age:2.3}).fov>late.fov);
});

test('screen side reverses around a wall; occluded speakers fall back to ordinary camera',()=>{
  const wall={minX:-4,maxX:4,minZ:-1,maxZ:-.36,top:2.8};
  const swapped=liveDialogueShot({listener,speaker,colliders:[wall]});
  assert.equal(swapped.side,-1);
  const dividing={minX:.76,maxX:.85,minZ:-8,maxZ:8,top:3};
  assert.equal(liveDialogueShot({listener,speaker,age:2.1,colliders:[dividing]}),null);
  assert.equal(liveDialogueShot({listener,speaker:{...speaker,x:6}}),null);
  assert.equal(liveDialogueShot({listener,speaker:listener}),null);
});

test('mouth and listener beats are bounded, release, and respect reduced motion',()=>{
  assert.ok(dialogueGestures({age:.5,speaking:true}).jaw>0);
  assert.ok(dialogueGestures({age:1.55}).nod>.06);
  assert.deepEqual(dialogueGestures({age:1.55,speaking:true,reduced:true}),{nod:0,jaw:0,lip:false,shoulder:0});
  assert.equal(dialogueGestures({age:3.8,duration:4,speaking:true}).lip,false);
});


test('speaking-player reversals and reaction close retain the established screen side',()=>{
  const reverse=liveDialogueShot({listener,speaker,age:.52,side:1,playerSpeaking:true});
  const reaction=liveDialogueShot({listener,speaker,age:3.65,side:1});
  assert.equal(reverse.kind,'reverse-shoulder');
  assert.equal(reverse.side,reaction.side);
  assert.equal(reaction.kind,'reaction-close');
  assert.ok(Math.abs(reverse.aim.x-listener.x)<Math.abs(reverse.aim.x-speaker.x));
  assert.ok(Math.abs(dialogueGestures({age:.45,speaking:true,expression:'confident'}).shoulder)>
    Math.abs(dialogueGestures({age:.45,speaking:true}).shoulder));
});
