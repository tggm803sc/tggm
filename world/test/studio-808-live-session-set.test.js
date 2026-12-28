import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildStudio } from '../src/world/game/studio.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { venueById } from '../src/world/venues.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand, furniturePathClear } from '../src/world/game/furniture-seating.js';
import { STUDIO_SESSION_LAYOUTS } from '../src/world/game/studio-session-set.js';

const gradient={addColorStop(){}};
const ctx={
  fillRect(){},strokeRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},
  createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
  measureText:t=>({width:t.length*8}),arc(){},closePath(){},
};
function canvasStub(t){
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
}
const free=(scene,x,z)=>!blockedByCapsule(scene.colliders,x,z,0);
function reachable(scene,target){
  const step=.25, {minX,maxX,minZ,maxZ}=scene.bounds;
  const q=[[Math.round(scene.spawn.x/step),Math.round(scene.spawn.z/step)]],seen=new Set([q[0].join(',')]);
  for(let i=0;i<q.length;i++){
    const [cx,cz]=q[i],x=cx*step,z=cz*step;
    if(target(x,z))return true;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const a=cx+dx,b=cz+dz,key=a+','+b,nx=a*step,nz=b*step;
      if(seen.has(key)||nx<minX||nx>maxX||nz<minZ||nz>maxZ||!free(scene,nx,nz))continue;
      seen.add(key);q.push([a,b]);
    }
  }
  return false;
}
for(const variant of ['mission','venue']){
  test(variant+' retains playable layout, original studio equipment and actual signal display',t=>{
    canvasStub(t);
    for(const settings of [{id:'pc',dynamicLights:4},{id:'mobile-low',mobile:true,dynamicLights:0}]){
      const venue=venueById('studio-808');
      const scene=variant==='mission'?buildStudio({settings}):buildInterior(venue,{settings});
      const root=scene.root,set=root.getObjectByName('signature-studio-808');
      assert.ok(set);
      assert.equal(set.userData.role,'studio-808-live-session-set');
      if(variant==='mission') assert.equal(root.userData.signature.group,set);
      assert.ok(set.getObjectByName('studio-808-channel-faders').isInstancedMesh);
      assert.ok(set.getObjectByName('studio-808-channel-faders').count>=16);
      assert.equal(set.userData.channels,settings.mobile?24:32);
      for(const name of ['studio-808-vocal-mic','studio-808-pop-filter','studio-808-walnut-diffusers','studio-808-ceiling-cove','studio-808-outboard-unit']){
        assert.ok(set.getObjectByName(name),name);
      }
      const desk=root.getObjectByName('studio-808-booth-waveform');
      const wall=root.getObjectByName('studio-808-daw-wall-display');
      assert.ok(desk&&wall);
      assert.ok(root.getObjectByName('studio-808-secondary-meter-display'));
      assert.equal(set.userData.materialQuality,settings.mobile?'mobile-pbr':'hero-pbr');
      assert.notEqual(desk.material.map,wall.material.map);
      assert.notEqual(desk.material.map,root.getObjectByName('studio-808-secondary-meter-display').material.map);
      assert.equal(scene.roomMixer.snapshot().livePeak,0);
      const prev=scene.roomMixer.snapshot().travel;
      scene.roomMixer.update({gainDb:12,lowDb:-9,highDb:5},new Uint8Array([128,196,64,128]));
      const next=scene.roomMixer.snapshot();
      assert.equal(next.gainDb,12);
      assert.notDeepEqual(next.travel,prev);
      assert.ok(next.livePeak>0);
      assert.ok(free(scene,scene.spawn.x,scene.spawn.z),'spawn is clear');
      for(const npc of scene.npcs){
        assert.ok(free(scene,npc.position.x,npc.position.z),npc.id+' is not embedded in geometry');
      }
      const activity=variant==='mission'?scene.console:scene.activity;
      assert.ok(reachable(scene,(x,z)=>Math.hypot(x-activity.x,z-activity.z)<activity.radius-.1),'console reachable');
      const exit=scene.doorExit;
      assert.ok(reachable(scene,(x,z)=>Math.abs(x)<.7&&Math.abs(z-exit.z)<.3),'exit approach reachable');
      const booth=STUDIO_SESSION_LAYOUTS[variant];
      assert.ok(reachable(scene,(x,z)=>Math.hypot(x-booth.boothX,z-booth.boothZ)<.5),'booth reachable');
      assert.ok(scene.grounds?.some(g=>g.top===0));
      if(variant==='venue'){
        assert.deepEqual(scene.spawn,venue.spawn);
        assert.deepEqual(scene.activity,venue.activity);
        assert.deepEqual(scene.exit,venue.exit);
        assert.ok(free(scene,scene.buildBuy.x,scene.buildBuy.z));
        assert.equal(scene.rings.activity.userData.pulse.beam.visible,false);
      }else{
        assert.equal(scene.weatherExclusions.length,1);
        assert.deepEqual(scene.console,{x:0,z:1.9,radius:2.4});
      }
      // New kit is bounded, and mobile runs a single shared lamp/fader batch.
      const bounds=new THREE.Box3().setFromObject(set);
      assert.ok(bounds.min.x>=-booth.width/2&&bounds.max.x<=booth.width/2);
      assert.ok(bounds.min.z>=-booth.depth/2&&bounds.max.z<=booth.depth/2);
      assert.ok(bounds.max.y<=booth.ceiling);
    }
  });
}

for(const variant of ['mission','venue']){
  for(const mobile of [false,true]){
    test(variant+' '+(mobile?'mobile':'desktop')+' wraparound and rear couch sit/stand with actual scene colliders',t=>{
      canvasStub(t);
      const settings={id:mobile?'mobile-low':'pc',mobile,dynamicLights:mobile?0:4};
      const scene=variant==='mission'?buildStudio({settings}):buildInterior(venueById('studio-808'),{settings});
      const seats=scene.furnitureSeats;
      assert.equal(seats.length,7);
      assert.equal(new Set(seats.map(s=>s.id)).size,7);
      for(const tag of ['sectional-main','sectional-return','rear-loveseat']){
        const box=scene.colliders.find(c=>c.tag===tag);assert.ok(box,tag);
        assert.ok(scene.root.getObjectByName('studio-808-'+tag),tag+' visible');
        assert.ok(!scene.colliders.some(c=>c!==box&&Math.min(box.maxX,c.maxX)-Math.max(box.minX,c.minX)>1e-6&&Math.min(box.maxZ,c.maxZ)-Math.max(box.minZ,c.minZ)>1e-6),tag+' overlaps another collider');
      }
      for(const seat of seats){
        const player={x:seat.approachX,z:seat.approachZ,y:0,heading:seat.heading};
        assert.ok(free(scene,player.x,player.z),seat.id+' stand anchor');
        assert.equal(blockedByCapsule(scene.colliders,seat.x,seat.z,0)?.tag,seat.colliderTag);
        assert.equal(availableFurnitureSeat(seats,player,scene.colliders)?.id,seat.id);
        assert.ok(reachable(scene,(x,z)=>Math.hypot(x-player.x,z-player.z)<.3&&furniturePathClear({x,z},player,scene.colliders)),seat.id+' approach reachable');
        const seated=advanceFurnitureSeat(beginFurnitureSeat(seat,player),1);
        assert.equal(seated.phase,'seated');
        assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated),1),null);
        assert.ok(free(scene,player.x,player.z),'standing anchor still safe');
      }
    });
  }
}
