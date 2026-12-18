import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { buildDistrict, carriagewayRects } from '../src/world/game/city.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';
import { UNC_CHARLOTTE_CAMPUS as campus } from '../src/world/game/unc-charlotte-campus.js';
const overlaps=(x,y)=>x.minX<y.maxX&&y.minX<x.maxX&&x.minZ<y.maxZ&&y.minZ<x.maxZ;
const roadBox=o=>({minX:o.x-o.w/2,maxX:o.x+o.w/2,minZ:o.z-o.d/2,maxZ:o.z+o.d/2});
const opts={quality:'android',settings:{mobile:true,detail:'low',propDensity:.6,dynamicLights:0}};
test('the UNC Charlotte public pocket is separate from Charlotte streets, other venues and Fourth Ward',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const s=buildDistrict(opts);t.after(()=>s.geo.dispose());
  const ours=s.colliders.filter(x=>x.tag?.startsWith('unc-charlotte-'));
  assert.ok(ours.length>9);
  for(const b of [...ours,...s.grounds.filter(x=>x.kind==='unc-charlotte-campus')]){
    assert.ok(!s.colliders.some(x=>!ours.includes(x)&&overlaps(x,b)),b.tag);
    assert.ok(!carriagewayRects().map(roadBox).some(x=>overlaps(x,b)),b.tag);
    assert.ok(!overlaps(b,{minX:18,maxX:46,minZ:-138,maxZ:-108.5}));
  }
  assert.ok(s.uptownPlaza);
  assert.ok(s.map.zones.some(x=>x.label===campus.plaza.label));
  assert.ok(s.map.buildings.some(x=>x.label===campus.arts.label));
});
test('the sidewalk links both the public arts lobby and the practice field without through-lane crossings',t=>{
  const dom=installDom();t.after(()=>dom.restore());
  const s=buildDistrict(opts);t.after(()=>s.geo.dispose());
  const geo={bounds:s.bounds,colliders:s.colliders,surfaces:buildSurfaceIndex(s.grounds)};
  let foot={...campus.approach,grounded:true,vy:0};
  const points=[{x:73.35,z:101.1},{x:73.35,z:96.05},{x:69.9,z:96.05},{x:69.9,z:89.9,top:.244},
    {x:69.9,z:96.05},{x:73.35,z:96.05},{x:73.35,z:101.1},{x:75.54,z:101.1},{x:75.54,z:113.15},
    {x:70.25,z:113.15,top:.155},{x:75.54,z:113.15},{x:75.54,z:101.1},campus.approach];
  for(const p of points){
    for(let i=0;i<600;i++){
      const dx=p.x-foot.x,dz=p.z-foot.z,d=Math.hypot(dx,dz);
      if(d<.087)break;
      foot=stepFoot(foot,{dirX:dx/d,dirZ:dz/d,speed:2.4},geo,1/60);
    }
    assert.ok(Math.hypot(foot.x-p.x,foot.z-p.z)<.115,JSON.stringify({p,foot}));
    if(p.top)assert.ok(Math.abs(foot.y-p.top)<.023,JSON.stringify({p,foot}));
  }
});
