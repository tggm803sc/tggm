import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RAIL_STOPS, BOARD_SECONDS, buildRailRideView, mountRailPlatforms, nearRailDoors,
  railStopsIn, railService, startRailRide, requestRailExit, stepRailRide,
} from '../src/world/game/passenger-rail.js';
import { Group, PerspectiveCamera } from 'three';
import { SIDE_HUSTLES } from '../src/world/side-hustles.js';

const advance=(ride,time)=> {
  for(let i=0;i<Math.round(time*20);i++) ride=stepRailRide(ride,.05);
  return ride;
};

test('four walkable platforms in existing districts and the translated family scene',()=>{
  assert.equal(RAIL_STOPS.length,4);
  assert.equal(railStopsIn('scene-corridor')[0].id,'rock-hill');
  assert.deepEqual(railStopsIn('scene-district').map(stop=>stop.id),['south-end','uptown']);
  assert.deepEqual(railStopsIn('scene-studio'),[]);
  const [at]=railStopsIn('scene-family-home',-32);
  assert.equal(at.pad.z,RAIL_STOPS[0].z-32);
  assert.equal(nearRailDoors([at],at.pad),at);
  assert.equal(nearRailDoors([at],{...at.pad,x:at.x}),null);
  assert.equal(nearRailDoors([at],{...at.pad,y:3}),null);
  const scene={root:new Group(),grounds:[],colliders:[]};
  mountRailPlatforms(scene,'scene-district',{low:true});
  assert.equal(scene.grounds.filter(g=>g.tag.startsWith('passenger-platform:')).length,2);
  assert.ok(scene.root.getObjectByName('passenger-rail-seats').children.length>=12);
  const [platform]=scene.colliders;
  const south=RAIL_STOPS[2];
  assert.ok(platform.minX>south.x-3.15);
});

test('rail platform concrete and stopped cars leave contracted original vehicle bays clear',()=>{
  for(const job of SIDE_HUSTLES) for(const berth of [job.pickup,job.destination]) {
    for(const stop of railStopsIn(berth.sceneId)) {
      const clearance=berth.radius+2.25;
      assert.ok(
        berth.x+clearance<stop.x-7.35 || berth.x-clearance>stop.x+1.55 ||
        berth.z+clearance<stop.z-10.9 || berth.z-clearance>stop.z+9,
        `${stop.id} overlaps ${berth.label}`
      );
    }
  }
});

test('boarding, real-time running, queued disembark at the next station only',()=>{
  let ride=startRailRide('chester');
  assert.equal(ride.phase,'boarding');
  ride=advance(ride,BOARD_SECONDS+.1);
  assert.equal(ride.phase,'moving');
  ride=requestRailExit(ride);
  assert.equal(ride.exitQueued,true);
  ride=advance(ride,5);
  assert.equal(ride.phase,'moving');
  assert.ok(ride.metres>45);
  assert.equal(ride.at,0);
  ride=advance(ride,16);
  assert.equal(ride.at,1);
  assert.equal(ride.phase,'exiting');
  assert.equal(ride.exited,false);
  ride=advance(ride,2);
  assert.equal(ride.exited,true);
});

test('unrequested intermediate stop dwells and can continue on the City Lynx leg',()=>{
  let ride=startRailRide('rock-hill');
  ride=advance(ride,28);
  assert.equal(ride.phase,'stopped');
  assert.equal(ride.at,2);
  assert.match(railService(ride),/City Lynx/);
  ride=advance(ride,9);
  assert.equal(ride.to,3);
  assert.equal(ride.phase,'moving');
  ride=advance(ride,16);
  assert.equal(ride.exited,true);
});

test('reverse service, cancel at boarding, and invalid time cannot jump stations',()=>{
  let ride=startRailRide('south-end',{reverse:true});
  assert.equal(ride.direction,-1);
  assert.equal(startRailRide('nope'),null);
  assert.equal(stepRailRide(ride,NaN),ride);
  assert.equal(stepRailRide(ride,1e6).phase,'boarding');
  ride=requestRailExit(ride);
  assert.equal(advance(ride,2).at,2);
  ride=startRailRide('uptown');
  ride=advance(ride,8);
  assert.equal(ride.to,2);
  assert.ok(ride.metres<0);
});

test('one Three renderer can see through the coach, with moving scenery and seats',()=>{
  const view=buildRailRideView({low:true,from:0});
  const camera=new PerspectiveCamera();
  const ride=advance(startRailRide('chester'),4);
  view.update(camera,ride);
  assert.equal(camera.fov,69);
  assert.ok(camera.position.y>451);
  const fixed=view.root.getObjectByName('passenger-rail-car').position.z;
  const chunks=view.root.children.filter(n=>n.isGroup).slice(1,7).map(n=>n.position.z);
  view.update(camera,advance(ride,1));
  assert.notDeepEqual(view.root.children.filter(n=>n.isGroup).slice(1,7).map(n=>n.position.z),chunks);
  assert.equal(view.root.getObjectByName('passenger-rail-car').position.z,fixed);
});
