import assert from 'node:assert/strict';
import * as THREE from 'three';
import test from 'node:test';
import {buildCorridor} from '../src/world/game/corridor-scene.js';
import {buildRockHillFireMuseum, ROCK_HILL_FIRE_MUSEUM as site} from '../src/world/game/rock-hill-fire-museum.js';
import {buildSurfaceIndex,groundAt,stepFoot} from '../src/world/game/foot-physics.js';

const scene=buildCorridor({settings:{mobile:true,detail:'low'}});
const own=scene.colliders.filter(b=>b.tag?.startsWith(site.id+'-'));
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const world={surfaces:buildSurfaceIndex(scene.grounds),colliders:scene.colliders,bounds:scene.bounds};

test('museum vehicles, fixtures and frontage do not cross neighboring roads, props or world bounds',()=>{
  for(const kind of ['display-window','planter']){
    assert.equal(own.filter(b=>b.tag===site.id+'-'+kind).length,2);
  }
  for(const a of own)assert.ok(!scene.colliders.some(b=>!own.includes(b)&&overlap(a,b)),a.tag);
  assert.ok(own.every(b=>b.minX>scene.bounds.minX&&b.maxX<scene.bounds.maxX));
  assert.ok(scene.map.buildings.some(b=>b.label===site.label));
  assert.ok(scene.map.buildings.some(b=>b.label==='U.S. Post Office and Courthouse'));
  assert.ok(scene.map.zones.some(b=>b.label==='Fountain Park'));
  assert.ok(scene.civicPlaces.some(p=>p.action==='Read the fire museum exhibit board'));
  assert.ok(scene.civicPlaces.some(p=>p.id==='rock-hill-main-library'));
  assert.equal(own.filter(b=>b.tag.endsWith('-display-platform')).length,2);
  assert.ok(scene.weatherExclusions.some(r=>site.x>r.minX&&site.x<r.maxX&&site.z>r.minZ&&site.z<r.maxZ));
});
test('park path, threshold and exhibit are continuously paved and walkable both ways',()=>{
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
  travel(-1,0,552);assert.ok(Math.abs(p.x-site.walkTurn.x)<.05,JSON.stringify(p));
  travel(0,-1,500);assert.ok(Math.hypot(p.x-site.visitor.x,p.z-site.visitor.z)<.05,JSON.stringify(p));
  assert.ok(Math.abs(p.y-.14)<.01);
  travel(0,1,500);travel(1,0,552);
  assert.ok(Math.hypot(p.x-site.approach.x,p.z-site.approach.z)<.05);
});

test('museum name is readable in front of both doorway pilasters',()=>{
  const {root}=buildRockHillFireMuseum({mobile:true});
  root.updateMatrixWorld(true);
  const sign=root.getObjectByName(site.id+'-public-facade');
  assert.match(sign.userData.tggSignText,/ROCK HILL\s+FIRE MUSEUM/);
  for (const sample of [-1.35,0,1.35]){
    const line=new THREE.Raycaster(new THREE.Vector3(site.x+sample,4.03,site.entry.z+3),new THREE.Vector3(0,0,-1));
    assert.equal(line.intersectObject(root,true)[0]?.object,sign);
  }
});
