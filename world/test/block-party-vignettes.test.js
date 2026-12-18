import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import {BLOCK_PARTY_SPOTS,blockPartyPose,canPlaceBlockParty,mountBlockPartyVignettes} from '../src/world/game/block-party-vignettes.js';

test('Chester owns skateboards, dancers and a food line outside the live pickup boundary',()=>{
  const spots=BLOCK_PARTY_SPOTS['scene-neighborhood'];
  assert.deepEqual(new Set(spots.map(s=>s.kind)),new Set(['dance','skate','food']));
  const court={minX:48,maxX:60,minZ:20,maxZ:40,minY:0};
  assert.ok(spots.every(s=>canPlaceBlockParty(s,[court])));
  assert.ok(BLOCK_PARTY_SPOTS['scene-district'].some(s=>s.kind==='cars'));
});

test('mobile shows at most one local vignette, skips occupied pockets and hides all at distance',()=>{
  const group=new Group();
  const truck=BLOCK_PARTY_SPOTS['scene-neighborhood'].find(s=>s.kind==='food');
  const blocked=[{minX:truck.x-1,maxX:truck.x+1,minZ:truck.z-2,maxZ:truck.z+1}];
  const mount=mountBlockPartyVignettes({root:group,sceneId:'scene-neighborhood',colliders:blocked,settings:{mobile:true}});
  assert.ok(!mount.snapshot().placed.includes(truck.id));
  const skate=BLOCK_PARTY_SPOTS['scene-neighborhood'][0];
  mount.update(.016,skate);
  assert.deepEqual(mount.snapshot().visible,[skate.id]);
  const board=group.getObjectByName('block-party-skate-deck');
  const before=board.position.clone();
  for(let i=0;i<24;i++)mount.update(1/60,skate);
  assert.ok(before.distanceTo(board.position)>.1);
  assert.ok(mount.snapshot().ticks<7);
  mount.update(.12,{x:9999,z:9999});
  assert.equal(mount.snapshot().submittedPeople,0);
  assert.equal(mountBlockPartyVignettes({root:new Group(),sceneId:'scene-airport'}),null);
});

test('dancers, food lines and meets pose deterministically and reduced motion holds',()=>{
 for(const kind of ['dance','skate','food','cars']){
  assert.notDeepEqual(blockPartyPose(kind,0,0),blockPartyPose(kind,0,2));
  assert.deepEqual(blockPartyPose(kind,0,100,true), blockPartyPose(kind,0,0,true));
 }
 const mount=mountBlockPartyVignettes({root:new Group(),sceneId:'scene-district'});
 mount.update(.06,{x:114,z:-111});
 assert.deepEqual(mount.snapshot().visible,['uptown-late-night-line','uptown-hoods-up']);
 assert.equal(mount.snapshot().submittedPeople,6);
});

test('nearby reactions turn one group and raise a game-only phone; spam and distance do not retain it',()=>{
  const root=new Group();
  const party=mountBlockPartyVignettes({root,sceneId:'scene-district',settings:{mobile:true}});
  const focus={x:108,z:-111};
  assert.equal(party.react({kind:'dunk',x:700,z:700}),false);
  assert.equal(party.react({kind:'camera',...focus}),false);
  assert.equal(party.react({kind:'performance',...focus}),true);
  party.update(.11,focus);
  assert.deepEqual(party.snapshot().reaction,{site:'uptown-late-night-line',kind:'performance',film:true});
  assert.ok(root.getObjectByName('block-party-npc-phone').visible);
  for(let i=0;i<160;i++) {
    if(i<120) party.react({kind:'performance',...focus});
    party.update(.025,focus);
  }
  assert.equal(party.snapshot().reaction,null);
  assert.ok(!root.getObjectByName('block-party-npc-phone').visible);
  party.react({kind:'spar',...focus});
  party.update(.11,{...focus,reducedMotion:true});
  assert.equal(party.snapshot().reaction.kind,'spar');
  assert.equal(party.snapshot().reaction.film,true);
});


test('West End spar reaches a recreation pocket off the existing court',()=>{
  const zone={x:-73.6,z:36.65};
  const m=mountBlockPartyVignettes({root:new Group(),sceneId:'scene-district',settings:{mobile:true}});
  assert.ok(m.react({kind:'spar',...zone}));
  m.update(.11,zone);
  assert.deepEqual(m.snapshot().visible,['west-end-rail-jam']);
  assert.equal(m.snapshot().reaction.site,'west-end-rail-jam');
});
