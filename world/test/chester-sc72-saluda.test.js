import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {buildNeighbourhood} from '../src/world/game/chester.js';
import {SC72_LABEL,SC72_SPINE,SC72_TURN,SC72_TURN_LABEL} from '../src/world/game/chester-sc72-saluda.js';
import {lowrysDriveLane} from '../src/world/game/chester-us321-lowrys.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';

test('the Saluda Road lanes and local turnaround are drivable from the original Cochran apron',()=>{
  const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  assert.deepEqual(SC72_SPINE[0],{x:874,z:36});
  assert.deepEqual(SC72_SPINE.at(-1),SC72_TURN[0]);
  assert.ok(SC72_SPINE.some(p=>p.x===SC72_TURN.at(-1).x&&p.z===SC72_TURN.at(-1).z));
  assert.ok(scene.map.roads.some(r=>r.label==='J.A. Cochran Bypass / SC-9 connection'&&r.from.x===874));
  assert.ok(scene.map.roads.some(r=>r.label===SC72_LABEL&&r.from.z<-100));
  assert.equal(scene.root.getObjectByName('sc72-saluda-return').userData.tggSignText,'SC 72 SOUTH\nCOCHRAN BYPASS');
  scene.root.updateMatrixWorld(true);
  const pavement=[SC72_LABEL,SC72_TURN_LABEL].map(n=>scene.root.getObjectByName(n));
  assert.ok(pavement.every(m=>m?.isMesh));
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(const [p,side] of [[SC72_SPINE,2.05],[SC72_SPINE,-2.05],[SC72_TURN,0]]){
    const lane=lowrysDriveLane(p,side);
    for(let i=0;i<lane.length-1;i++){
      const q=lane[i],v=lane[i+1],heading=Math.atan2(v.x-q.x,v.z-q.z);
      ray.ray.origin.set(q.x,3,q.z);
      assert.ok(ray.intersectObjects(pavement,false).some(h=>h.point.y>.09),JSON.stringify(q));
      assert.ok(scene.grounds.some(g=>[SC72_LABEL,SC72_TURN_LABEL].includes(g.tag)&&g.minX<=q.x&&g.maxX>=q.x&&g.minZ<=q.z&&g.maxZ>=q.z));
      const pose=resolveVehicleFootprint({...q,heading,speed:6},scene.colliders,{radius:1,halfLength:1.65});
      assert.ok(Math.hypot(pose.x-q.x,pose.z-q.z)<.01,JSON.stringify({q,pose}));
      assert.ok(q.x>scene.bounds.minX+2&&q.x<scene.bounds.maxX-2&&q.z>scene.bounds.minZ+2&&q.z<scene.bounds.maxZ-2);
    }
  }
});
