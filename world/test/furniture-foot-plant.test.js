import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Group, Vector3, Quaternion } from 'three';
import { createFurnitureFootPlant } from '../src/world/game/furniture-foot-plant.js';

function legs() {
  const root = new Group();
  const model = new Group();
  root.add(model);
  const rig = ['Left', 'Right'].map((name, index) => {
    const upper = new Bone(), lower = new Bone(), foot = new Bone();
    upper.name = name+'UpLeg'; lower.name = name+'Leg'; foot.name = name+'Foot';
    upper.position.set(index ? 0.13 : -0.13, 0.89, 0);
    lower.position.set(0, -0.4, 0);
    foot.position.set(0, -0.4, 0);
    model.add(upper); upper.add(lower); lower.add(foot);
    return { upper, lower, foot };
  });
  return { root, model, rig };
}
const seat = { colliderTag:'sofa', x: 2, z: 3, heading: Math.PI/2 };

test('both authored feet settle forward of the cushion and face the furniture heading', () => {
  const { root, model, rig } = legs();
  root.position.set(2,0,3);
  const plant = createFurnitureFootPlant({root,model,seat,floorY:0});
  assert.ok(plant);
  root.position.y = -0.34;
  root.rotation.y = seat.heading;
  plant.moveBody(root.position,1);
  assert.ok(Math.abs(root.position.x-2.16)<0.0001);
  rig[0].upper.rotation.x = -0.8;
  rig[1].upper.rotation.x = -1.4;
  plant.apply(1);
  for (const {foot,lower} of rig) {
    const ankle = foot.getWorldPosition(new Vector3());
    assert.ok(Math.abs(ankle.x-2.56)<0.002, 'foot forward of cushion');
    assert.ok(Math.abs(ankle.y-0.11)<0.002, 'ankle above floor equally');
    assert.ok(lower.getWorldPosition(new Vector3()).x>2.30, 'knees bend forward');
    assert.ok(foot.getWorldQuaternion(new Quaternion()).angleTo(root.quaternion)<0.001, 'flat planted foot');
  }
  assert.ok(Math.abs(rig[0].foot.getWorldPosition(new Vector3()).z - rig[1].foot.getWorldPosition(new Vector3()).z) >0.25);
});

test('unsupported chairs and rigs stay on their existing pose; no foot pull at the start of the blend', () => {
  const { root, model, rig } = legs();
  assert.equal(createFurnitureFootPlant({root,model,seat:{...seat,colliderTag:'chair'},floorY:0}),null);
  assert.equal(createFurnitureFootPlant({root,model:new Group(),seat,floorY:0}),null);
  const plant=createFurnitureFootPlant({root,model,seat,floorY:0});
  const before=rig.map(({foot})=>foot.getWorldPosition(new Vector3()).toArray());
  plant.apply(0.03);
  assert.deepEqual(rig.map(({foot})=>foot.getWorldPosition(new Vector3()).toArray()),before);
});
