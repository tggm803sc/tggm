import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {doorPanels} from '../src/world/game/door-collision.js';
import {resolveFootCamera} from '../src/world/game/foot-camera.js';
import {shopCameraSite,shopCameraShell,shopCameraSolids,shopLensBlocked,constrainShopCamera,guardShopCamera} from '../src/world/game/chester-storefront-camera.js';

test('real existing Chester roof/awning blocks the original high exterior ray, not a low lens under it',()=>{
 const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,dynamicLights:0}});
 const diner=scene.chesterShops.find(s=>s.id==='chester-counter');
 const target={x:diner.door.x,y:1.37,z:diner.minZ-.55};
 const high={x:target.x,y:4.3,z:target.z+5.4};
 // A high orbit lens behind the facade crosses the actual roof/header.
 assert.ok(shopLensBlocked(target,high,shopCameraShell(diner)));
 const low={...high,y:2.08,z:target.z-2.9};
 assert.equal(shopLensBlocked(target,low,shopCameraShell(diner)),null);
 assert.equal(shopCameraSite(scene.chesterShops,{x:0,y:0,z:0}),null);
});

test('shop camera preserves ordinary physics and original orbit heading; guards approach, entry, counter and exit in both frames',()=>{
 let samples=0,corrections=0,eye=0;
 for(const streetFrame of [true,false]){
  const scene=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}});
  const raw=JSON.stringify(scene.colliders);
  for(const site of scene.chesterShops){
   const door=scene.doors.find(d=>d.id===site.doorId);
   const solids=[...scene.colliders,...doorPanels([{...door,open:1}])];
   for(let z=site.minZ-2.8;z<=site.service.z+.05;z+=.15){
    const player={x:site.door.x,y:.12,z},target={x:player.x,y:1.37,z};
    assert.equal(shopCameraSite(scene.chesterShops,player)?.id,site.id);
    for(const heading of [0,Math.PI,Math.PI/2,-Math.PI/2,.55,-.55]){
     const old={x:target.x-Math.sin(heading)*5.4,y:4.88,z:target.z-Math.cos(heading)*5.4};
     const intent=constrainShopCamera(site,target,old);
     const rig=resolveFootCamera({...intent,heading,colliders:solids});
     const result=guardShopCamera({site,target:intent.target,interpolated:old,solved:rig.position,heading,solids});
     assert.ok(result.position.y<=2.08);
     assert.equal(result.occlusion,null,site.id+' '+z+' '+heading+' '+result.occlusion);
     if(result.hideBody)eye++;
     if(result.corrected)corrections++;
     if(!result.hideBody)assert.ok(Math.hypot(result.position.x-player.x,result.position.z-player.z)>=.699);
     samples++;
    }
   }
  }
  assert.equal(JSON.stringify(scene.colliders),raw,'no foot collision mutation');
 }
 assert.ok(samples>1000&&corrections>0);
 assert.equal(eye,0,'central approach/service route always has a usable exterior lens');
 console.log('Storefront camera sweep',JSON.stringify({samples,corrections,eye}));
});
