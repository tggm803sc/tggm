import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Vector3 } from 'three';
import { buildRegionalSky, cloudClock } from '../src/world/game/sky-presentation.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { venueById } from '../src/world/venues.js';
import { mountRoadsideLife, sampleRoadsideActor, skylineProjection, STUDIO_ROW_WALK, ROCK_HILL_WALK } from '../src/world/game/living-roadsides.js';
import { createLivingAmbience, livingCues, locateLivingCue } from '../src/world/game/living-ambience.js';
import { buildChesterSidewalkLife } from '../src/world/game/chester-sidewalk-life.js';
import { installDom } from './fixtures/headless-dom.js';

test('elapsed city life lands on the same sidewalk phase after a scene rebuild',()=>{
  const root=new Group(),a=mountRoadsideLife(root,STUDIO_ROW_WALK,{mobile:true});
  assert.equal(a.group.children.length,4);
  assert.ok(a.group.children.every(child=>child.isInstancedMesh));
  a.update(.15,{ambientTime:37,focus:{x:-120,z:-112}});
  const snapshot=a.snapshot();
  const other=mountRoadsideLife(new Group(),STUDIO_ROW_WALK,{mobile:true});
  other.update(.1,{ambientTime:37});
  assert.deepEqual(other.snapshot(),snapshot);
  a.update(.25,{ambientTime:38,focus:{x:210,z:399}});
  assert.equal(a.group.visible,false);
  assert.notDeepEqual(a.snapshot(),snapshot);
  a.update(.25,{ambientTime:39,focus:{x:-125,z:-111}});
  assert.equal(a.group.visible,true);
  assert.equal(a.snapshot().find(x=>x.type==='jog').id,'row-jogger');
  const spec=ROCK_HILL_WALK[0];
  assert.notEqual(sampleRoadsideActor(spec,7).x,sampleRoadsideActor(spec,8).x);
  const town=buildChesterSidewalkLife({settings:{mobile:true}});
  const home=buildChesterSidewalkLife({settings:{mobile:true}});
  town.update(.20,45);home.update(.20,45);
  assert.deepEqual(home.snapshot().walkers,town.snapshot().walkers);
});

test('Rock Hill actors use paved footways while the skyline approaches with a three-draw budget',()=>{
  const scene=buildCorridor({settings:{mobile:true,detail:'low'}});
  for(const route of ROCK_HILL_WALK)for(const time of [0,2,4,8,12,18,25]){
    const {x,z}=sampleRoadsideActor(route,time);
    assert.ok(scene.grounds.some(g=>g.tag==='rock-hill-pedestrian-walk'&&x>=g.minX&&x<=g.maxX&&z>=g.minZ&&z<=g.maxZ));
    assert.ok(!scene.colliders.some(g=>g.minX<x&&g.maxX>x&&g.minZ<z&&g.maxZ>z));
  }
  const far=skylineProjection({x:2.6,z:130}),near=skylineProjection({x:2.6,z:785});
  assert.ok(near.scale>far.scale);
  assert.equal(scene.skyline.group.children.length,3);
  scene.update(.03,{player:{x:2.6,z:785},hour:23,ambientTime:35});
  assert.equal(scene.skyline.group.position.z,near.z);
  assert.ok(scene.skyline.group.getObjectByName('uptown-horizon-lights').visible);
  assert.ok(new Box3().setFromObject(scene.skyline.group).getSize(new Vector3()).y>10);
  scene.update(.03,{player:{x:2.6,z:785},hour:13,ambientTime:36});
  assert.equal(scene.skyline.group.getObjectByName('uptown-horizon-lights').visible,false);
});

test('Studio and diner have solid glazed doorside outlooks with moving outside geometry',()=>{
  installDom();
  for(const id of ['studio-808','meridian-diner']){
    const scene=buildInterior(venueById(id),{settings:{mobile:true,detail:'low'}});
    assert.ok(scene.root.getObjectByName('venue-window-street-glazing'));
    assert.ok(scene.colliders.some(c=>c.tag==='wall-south-right' && c.minX<6.5 && c.maxX>6.5));
    const before=scene.exteriorView.snapshot();
    const fleet=scene.root.getObjectByName('window-city-bus-and-van');
    const carBefore=fleet.instanceMatrix.array.slice();
    scene.update(.25,{ambientTime:22,hour:20});
    assert.notDeepEqual(scene.exteriorView.snapshot(),before);
    assert.notDeepEqual(fleet.instanceMatrix.array,carBefore);
  }
});

test('ambience pans by world position, responds to court/night, and does not spam audio',()=>{
  const near={x:6.6,z:510};
  const road=livingCues({sceneId:'scene-corridor',position:near,hour:23});
  assert.deepEqual(road.map(c=>c.kind),['living-highway','living-crickets']);
  assert.equal(locateLivingCue(road[0],{x:300,z:1}),null);
  assert.ok(locateLivingCue(road[0],{x:12,z:518}).pan<0);
  const seen=[];
  const ambient=createLivingAmbience({cue:(kind,opts)=>seen.push({kind,...opts})});
  for(let i=0;i<30;i++)ambient.update(.02,{
    sceneId:'scene-neighborhood',position:{x:54,z:30},scene:{streetballVenues:[{x:54,z:30}]},hour:13});
  assert.equal(seen.filter(c=>c.kind==='living-bounce').length,1);
  assert.ok(livingCues({sceneId:'scene-venue-studio-808',scene:{exteriorView:true},position:{x:7,z:5}})[0].muffled);
});

test('cloud texture drifts on the existing single sky draw and responds to overcast',()=>{
  const sky=buildRegionalSky();
  assert.equal(sky.children.length,0);
  const uniforms=sky.material.uniforms;
  sky.userData.animate(75);assert.equal(uniforms.cloudTime.value,cloudClock(75));
  const clear=uniforms.cloudCover.value;
  sky.userData.paint({mode:'night',sky:'#1b2a48',fog:'#222a38',cloudCover:.81});
  assert.ok(uniforms.cloudCover.value>clear);
  assert.ok(uniforms.cloudLight.value<.3);
});
