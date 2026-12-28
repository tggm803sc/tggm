/**
 * Candidate seating fit against the exact Studio 808 set and foot solver.
 * Run on a separate checkout of #1388 ff6fffd8 with its dependencies installed:
 * node check-room-fit.mjs /path/to/checkout/world /path/to/sectional-interaction.json /path/to/rear-loveseat-interaction.json
 * This is a set-level proof, not a full scene, browser, or physical-device test.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [world,sectionalPath,rearPath]=process.argv.slice(2);
assert(world&&sectionalPath&&rearPath,'Provide world checkout and both generated interaction manifests');
const load=p=>import(pathToFileURL(resolve(world,p)).href);
const THREE=await load('node_modules/three/build/three.module.js');
const {mountStudioSessionSet}=await load('src/world/game/studio-session-set.js');
const {blockedByCapsule,FOOT}=await load('src/world/game/foot-physics.js');
const {availableFurnitureSeat,beginFurnitureSeat,advanceFurnitureSeat,requestFurnitureStand,furniturePathClear}=await load('src/world/game/furniture-seating.js');
const sectional=JSON.parse(readFileSync(sectionalPath)),rear=JSON.parse(readFileSync(rearPath));
assert.equal(sectional.seat_anchors.length,5);assert.equal(rear.seat_anchors.length,2);
const cfg={
 mission:{main:[5.35,-4.6,1],rear:[-2.5,-5.15,1],start:[0,-4.5],bounds:[-7.4,7.4,-6,6],retained:[[0,1.9],[0,5.4]]},
 venue:{main:[9,4.4,-1],rear:[-2.5,7.4,-1],start:[0,6],bounds:[-12.5,12.5,-8.5,8.5],retained:[[0,-3.8],[0,7.5]]}
};
const point=([x,z,sign],ax,ay)=>[x+sign*ax,z-sign*ay];
const box=(origin,b,tag)=>{const [a,z]=point(origin,b.minX,b.minY),[c,d]=point(origin,b.maxX,b.maxY);return {minX:Math.min(a,c),maxX:Math.max(a,c),minZ:Math.min(z,d),maxZ:Math.max(z,d),tag}};
const overlap=(a,b)=>Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX)>1e-6&&Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ)>1e-6;
function route(start,end,obs,bounds){
 const [minX,maxX,minZ,maxZ]=bounds;
 const clear=(x,z)=>x>=minX+FOOT.radius&&x<=maxX-FOOT.radius&&z>=minZ+FOOT.radius&&z<=maxZ-FOOT.radius&&!blockedByCapsule(obs,x,z,0);
 const step=.2, key=(x,z)=>x+','+z, q=[[0,0]], seen=new Set([key(0,0)]);
 if(!clear(...start)||!clear(...end))return false;
 for(let i=0;i<q.length;i++){
  const [gx,gz]=q[i],x=start[0]+gx*step,z=start[1]+gz*step;
  if(Math.hypot(x-end[0],z-end[1])<.31&&furniturePathClear({x,z},{x:end[0],z:end[1]},obs))return true;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=gx+dx,nz=gz+dz,k=key(nx,nz),px=start[0]+nx*step,pz=start[1]+nz*step;
   if(seen.has(k)||!clear(px,pz)||!furniturePathClear({x,z},{x:px,z:pz},obs))continue;
   seen.add(k);q.push([nx,nz]);
  }
 }
 return false;
}
for(const [variant,{main, rear:rearOrigin,start,bounds,retained}] of Object.entries(cfg)){
 for(const mobile of [false,true]){
  const g=new THREE.Group(),c=[],f=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  mountStudioSessionSet(g,c,f,{variant,settings:{mobile}});
  const obs=c.filter(o=>o.tag!=='sofa');assert.equal(c.length-obs.length,1);
  const assets=[[sectional,main,['sectional-main','sectional-return']],[rear,rearOrigin,['rear-loveseat']]];
  const seats=[];
  for(const [meta,origin,tags] of assets){
   meta.colliders.forEach((b,i)=>{
    const o=box(origin,b,tags[i]);
    assert(o.minX>=bounds[0]&&o.maxX<=bounds[1]&&o.minZ>=bounds[2]&&o.maxZ<=bounds[3],o.tag+' outside bounds');
    assert(!obs.some(k=>overlap(k,o)),o.tag+' overlaps existing furniture');obs.push(o);
   });
   for(const row of meta.seat_anchors){
    const [x,z]=point(origin,row.hip[0],row.hip[1]),[approachX,approachZ]=point(origin,row.approach[0],row.approach[1]);
    const heading=Math.atan2(origin[2]*row.facing[0],-origin[2]*row.facing[1]);
    seats.push({id:row.id,x,z,y:row.hip[2],heading,approachX,approachZ,colliderTag:tags[row.id.startsWith('return')?1:0]});
   }
  }
  for(const s of seats){
   const player={x:s.approachX,z:s.approachZ,y:0,heading:s.heading};
   assert.equal(blockedByCapsule(obs,player.x,player.z,0),null,s.id+' approach blocked');
   assert.equal(blockedByCapsule(obs,s.x,s.z,0)?.tag,s.colliderTag,s.id+' lacks solid seat');
   assert.equal(availableFurnitureSeat([s],player,obs)?.id,s.id,s.id+' cannot sit');
   const seated=advanceFurnitureSeat(beginFurnitureSeat(s,player),1);
   assert.equal(seated.phase,'seated');assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated),1),null);
   assert(route(start,[player.x,player.z],obs,bounds),s.id+' no clear route from start');
  }
  for(const target of retained)assert(route(start,target,obs,bounds),variant+' retained route blocked '+target);
  console.log(variant,mobile?'mobile':'desktop','7 solid seats, 7 sit/stand state checks, 7 clear approaches and 2 retained interaction/exit-approach routes');
 }
}
