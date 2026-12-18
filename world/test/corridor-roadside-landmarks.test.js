import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {sc9PointAt,SC9_WIDTH} from '../src/world/life/chester-sc9-route.js';
import {planCorridorRoadsideLandmarks,mountCorridorRoadsideLandmarks} from '../src/world/game/corridor-roadside-landmarks.js';
test('SC-9 business lots are broadly spaced and outside the route itself',()=>{
  const sites=planCorridorRoadsideLandmarks('sc9');
  assert.equal(sites.length,5);
  for(const [i,p] of sites.entries()){
    const center=sc9PointAt(p.station);
    assert.ok(Math.hypot(p.x-center.x,p.z-center.z)>SC9_WIDTH/2+27);
    if(i)assert.ok(p.station-sites[i-1].station>150);
  }
  assert.deepEqual(new Set(sites.map(s=>s.kind)),new Set(['diner','barn','shop','park']));
});
test('I-77 sites clear the service decks, and Mobile Low culls without adding draw calls',()=>{
  const sites=planCorridorRoadsideLandmarks('i77');
  assert.equal(sites.length,5);
  assert.ok(sites.every(p=>p.x>=88||p.x<=-82));
  const root=new Group();
  const layer=mountCorridorRoadsideLandmarks(root,{area:'i77',mobile:true});
  assert.ok(layer.stats.drawCalls<=22);
  assert.ok(layer.group.children.some(s=>s.children.some(n=>n.isInstancedMesh)));
  layer.update({x:88,z:548});
  const visible=layer.group.children.filter(c=>c.visible).length;
  assert.ok(visible>0&&visible<layer.stats.sites);
  layer.update({x:0,z:1800});
  assert.equal(layer.group.children.filter(c=>c.visible).length,0);
  layer.update({x:88,z:548});
  assert.ok(layer.group.children.some(c=>c.visible));
});
