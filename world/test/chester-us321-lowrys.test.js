import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {buildNeighbourhood} from '../src/world/game/chester.js';
import {LOWRYS_SPINE,LOWRYS_TURN,lowrysDriveLane} from '../src/world/game/chester-us321-lowrys.js';
import {planChesterDowntown} from '../src/world/geo/chester-downtown.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';
test('signed Lowrys approach and turnaround connect to Chester without a bounds or collision seam',()=>{
  const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const first=LOWRYS_SPINE[0];
  const york=planChesterDowntown().find(r=>r.label==='York Street'&&Math.hypot(r.to.x-first.x,r.to.z-first.z)<.02);
  assert.ok(york);
  assert.ok(scene.map.roads.some(r=>r.label.includes('US-321')&&Math.hypot(r.from.x-first.x,r.from.z-first.z)<.02));
  assert.equal(scene.root.getObjectByName('us321-northbound-sign').userData.tggSignText,'US 321 NORTH\nLOWRYS · YORK');
  assert.equal(scene.root.getObjectByName('us321-southbound-sign').userData.tggSignText,'US 321 SOUTH\nCHESTER');
  assert.ok(scene.root.getObjectByName('lowrys-instanced-pine-canopy').isInstancedMesh);
  scene.root.updateMatrixWorld(true);
  const paved=['US-321 · Lowrys Highway','Lowrys local turnaround','chester-downtown-osm-road-surface'].map(name=>scene.root.getObjectByName(name));
  assert.ok(paved.every(m=>m?.isMesh));
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(const [path,side] of [[LOWRYS_SPINE,2.2],[LOWRYS_SPINE,-2.2],[LOWRYS_TURN,0]]){
    const lane=lowrysDriveLane(path,side);
    for(let i=0;i<lane.length-1;i++){
      const {x,z}=lane[i],n=lane[i+1]; const heading=Math.atan2(n.x-x,n.z-z);
      assert.ok(x-1.2>scene.bounds.minX&&x+1.2<scene.bounds.maxX&&z-1.8>scene.bounds.minZ&&z+1.8<scene.bounds.maxZ);
      assert.ok(scene.grounds.some(g=>g.tag?.includes('Lowrys')&&g.tag!=='lowrys-verge'&&g.minX<=x&&g.maxX>=x&&g.minZ<=z&&g.maxZ>=z));
      ray.ray.origin.set(x,3,z);
      assert.ok(ray.intersectObjects(paved,false).length>0,JSON.stringify({x,z,side}));
      const pose=resolveVehicleFootprint({x,z,heading,speed:7},scene.colliders,{radius:1,halfLength:1.75});
      assert.ok(Math.hypot(pose.x-x,pose.z-z)<.01,JSON.stringify({x,z,pose}));
    }
  }
  for(const tile of scene.grounds.filter(g=>g.tag==='lowrys-verge'))assert.ok(tile.top<0);
});
