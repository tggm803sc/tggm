import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Raycaster } from 'three';
import { chesterPlantGeometry } from '../src/world/game/chester-vegetation.js';
import { buildChesterThresholdView, buildNeighbourhood } from '../src/world/game/chester.js';

const options={settings:{mobile:true,detail:'low',dynamicLights:0}};
const inside=buildChesterThresholdView(options).root;
const outside=buildNeighbourhood(options).root;

test('Carolina planting prototypes have colored branching trunks, crown detail and compact distant meshes',()=>{
  for(const id of ['oak','pine','shrub','grass']){
    const mesh=chesterPlantGeometry(id);
    const p=mesh.attributes.position;
    const c=mesh.attributes.color;
    assert.ok(c.count===p.count&&new Set(c.array).size>75,id+' has shaded individual surfaces');
    assert.ok(mesh.boundingBox.min.y<=.005 && mesh.boundingBox.max.y>.16, id+' planted at ground plane');
    if(id==='oak'||id==='pine'){
      const coarse=chesterPlantGeometry(id,{distant:true});
      assert.ok(p.count>coarse.attributes.position.count*1.65,id+' distant geometry sheds detail');
      const branchHeights=new Set();
      for(let i=0;i<p.count;i++) if(p.getY(i)>.05&&p.getY(i)<.69&&Math.hypot(p.getX(i),p.getZ(i))>.055) branchHeights.add(Math.round(p.getY(i)*80));
      assert.ok(branchHeights.size>8,id+' branches at nonuniform heights, not a ring of cones');
    }
  }
});

test('foliage is shared without moving on leaving home and stays within a bounded draw and triangle count',()=>{
  const names=['chester-lot-canopies','chester-lot-pines','chester-horizon-oaks','chester-horizon-pines'];
  let triangles=0;
  for(const name of names){
    const a=inside.getObjectByName(name),b=outside.getObjectByName(name);
    assert.ok(a?.isInstancedMesh && b?.isInstancedMesh && a.count===b.count,name);
    assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array,name+' moved at scene transition');
    triangles+=a.geometry.attributes.position.count*a.count/3;
  }
  const groundcover = inside.getObjectByName('chester-lot-groundcover');
  assert.deepEqual(groundcover.geometry.attributes.position.array,
    outside.getObjectByName('chester-lot-groundcover').geometry.attributes.position.array);
  triangles+=groundcover.geometry.attributes.position.count/3;
  assert.ok(triangles<95_000,`bounded botanical mesh budget (${triangles} triangles)`);
});

test('Market and Chester Counter boards are not occluded by old eaves or canopy at standing height',()=>{
  for(const root of [inside,outside]){
    root.updateMatrixWorld(true);
    for(const id of ['chester-market','chester-counter']){
      const sign=root.getObjectByName('chester-sign-'+id);
      const wp=sign.getWorldPosition(new Vector3());
      const width=sign.geometry.parameters.width,height=sign.geometry.parameters.height;
      const observer=new Vector3(0,1.60,10.36);
      for(const [u,v] of [[-.37,-.32],[.37,-.32],[0,0],[-.37,.32],[.37,.32]]){
        const target=wp.clone().add(new Vector3(u*width,v*height,0));
        const along=target.clone().sub(observer);
        const ray=new Raycaster(observer,along.clone().normalize(),0.01,along.length()+.004);
        const hit=ray.intersectObject(root,true)[0]?.object?.name;
        assert.equal(hit,sign.name,`${id} (${u},${v}) is obscured by ${hit}`);
      }
    }
  }
});
