import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {applyWetness} from '../src/world/reality/surfaces.js';
const create=tags=>{const m=new THREE.MeshStandardMaterial({color:'#c8c8c8',roughness:.96,metalness:.02,envMapIntensity:1});Object.assign(m.userData,tags);return m;};
const values=m=>[...m.color.toArray(),m.roughness,m.metalness,m.envMapIntensity];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,JSON.stringify([a,b]));
test('actual Three wet response and split surface/reflection calls; dry restoration exact',()=>{
 const a=create({tggTravelRoad:true,tggChesterRoad:true}),dry=values(a);
 applyWetness([a],.84,{surface:true,reflection:false});
 applyWetness([a],.84,{surface:false,reflection:true});
 const got=values(a),scale=1-.30*.84;
 for(let i=0;i<3;i++)near(got[i],dry[i]*scale);
 near(got[3],.96-(.96-.28)*.84);near(got[4],.02+(.04-.02)*.84);near(got[5],1+(1.50-1)*.84);
 applyWetness([a],0);assert.deepEqual(values(a),dry);a.dispose();
});
test('actual non-Chester travel and all other materials unchanged',()=>{
 for(const tags of [{tggTravelRoad:true},{tggChesterRoad:true},{}, {tggTravelRoad:true,tggChesterRoad:1}]){
  const a=create(tags),dry=values(a);
  applyWetness([a],.84);
  const got=values(a);
  for(let i=0;i<3;i++)near(got[i],dry[i]*(1-.38*.84));
  near(got[3],.96-(.96-.34)*.84);near(got[4],.02+(.22-.02)*.84);near(got[5],1+(1.35-1)*.84);
  applyWetness([a],0);assert.deepEqual(values(a),dry);a.dispose();
 }
});