import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROAD_LINKS, crossedRoadLink, roadLinksFor, roadLinkPoint, roadLinkPrompt } from '../src/world/world-road-links.js';
import { buildSceneNavigation } from '../src/world/world-navigation.js';
import { continueDecision, newLifeState } from '../src/world/entry.js';

import { TOWN_EXIT } from '../src/world/life/neighborhood.js';

const drive={driving:true};
test('Chester Main Street connects to I-77 in the actual eastbound road lane',()=>{
  const link=crossedRoadLink('scene-neighborhood',{x:TOWN_EXIT.triggerX+1,z:9.6},drive);
  assert.equal(link?.to,'scene-corridor');
  assert.equal(link.spawn.z,9);
  assert.equal(crossedRoadLink('scene-neighborhood',{x:TOWN_EXIT.triggerX+1,z:30},drive),null);
  assert.equal(crossedRoadLink('scene-neighborhood',{x:TOWN_EXIT.triggerX-1,z:12},drive),null);
});
test('parking lot and north Meridian Avenue connect in both directions',()=>{
  const into=crossedRoadLink('scene-apartments',{x:28,z:24},drive);
  assert.equal(into?.to,'scene-district');
  const back=crossedRoadLink('scene-district',{x:0,z:-145},drive);
  assert.equal(back?.to,'scene-apartments');
  assert.equal(crossedRoadLink(into.to,into.spawn,drive),null,'arrival cannot trigger an immediate return');
  assert.equal(crossedRoadLink(back.to,back.spawn,drive),null);
});
test('walking, passengers and mission runs do not trigger road handoffs',()=>{
  for(const link of ROAD_LINKS){
    const point={x:link.x,z:link.z};
    assert.equal(crossedRoadLink(link.from,point,{driving:false}),null);
    assert.equal(crossedRoadLink(link.from,point,{driving:true,missionId:'m1-01'}),null);
  }
});
test('Chester driving replaces the driveway objective with highway wayfinding',()=>{
  const link=roadLinksFor('scene-neighborhood')[0];
  const map=buildSceneNavigation({sceneId:link.from,driving:true,roadLinks:[roadLinkPoint(link)],sceneInfo:{homeAnchors:[{id:'drive',label:'Get in the car',x:-5.6,z:9.6}]},player:{x:0,z:12}});
  assert.equal(map.points.find(p=>p.id==='objective').label,link.label);
  assert.ok(map.points.some(p=>p.id==='road:chester-i77'));
  assert.match(roadLinkPrompt(link,{x:0,z:12,heading:Math.PI/2}),/straight ahead/);
});
test('road checkpoints resume their own scenes instead of the family home',()=>{
  const save={world:{entry:newLifeState({stage:'corridor',at:1})}};
  assert.equal(continueDecision(save).target,'scene-corridor');
  save.world.entry.stage='first-apartment';
  assert.equal(continueDecision(save).target,'scene-apartments');
});


test('Chester exit is one shared lane-bounded crossing even when GPS points home', async () => {
  const { TOWN_EXIT } = await import('../src/world/life/neighborhood.js');
  const { gateForScene } = await import('../src/world/geo/guidance.js');
  const link = roadLinksFor('scene-neighborhood')[0];
  assert.equal(link.edge,TOWN_EXIT.triggerX);
  assert.equal(gateForScene('scene-neighborhood',{destination:'chester'}).at,link.edge);
  assert.equal(crossedRoadLink('scene-neighborhood',{x:link.edge+1,z:12},drive)?.to,'scene-corridor');
  assert.equal(crossedRoadLink('scene-neighborhood',{x:link.edge+1,z:3},drive),null);
});


test('721 East has a separate westbound I-77 exit with a southbound arrival pose', () => {
  const link = crossedRoadLink('scene-apartments',{x:-28,z:24},drive);
  assert.equal(link?.id,'apartments-i77-south');
  assert.equal(link.destination,'chester');
  assert.equal(link.spawn.heading,Math.PI);
  assert.equal(link.spawn.x,25.4);
  assert.equal(crossedRoadLink('scene-apartments',{x:-28,z:12},drive),null);
  assert.equal(crossedRoadLink('scene-apartments',{x:28,z:24},drive)?.id,'apartments-meridian');
});

test('both parking exits hand off only past their edge and within the lane', () => {
  for (const [direction, target] of [[-1,'scene-corridor'], [1,'scene-district']]) {
    const cross = (distance,z) => crossedRoadLink('scene-apartments',{x:direction*distance,z},{driving:true});
    assert.equal(cross(27,24),null);
    for (const z of [19,24,29]) assert.equal(cross(27.01,z)?.to,target);
    for (const z of [18.99,29.01]) assert.equal(cross(27.01,z),null);
    const link = cross(27.01,24);
    assert.equal(crossedRoadLink(target,link.spawn,{driving:true}),null);
  }
});