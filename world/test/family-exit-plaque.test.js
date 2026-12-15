import test from 'node:test';
import assert from 'node:assert/strict';
import { familyExitPlaqueTexture } from '../src/world/game/family-exit-plaque.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';

test('exit lettering is identical without a DOM or with an unusable canvas',()=>{
  const front=familyExitPlaqueTexture('FRONT DOOR','CHESTER STREET');
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(){throw Error('Canvas should not be used');}}});
  try {
    const withStub=familyExitPlaqueTexture('FRONT DOOR','CHESTER STREET');
    const garage=familyExitPlaqueTexture('GARAGE','FAMILY CAR');
    assert.deepEqual(withStub.image.data, front.image.data);
    assert.notDeepEqual(garage.image.data, front.image.data);
    const visible=(t)=>t.image.data.some((r,i,a)=>i%4===0&&r===243&&a[i+1]===217&&a[i+2]===175);
    assert.ok(visible(garage)&&visible(front));
  } finally {
    if(descriptor) Object.defineProperty(globalThis,'document',descriptor); else delete globalThis.document;
  }
});

test('the real family home gives both existing plaque meshes a labelled map',()=>{
  const {root}=buildFamilyHome();
  for(const name of ['family-home-garage-plaque','family-home-front-door-plaque']) {
    const mesh=root.getObjectByName(name);
    assert.equal(mesh?.material?.map?.isDataTexture,true,name);
    assert.equal(mesh.geometry.parameters.width,1.06);
    assert.equal(mesh.geometry.parameters.height,0.36);
  }
});
