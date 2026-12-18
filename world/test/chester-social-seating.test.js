import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import {
  buildChesterSocialSeats, CHESTER_SOCIAL_SITES, chesterSocialOpen, createChesterSeatActor, advanceChesterSeatActor,
  chesterTableConversation, chesterSocialSiteFits, solveChesterSeatKnee,
} from '../src/world/game/chester-social-seats.js';
import { furnitureSeatPose } from '../src/world/game/furniture-seating.js';

const diner=CHESTER_SOCIAL_SITES.find(site=>site.kind==='booth');
const sample=(actor,seconds,config)=>{for(let i=0;i<Math.ceil(seconds/.05);i++)advanceChesterSeatActor(actor,.05,config);};

test('the actual Chester map mounts solid outdoor booths, patio seating, and a park bench with lane-clear approaches',()=>{
  const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const social=buildChesterSocialSeats({root:scene.root,colliders:scene.colliders,roads:scene.map.roads,mobile:true});
  const occupants=social.snapshot();
  assert.deepEqual(occupants.map(p=>p.site),['counter-booth','counter-booth','market-patio','market-patio','park-bench',
    'saluda-okafor-porch-bench','saluda-doyle-porch-bench']);
  const roads=scene.map.roads.filter(row=>row.label!=='Market parking access');
  for(const site of CHESTER_SOCIAL_SITES){
    const actual=scene.root.getObjectByName('chester-social-'+site.id);
    assert.ok(actual?.isGroup);
    assert.ok(actual.children.length<=8,site.label+' bounded material batches');
    const ids=new Set(site.colliders.map(solid=>solid.tag));
    assert.equal(scene.colliders.filter(solid=>ids.has(solid.tag)).length,ids.size);
    assert.ok(chesterSocialSiteFits(site,scene.colliders.filter(solid=>!ids.has(solid.tag)),roads));
    for(const {seat} of site.present){
      assert.ok(seat.y>.45&&seat.y<.58);
    }
  }
});

test('diner patrons walk, wait for Jordan, use opposite seats, alternate conversation, and walk away again',()=>{
  const left=createChesterSeatActor(diner,0), right=createChesterSeatActor(diner,1);
  const origin={x:left.x,z:left.z};
  assert.equal(chesterSocialOpen(diner,3),false);
  assert.equal(chesterSocialOpen(diner,12),true);
  assert.equal(chesterSocialOpen(diner,14),false);
  sample(left,3,{hour:3});assert.equal(left.phase,'waiting');
  sample(left,2.5,{hour:12,viewer:left.slot.approach});
  assert.equal(left.phase,'arriving');
  assert.notDeepEqual({x:left.x,z:left.z},origin,'they walk, not teleport');
  assert.ok(Math.hypot(left.x-left.slot.approach.x,left.z-left.slot.approach.z)>.5);
  sample(left,3,{hour:12});sample(right,5,{hour:12});
  assert.equal(left.phase,'seated');assert.equal(right.phase,'seated');
  const L=furnitureSeatPose(left.seat,1), R=furnitureSeatPose(right.seat,1);
  assert.ok(L.x<diner.x&&R.x>diner.x&&L.z===R.z);
  assert.ok(Math.sin(L.heading)>.99&&Math.sin(R.heading)<-.99,'they are facing each other');
  assert.ok(L.knee>1.55&&L.pelvisY<.60,'a real folded and supported seat pose');
  assert.equal(chesterTableConversation(left,right,.8),0);
  assert.equal(chesterTableConversation(left,right,4.2),1);
  assert.equal(chesterTableConversation(left,right,12),null,'shared pause, not a nonstop talk loop');
  sample(left,1.2,{hour:16});assert.equal(left.phase,'leaving');
  assert.equal(chesterTableConversation(left,right,4.2),null);
  sample(left,3.3,{hour:16});assert.equal(left.phase,'break');
  assert.deepEqual({x:left.x,z:left.z},origin);
  assert.equal(left.sittings,1);
});

test('seating does not add invisible crosswalk reservations or remove the live Chester buses',()=>{
  const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const player={x:-7.2,z:17.4};
  const social=buildChesterSocialSeats({root:scene.root,colliders:scene.colliders,roads:scene.map.roads,mobile:true});
  for(let i=0;i<110;i++)social.update(.06,{focus:player,viewer:player,hour:12});
  const seated=social.snapshot().filter(a=>a.phase==='seated');
  assert.equal(seated.length,2);
  assert.ok(seated.every(a=>a.site==='counter-booth'));
  assert.ok(scene.sidewalkLife.snapshot().walkers.length>0);
  assert.ok(scene.localTraffic.snapshot().some(actor=>actor.id==='chester-77x'));
});

test('local seat fitting preserves leg length and points knees toward the table at both headings',()=>{
  for(const direction of [-1,1]){
    const hip=new Vector3(0,.566,0),ankle=new Vector3(.48*direction,.056,0),front=new Vector3(direction,0,0);
    const knee=solveChesterSeatKnee(hip,ankle,front,.43,.45);
    assert.ok(Math.abs(knee.distanceTo(hip)-.43)<.0001);
    assert.ok(Math.abs(knee.distanceTo(ankle)-.45)<.0001);
    assert.ok(knee.x*direction>.38);
    assert.ok(knee.y>.44&&knee.y<.63);
  }
});
