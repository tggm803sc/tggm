import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { garageVehicles, styleGarageVehicle } from '../src/world/garage.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { applyPlayerVehicleStyle } from '../src/world/game/player-vehicle-style.js';

test('garage accepts only owned vehicle and fixed styles, preserving cash and other vehicles', () => {
  const { save } = createCareerSave({ profile: { id:'style-qa', name:'Style QA', careerId:'music-producer', cash:75 } });
  const vehicle = garageVehicles(save)[0];
  assert.equal(styleGarageVehicle(save,'unknown-vehicle','rim','bronze'),null);
  assert.equal(styleGarageVehicle(save,vehicle.id,'paint','bronze'),null);
  assert.equal(styleGarageVehicle(save,vehicle.id,'neon','arbitrary-css'),null);
  const rim = styleGarageVehicle(save,vehicle.id,'rim','bronze').save;
  const neon = styleGarageVehicle(rim,vehicle.id,'neon','violet').save;
  const mem = new Map();
  const storage = { getItem:k=>mem.get(k) ?? null, setItem:(k,v)=>mem.set(k,v), removeItem:k=>mem.delete(k) };
  assert.ok(writeSave(neon,storage).ok);
  const loaded = loadSave(neon.slot || 'slot-1',storage);
  assert.ok(loaded);
  const actual = loaded.save || loaded;
  assert.deepEqual(garageVehicles(actual)[0].style,{rim:'bronze',neon:'violet'});
  assert.equal(actual.profile.cash,save.profile.cash);
});

test('only rim material is tinted; desktop neon is single, disposable and never allocated on Low', () => {
  const mesh = new THREE.Group();
  mesh.userData.rimMaterial = new THREE.MeshStandardMaterial({color:'#889999'});
  mesh.userData.paint = new THREE.MeshStandardMaterial({color:'#331155'});
  const dims = {width:1.8,length:4.5};
  const style = {rim:'bronze',neon:'violet'};
  applyPlayerVehicleStyle(mesh,style,dims,false);
  assert.equal(mesh.children.length,0);
  assert.equal(mesh.userData.rimMaterial.color.getHexString(),'a77849');
  assert.equal(mesh.userData.paint.color.getHexString(),'331155');
  applyPlayerVehicleStyle(mesh,style,dims,true);
  const glow = mesh.userData.streetNeon;
  assert.equal(mesh.children.length,1);
  assert.equal(glow.userData.vehicleGroundEffect,true);
  applyPlayerVehicleStyle(mesh,{...style,neon:'cyan'},dims,true);
  assert.equal(glow,mesh.userData.streetNeon);
  let disposed = 0;
  glow.geometry.addEventListener('dispose',()=>disposed++);
  glow.material.addEventListener('dispose',()=>disposed++);
  applyPlayerVehicleStyle(mesh,{},dims,false);
  assert.equal(mesh.children.length,0);
  assert.equal(disposed,2);
  assert.equal(mesh.userData.rimMaterial.color.getHexString(),'889999');
});
