import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { EXOTIC_STYLE_OPTIONS, normalizeExoticCarStyle } from '../src/world/exotic-style.js';
import { applyExoticCarStyle } from '../src/world/game/exotic-car-style.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';

const {restore}=installDom();
after(restore);

test('exotic cosmetics use bounded, stable IDs for saves',()=>{
  assert.deepEqual(normalizeExoticCarStyle({wrap:'untrusted',neon:'ice-blue',camber:7}),
    {wrap:'stock',neon:'ice-blue',camber:'stock'});
  assert.deepEqual(normalizeExoticCarStyle(null),{wrap:'stock',neon:'off',camber:'stock'});
  for(const [axis,options] of Object.entries(EXOTIC_STYLE_OPTIONS)){
    for(const {id} of options)assert.equal(normalizeExoticCarStyle({[axis]:id})[axis],id);
    assert.equal(new Set(options.map(({id})=>id)).size,options.length);
  }
});

test('coupe wraps use actual body and panel vertices; test glass stays untouched and factory paint is recoverable',()=>{
  const mesh=buildVehicle('sports-coupe',{paint:'#294441'});
  mesh.position.set(82,1.5,15);
  mesh.rotation.y=1.1;
  const paint=mesh.userData.paint;
  const initial=paint.color.getHexString();
  const panelMeshes=[];
  const other=[];
  mesh.traverse(node=>{
    if(!node.geometry)return;
    if(node.material===paint)panelMeshes.push(node);
    else other.push([node,node.geometry.getAttribute('color')]);
  });
  assert.ok(panelMeshes.length>=3,'includes body and hinged panels');
  applyExoticCarStyle(mesh,{wrap:'midnight-stripe'});
  const samples=panelMeshes.flatMap(({geometry})=>Array.from(geometry.getAttribute('color').array).slice(0,12));
  assert.equal(paint.vertexColors,true);
  assert.ok(samples.length>=36);
  applyExoticCarStyle(mesh,{wrap:'carolina-duotone'});
  const changed=panelMeshes.flatMap(({geometry})=>Array.from(geometry.getAttribute('color').array).slice(0,12));
  assert.notDeepEqual(changed,samples);
  for(const [node,attr] of other)assert.equal(node.geometry.getAttribute('color'),attr);
  applyExoticCarStyle(mesh,{wrap:'stock'});
  assert.equal(paint.color.getHexString(),initial);
  assert.equal(paint.vertexColors,false);
  for(const {geometry} of panelMeshes)assert.equal(geometry.getAttribute('color'),undefined);
});

test('neon reuses three cheap meshes and camber leaves the steer and spin axes alone',()=>{
  const mesh=buildVehicle('sports-coupe');
  const wheels=mesh.userData.motionRig.wheels;
  wheels.forEach(wheel=>{wheel.mount.rotation.y=.4;wheel.spin.rotation.x=-1.2;});
  applyExoticCarStyle(mesh,{neon:'hot-violet',camber:'show'});
  const tubes=mesh.getObjectByName('sonata-underbody-tubes');
  const glow=mesh.getObjectByName('sonata-underbody-glow');
  assert.equal(tubes.children.length,2);
  assert.equal(glow.material.color.getHex(),0xe647ff);
  assert.equal(glow.visible,true);
  wheels.forEach(wheel=>{
    assert.ok(Math.abs(Math.abs(wheel.mount.rotation.z)-Math.PI/45)<1e-9);
    assert.equal(Math.sign(wheel.mount.rotation.z),wheel.side);
    assert.equal(wheel.mount.rotation.y,.4);
    assert.equal(wheel.spin.rotation.x,-1.2);
  });
  applyExoticCarStyle(mesh,{neon:'molten-gold',camber:'sport'});
  assert.equal(mesh.getObjectByName('sonata-underbody-glow'),glow);
  assert.equal(glow.material.color.getHex(),0xffac43);
  applyExoticCarStyle(mesh,{neon:'off',camber:'stock'});
  assert.equal(glow.visible,false);
  assert.equal(tubes.visible,false);
  assert.ok(wheels.every(wheel=>wheel.mount.rotation.z===0));
});
