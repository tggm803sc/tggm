import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor, CORRIDOR_LANDMARKS } from '../src/world/game/corridor-scene.js';
import { buildDistrict } from '../src/world/game/city.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { buildStudio } from '../src/world/game/studio.js';
import { venueById } from '../src/world/venues.js';

// Scene signage has a canvas API, although this suite only reads geometry.
globalThis.document ??= { createElement:()=>{
  const canvas={width:1,height:1,style:{}};
  canvas.getContext=()=>new Proxy({}, {get(target,key){
    if(key==='canvas') return canvas;
    if(key==='measureText') return ()=>({width:12});
    if(key==='createLinearGradient'||key==='createRadialGradient') return ()=>({addColorStop(){}});
    if(key==='getImageData') return ()=>({data:new Uint8ClampedArray(4),width:1,height:1});
    return target[key] ?? (()=>{});
  }});
  return canvas;
} };

const park = (x,z) => ({x,z});
const names = rows => rows.map(node=>node.name);

test('Uptown and Studio Row reuse the original carriageway, with a dry/far early out and disposal on Mobile Low',()=>{
  const scene=buildDistrict({quality:'android',settings:{detail:'low',mobile:true,propDensity:0,dynamicLights:0}});
  const {root,nextgenDressing,setStreetLife,nextgenReflectors}=scene;
  const nextgen=()=>root.getObjectByName('nextgen-studio-row');
  const studio=park(-124,-105.5);
  assert.equal(nextgen(),undefined);
  assert.deepEqual(nextgenReflectors(studio),[]);
  const afterline=park(-40,-105.5), violetSwitch=park(124,-105.5);
  for (const camera of [studio,afterline,violetSwitch]) {
    nextgenDressing.setState({enabled:true,wetness:.82,hour:22,camera});
    assert.equal(nextgen().visible,true);
    assert.deepEqual(names(nextgenReflectors(camera)),['carriageways']);
  }
  const strip=nextgen().getObjectByName('nextgen-emissive-rim-strips');
  const sheen=nextgen().getObjectByName('nextgen-pavement-light-streaks');
  assert.equal(strip.count,12);
  assert.ok(strip.material.color.r>1.4);
  assert.ok(sheen.visible && sheen.material.opacity>.4);
  assert.equal(nextgen().children.filter(c=>c.isPointLight).length,1);
  const far=park(20,130);
  nextgenDressing.setState({enabled:true,wetness:.82,hour:22,camera:far});
  assert.equal(nextgen().visible,false);
  assert.deepEqual(nextgenReflectors(far),[]);
  nextgenDressing.setState({enabled:true,wetness:0,hour:12,camera:studio});
  assert.equal(sheen.visible,false);
  assert.ok(strip.material.color.r<.5);
  assert.deepEqual(nextgenReflectors(studio),[]);
  assert.equal(typeof setStreetLife,'function');
  const released=[];
  for(const [id,resource] of Object.entries({strip:strip.geometry,sheen:sheen.geometry,map:sheen.material.map})) {
    resource.addEventListener('dispose',()=>released.push(id));
  }
  nextgenDressing.setState({enabled:false});
  assert.equal(nextgen(),undefined);
  assert.deepEqual(released.sort(),['map','sheen','strip']);
});

