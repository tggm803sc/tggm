import assert from 'node:assert/strict';
import * as THREE from 'three';
import test from 'node:test';
import {buildCorridor} from '../src/world/game/corridor-scene.js';
import {ROCK_HILL_LIBRARY as site} from '../src/world/game/rock-hill-main-library.js';
import {buildSurfaceIndex,groundAt,stepFoot} from '../src/world/game/foot-physics.js';

const scene=buildCorridor({settings:{mobile:true,detail:'low'}});
const own=scene.colliders.filter(b=>b.tag?.startsWith(site.id+'-'));
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const world={surfaces:buildSurfaceIndex(scene.grounds),colliders:scene.colliders,bounds:scene.bounds};

test('library shelves, furniture and frontage do not cross neighboring roads, props or world bounds',()=>{
  for(const kind of ['stack','reading-table','window','entrance-jamb']){
    assert.equal(own.filter(b=>b.tag===site.id+'-'+kind).length,2);
  }
  for(const a of own)assert.ok(!scene.colliders.some(b=>!own.includes(b)&&overlap(a,b)),a.tag);
  assert.ok(site.clearing.minX>scene.bounds.minX&&site.clearing.maxX<scene.bounds.maxX);
  assert.ok(scene.map.buildings.some(b=>b.label===site.label));
  assert.ok(scene.map.buildings.some(b=>b.label==='U.S. Post Office and Courthouse'));
  assert.ok(scene.map.zones.some(b=>b.label==='Fountain Park'));
  assert.equal(scene.civicPlaces[0].action,'Read the Main Library welcome board');
  assert.ok(scene.weatherExclusions.some(r=>site.x>r.minX&&site.x<r.maxX&&site.z>r.minZ&&site.z<r.maxZ));
});
test('park path, threshold and reading room are continuously paved and walkable both ways',()=>{
  assert.ok(scene.grounds.some(g=>g.tag==='old-town-park-plaza'&&site.approach.z>=g.minZ&&site.approach.z<=g.maxZ));
  scene.root.updateMatrixWorld(true);
  const embankment=scene.root.getObjectByName('i77-overpass-640-embankments');
  assert.ok(embankment);
  const sight=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  let p={...site.approach,y:.113,grounded:true,vy:0};
  const travel=(dirX,dirZ,steps)=>{
    for(let i=0;i<steps;i++){
      p=stepFoot(p,{dirX,dirZ,speed:2.4},world,1/60);
      assert.ok(!p.blocked&&p.grounded,JSON.stringify(p));
      assert.ok(groundAt(world.surfaces,p.x,p.z).top>=.107,JSON.stringify(p));
      sight.ray.origin.set(p.x,7,p.z);
      assert.equal(sight.intersectObject(embankment,false).length,0,JSON.stringify(p));
    }
  };
  travel(-1,0,812);assert.ok(Math.abs(p.x-site.walkTurn.x)<.05,JSON.stringify(p));
  travel(0,1,486);assert.ok(Math.hypot(p.x-site.visitor.x,p.z-site.visitor.z)<.05,JSON.stringify(p));
  assert.ok(Math.abs(p.y-.136)<.01);
  travel(0,-1,486);travel(1,0,812);
  assert.ok(Math.hypot(p.x-site.approach.x,p.z-site.approach.z)<.05);
});
