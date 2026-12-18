import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { applyVehicleLivery, vehicleLiveryState } from '../src/world/game/vehicle-livery.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';

const wrap = {pattern:'numbered',primary:'#133B64',accent:'#ffb931',number:43};
const attr = 'tggWrapPosition';
const paintNodes = rig => {
  const nodes = [];
  rig.traverse(node => { if (node.isMesh && node.geometry.getAttribute(attr)) nodes.push(node); });
  return nodes;
};

test('fit, edit and remove independently without changing original stock material, geometry, or draw count', () => {
  const stock = new THREE.MeshPhysicalMaterial({color:'#b4aa99', roughness:.35, clearcoat:.7});
  const shared = new THREE.BoxGeometry(.8,1,2);
  const rig = new THREE.Group();
  const aside = new THREE.Mesh(shared,stock);
  const trim = new THREE.Mesh(shared,new THREE.MeshStandardMaterial());
  const nose = new THREE.Mesh(shared,stock), rear = new THREE.Mesh(shared,stock);
  nose.position.z = 1;
  rear.position.z = -1;
  rig.add(nose,rear,trim);
  rig.userData.paint=stock;
  assert.equal(applyVehicleLivery(rig,wrap),true);
  const fitted = nose.material;
  const geometry = nose.geometry;
  assert.notEqual(fitted,stock);
  assert.equal(rear.material,fitted);
  assert.equal(fitted.roughness,.35);
  assert.equal(fitted.clearcoat,.7);
  assert.notEqual(geometry,shared);
  assert.equal(shared.getAttribute(attr),undefined);
  assert.equal(trim.geometry,shared);
  assert.equal(aside.material,stock);
  assert.equal(stock.color.getHexString(),'b4aa99');
  assert.equal(rig.children.length,3);
  assert.equal(nose.geometry.getAttribute(attr).count,shared.getAttribute('position').count);
  assert.deepEqual(vehicleLiveryState(rig),{livery:{...wrap,primary:'#133b64'},surfaces:2});
  assert.equal(applyVehicleLivery(rig,{...wrap,accent:'#z00000'}),false);
  stock.clearcoat=.91;
  assert.equal(applyVehicleLivery(rig,{...wrap,pattern:'sweep'}),true);
  assert.equal(nose.geometry,geometry);
  assert.equal(nose.material,fitted);
  assert.equal(fitted.clearcoat,.91);
  assert.equal(vehicleLiveryState(rig).livery.pattern,'sweep');
  assert.equal(applyVehicleLivery(rig,null),true);
  assert.equal(nose.material,stock);
  assert.equal(nose.geometry,shared);
  assert.equal(vehicleLiveryState(rig),null);
  assert.equal(applyVehicleLivery(rig,null),false);
});

test('stock cars, adjacent shells and a truck use finite continuous paint coordinates', t => {
  const dom = installDom();
  t.after(() => dom.restore());
  for (const id of ['family-sedan','compact-sedan','performance-sedan','sports-coupe','muscle-car','suv','pickup','cargo-van']) {
    const rig = buildVehicle(id);
    assert.equal(applyVehicleLivery(rig,wrap),true,id);
    const surfaces = paintNodes(rig);
    assert.ok(surfaces.length>0,id);
    for (const node of surfaces) {
      for (const n of node.geometry.getAttribute(attr).array) assert.ok(Number.isFinite(n) && Math.abs(n) < 1.0001,id);
    }
    assert.equal(applyVehicleLivery(rig,null),true);
    assert.equal(paintNodes(rig).length,0,id);
  }
});

test('shader hook attaches uniforms, supports existing vehicle compile hooks, and follows paint disposal', () => {
  const rig = new THREE.Group();
  const stock = new THREE.MeshPhysicalMaterial({color:'#010203'});
  stock.onBeforeCompile = shader => { shader.uniforms.prior={value:1}; };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(),stock);
  rig.add(mesh);rig.userData.paint=stock;
  assert.equal(applyVehicleLivery(rig,wrap),true);
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>',uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vTggWrap = tggWrapPosition/);
  assert.match(shader.fragmentShader,/diffuseColor.rgb = tggWrapPigment/);
  assert.equal(shader.uniforms.prior.value,1);
  assert.equal(shader.uniforms.tggWrapNumber.value,43);
  assert.equal(shader.uniforms.tggWrapPattern.value,4);
  applyVehicleLivery(rig,{...wrap,number:100,pattern:'two-tone'});
  assert.equal(shader.uniforms.tggWrapNumber.value,99);
  assert.equal(shader.uniforms.tggWrapPattern.value,3);
  mesh.material.dispose();
  assert.equal(mesh.material,stock);
  assert.equal(vehicleLiveryState(rig),null);
});