test('Exit 78 reflections belong to the existing asphalt, not a duplicate road or relocated sign',()=>{
  const scene=buildCorridor();
  const {root,nextgenDressing,nextgenReflectors}=scene;
  const marker=root.getObjectByName('chester-exit-78-exit');
  const camera=park(CORRIDOR_LANDMARKS.exit84.x,CORRIDOR_LANDMARKS.exit84.z+7);
  const counts=[scene.colliders.length,scene.map.roads.length,scene.grounds.length];
  assert.ok(marker);
  assert.equal(root.getObjectByName('nextgen-exit-78'),undefined);
  nextgenDressing.setState({enabled:true,wetness:.92,hour:21,camera});
  const named=names(nextgenReflectors(camera));
  assert.deepEqual(named,['i77-southbound-pbr-asphalt','exit-78-pbr-ramp','sc9-return-ramp']);
  assert.ok(nextgenReflectors(camera).every(node=>node.material===scene.roads[0]));
  assert.deepEqual([scene.colliders.length,scene.map.roads.length,scene.grounds.length],counts);
  assert.equal(marker.position.z,CORRIDOR_LANDMARKS.exit84.z);
  assert.deepEqual(nextgenReflectors(park(25,480)),[]);
  nextgenDressing.dispose();
  assert.equal(root.getObjectByName('nextgen-exit-78'),undefined);
});

test('real Studio 808 and Uptown room maps opt into dry polished floors; unrelated rooms do not',()=>{
  const studios=[...['studio-808','afterline','violet-switch'].map(id=>buildInterior(venueById(id))),buildStudio()];
  for(const scene of studios) {
    const {root,nextgenDressing,nextgenReflectors}=scene;
    const actualFloor=root.children.find(node=>node.name.endsWith('-polished-floor'));
    const original=actualFloor.material.roughness;
    const fixtureCount=root.children.length, colliderCount=scene.colliders.length;
    assert.deepEqual(nextgenReflectors(),[]);
    nextgenDressing.setState({enabled:true,wetness:0,hour:13});
    assert.equal(actualFloor.material.roughness,.36);
    assert.deepEqual(nextgenReflectors(),[actualFloor]);
    const layer=root.children.find(node=>node.name.startsWith('nextgen-'));
    assert.equal(layer.children.filter(node=>node.isPointLight).length,2);
    assert.ok(layer.getObjectByName('nextgen-pavement-light-streaks').material.opacity<.2);
    nextgenDressing.setState({enabled:false});
    assert.equal(actualFloor.material.roughness,original);
    assert.equal(root.children.length,fixtureCount);
    assert.equal(scene.colliders.length,colliderCount);
  }
  const unrelated=buildInterior(venueById('the-vault'));
  assert.equal(unrelated.nextgenDressing,null);
  assert.equal(unrelated.nextgenReflectors,undefined);
});

test('live Studio Row shafts peak at golden hour, respect location and budget, and wet glare varies with viewpoint',()=>{
  const scene=buildDistrict({settings:{detail:'low',mobile:true,propDensity:0,dynamicLights:0}});
  const {root,nextgenDressing}=scene;
  const camera={x:-124,y:1.2,z:-96};
  assert.equal(root.getObjectByName('nextgen-golden-hour-sunbeams'),undefined);
  nextgenDressing.setState({enabled:true,wetness:0,hour:18.15,camera});
  const shaft=root.getObjectByName('nextgen-golden-hour-sunbeams');
  const sheen=root.getObjectByName('nextgen-pavement-light-streaks');
  assert.ok(shaft.visible && shaft.material.opacity>.26);
  assert.ok(shaft.geometry.getAttribute('position').count<=48);
  assert.equal(shaft.material.depthWrite,false);
  assert.equal(sheen.visible,false);
  nextgenDressing.setState({enabled:true,wetness:.9,hour:22,camera});
  const low=sheen.material.opacity;
  assert.equal(shaft.visible,false);
  assert.ok(low>.3);
  nextgenDressing.setState({enabled:true,wetness:.9,hour:22,camera:{...camera,y:25}});
  assert.ok(sheen.material.opacity<low);
  nextgenDressing.setState({enabled:true,hour:18.15,camera:{x:30,y:2,z:120}});
  assert.equal(shaft.visible,false);
  let released=0;
  for(const resource of [shaft.material,shaft.material.map,shaft.geometry])resource.addEventListener('dispose',()=>released++);
  nextgenDressing.setState({enabled:false});
  assert.equal(released,3);
  assert.equal(root.getObjectByName(shaft.name),undefined);
});
