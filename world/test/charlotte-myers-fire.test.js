import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {installDom} from './fixtures/headless-dom.js';
import {buildDistrict,carriagewayRects} from '../src/world/game/city.js';
import {buildCharlotteMyersFire,CHARLOTTE_MYERS_FIRE as site} from '../src/world/game/charlotte-myers-fire.js';
import {buildSurfaceIndex,groundAt,stepFoot} from '../src/world/game/foot-physics.js';

const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const rectify=o=>({minX:o.x-o.w/2,maxX:o.x+o.w/2,minZ:o.z-o.d/2,maxZ:o.z+o.d/2});
const opts={quality:'android',settings:{mobile:true,detail:'low',propDensity:.6,dynamicLights:0}};

test('Myers Station keeps the east-side carriageways and neighboring features clear',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const scene=buildDistrict(opts);t.after(()=>scene.geo.dispose());
  const ours=scene.colliders.filter(b=>b.tag?.startsWith(site.id+'-'));
  const roads=carriagewayRects().map(rectify);
  assert.ok(ours.length>10);
  for(const b of [...ours,...scene.grounds.filter(b=>b.kind===site.id)]){
    assert.ok(!scene.colliders.some(c=>!ours.includes(c)&&overlap(c,b)),b.tag);
    assert.ok(!roads.some(c=>overlap(c,b)),b.tag);
  }
  assert.ok(scene.map.buildings.some(b=>b.label===site.label));
  assert.ok(scene.map.zones.some(b=>b.label===site.label));
  assert.ok(scene.map.buildings.some(b=>b.label==='UNC Charlotte · Rowe Arts'));
  assert.ok(scene.civicPlaces.some(p=>p.id==='charlotte-imaginon'));
  assert.ok(scene.civicPlaces.some(p=>p.id==='charlotte-mcdowell-post'));
  assert.ok(scene.uptownPlaza);
  assert.match(scene.civicPlaces.find(p=>p.id===site.id).text,/221 N Myers St/);
});

test('from East End sidewalk to the public board and back stays paved and walkable',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const scene=buildDistrict(opts);t.after(()=>scene.geo.dispose());
  const env={bounds:scene.bounds,colliders:scene.colliders,surfaces:buildSurfaceIndex(scene.grounds)};
  let foot={...site.approach,y:.22,vy:0,grounded:true};
  for(const p of [site.visitor,site.approach]){
    for(let i=0;i<520;i++){
      const dx=p.x-foot.x,dz=p.z-foot.z,dist=Math.hypot(dx,dz);
      if(dist<.06)break;
      foot=stepFoot(foot,{dirX:dx/dist,dirZ:dz/dist,speed:2.4},env,1/60);
      assert.ok(!foot.blocked&&foot.grounded,JSON.stringify(foot));
      assert.ok(groundAt(env.surfaces,foot.x,foot.z)?.top>=.22,JSON.stringify(foot));
    }
    assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.08,JSON.stringify({p,foot}));
    if(p===site.visitor)assert.ok(Math.abs(foot.y-.226)<.015);
  }
});

test('the welcome sign is unobstructed from the street',()=>{
  const {root}=buildCharlotteMyersFire({mobile:true});
  root.updateMatrixWorld(true);
  const sign=root.getObjectByName(site.id+'-facade');
  assert.match(sign.userData.tggSignText,/CHARLOTTE FIRE\s+STATION 1/);
  for(const z of [site.z-1,site.z,site.z+1]){
    const line=new THREE.Raycaster(new THREE.Vector3(site.front+4,4.69,z),new THREE.Vector3(-1,0,0));
    assert.equal(line.intersectObject(root,true)[0]?.object,sign);
  }
});

test('both apparatus displays keep the visitor walk open but block entry to the bays',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const scene=buildDistrict(opts);t.after(()=>scene.geo.dispose());
  const env={bounds:scene.bounds,colliders:scene.colliders,surfaces:buildSurfaceIndex(scene.grounds)};
  assert.equal(scene.colliders.filter(c=>c.tag===site.id+'-engine-body').length,1);
  assert.equal(scene.colliders.filter(c=>c.tag===site.id+'-ladder-body').length,1);
  for(const sign of [-1,1]){
    let foot={x:81.8,z:site.z+4.34*sign,y:.22,vy:0,grounded:true};
    for(let i=0;i<150&&!foot.blocked;i++)foot=stepFoot(foot,{dirX:-1,dirZ:0,speed:2.4},env,1/60);
    assert.ok(foot.blocked&&foot.x>site.front,JSON.stringify(foot));
  }
});
