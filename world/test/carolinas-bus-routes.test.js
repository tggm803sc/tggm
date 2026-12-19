import assert from 'node:assert/strict';
import test from 'node:test';
import { CAROLINAS_LOCAL_BUSES, localBusRouteForScene } from '../src/world/game/carolinas-bus-routes.js';
import { chesterBusBody, makeGroundBusService } from '../src/world/game/chester-bus-service.js';
import { buildSurfaceIndex, groundAt, blockedByCapsule } from '../src/world/game/foot-physics.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildDistrict } from '../src/world/game/city.js';
import { mountRailPlatforms, nearRailDoors } from '../src/world/game/passenger-rail.js';

// The real geometry builders render signs to canvas; these tests inspect
// ground and colliders, not text rasterization.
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

const settings={mobile:true,detail:'low',quality:'low',dynamicLights:0,propDensity:0};
const paved = new Set(['road','fuel-forecourt','exit-ramp']);
const safeCurb = new Set(['footway','apron','fuel-forecourt']);
const source = route => route.scene==='scene-corridor'?buildCorridor({settings}):buildDistrict({settings});

for (const route of CAROLINAS_LOCAL_BUSES) {
  test(`${route.label} stops and full route stay on the built surfaces outside solid scenery`,()=>{
    const scene=source(route);
    const rail=mountRailPlatforms(scene,route.scene,{low:true});
    const index=buildSurfaceIndex(scene.grounds);
    assert.equal(localBusRouteForScene(route.scene),route);
    const ground=(x,z)=>groundAt(index,x,z,{feetY:.5});
    const byPavement=(x,z)=>{
      const g=ground(x,z)?.surface;
      return paved.has(g?.kind??g?.tag) || /^i77-rock-hill-deck-/.test(g?.tag||'');
    };
    for (const { id,curb:{x,z} } of route.stops) {
      const g=ground(x,z);
      assert.ok(safeCurb.has(g?.surface?.kind??g?.surface?.tag),id);
      assert.equal(blockedByCapsule(scene.colliders,x,z,g.top),null,id);
      assert.equal(nearRailDoors(rail,{x,z,y:g.top}),null,id+' does not steal a rail prompt');
      for (const station of rail) assert.ok(Math.hypot(x-station.pad.x,z-station.pad.z)>4,
        id+' stop and X/ACT rail-platform interaction are physically separate');
    }
    for (let leg=0;leg<route.legs.length;leg++){
      const parts=route.legs[leg], atStart=parts[0].at(0), atEnd=parts.at(-1).at(1);
      const expectedEnd=route.stops[(leg+1)%route.stops.length];
      assert.ok(Math.hypot(atStart.x-route.stops[leg].x,atStart.z-route.stops[leg].z)<1e-6);
      assert.ok(Math.hypot(atEnd.x-expectedEnd.x,atEnd.z-expectedEnd.z)<1e-6);
      for (let k=0;k<parts.length;k++) {
        const segment=parts[k], previous=parts[k-1]?.at(1);
        const first=segment.at(0);
        if(previous)assert.ok(Math.hypot(first.x-previous.x,first.z-previous.z)<1e-6);
        for(let i=0;i<=100;i++){
          const pose=segment.at(i/100),body=chesterBusBody(pose);
          assert.ok(byPavement(pose.x,pose.z),`${leg}/${k}/${i}: not on paved surface`);
          const hit=scene.colliders.find(c=>c.minX<body.maxX&&c.maxX>body.minX&&c.minZ<body.maxZ&&
            c.maxZ>body.minZ&&(c.maxY??10)>.42&&(c.minY??0)<2.6);
          assert.equal(hit,undefined,`${leg}/${k}/${i} intersects ${hit?.tag}`);
        }
      }
    }
  });

  test(`${route.label} runs the entire loop and requests only land at next actual curb`,()=>{
    const bus=makeGroundBusService(route);
    assert.equal(bus.read().stop.id,route.stops[0].id);
    let anchor=bus.read().stop.id;
    for(let i=0;i<route.stops.length;i++){
      assert.equal(bus.board(),true);
      let moved=false;
      for (let tick=0;tick<820;tick++) {
        const view=bus.step(.1);
        if(!moved&&view.speed>1){moved=bus.requestStop();assert.equal(bus.leave(),null);}
        if(view.atStop&&view.stop.id!==anchor){
          const next=route.stops[(i+1)%route.stops.length];
          assert.equal(view.stop.id,next.id);
          assert.ok(moved);
          assert.deepEqual(bus.leave().curb,next.curb);
          anchor=next.id;
          break;
        }
      }
      assert.equal(bus.read().role,null,'ride must end at a curb on this leg');
    }
  });
}
