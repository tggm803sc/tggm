import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {installDom} from './fixtures/headless-dom.js';
import {buildDistrict,carriagewayRects} from '../src/world/game/city.js';
import {buildCharlotteMcDowellPost,CHARLOTTE_MCDOWELL_POST as site} from '../src/world/game/charlotte-mcdowell-post.js';
import {buildSurfaceIndex,groundAt,stepFoot} from '../src/world/game/foot-physics.js';

const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const rectify=o=>({minX:o.x-o.w/2,maxX:o.x+o.w/2,minZ:o.z-o.d/2,maxZ:o.z+o.d/2});
const opts={quality:'android',settings:{mobile:true,detail:'low',propDensity:.6,dynamicLights:0}};

test('McDowell Post Office keeps the east-side carriageways and neighboring features clear',t=>{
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
  assert.ok(scene.uptownPlaza);
  assert.match(scene.civicPlaces.find(p=>p.id===site.id).text,/201 N McDowell St/);
});

test('from East End sidewalk to the directory and back stays paved and walkable',t=>{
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
    if(p===site.visitor)assert.ok(Math.abs(foot.y-.247)<.015);
  }
});

test('the welcome sign is unobstructed from the street',()=>{
  const {root}=buildCharlotteMcDowellPost({mobile:true});
  root.updateMatrixWorld(true);
  const sign=root.getObjectByName(site.id+'-street-sign');
  assert.match(sign.userData.tggSignText,/DOWNTOWN CHARLOTTE\s+POST OFFICE/);
  for(const z of [site.z-2,site.z,site.z+2]){
    const line=new THREE.Raycaster(new THREE.Vector3(site.entry.x+4,3.97,z),new THREE.Vector3(-1,0,0));
    assert.equal(line.intersectObject(root,true)[0]?.object,sign);
  }
});
