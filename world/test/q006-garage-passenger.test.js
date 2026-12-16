import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

test('the marked Chester bay allows a passenger exit and a grounded walk behind the sedan', () => {
  const dom=installDom();
  const profile=createPlayerProfile({
    avatar:defaultAvatarConfig({name:'Garage Clearance QA'}),
    backgroundId:'graft',careerId:'producer',now:10
  }).profile;
  const save=createCareerSave({profile,now:20}).save;
  const {session,hud}=createHeadlessSession({dom,save});
  const ticks=n=>{ for(let i=0;i<n;i++) session.debugTick(1/60); };
  const walkTo=(x,z)=>{
    for(let i=0;i<360;i++){
      const {player:p}=session.debugPose();
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      if(d<0.15){ Object.assign(hud.touchState,{active:false,x:0,y:0});return p; }
      const h=p.yaw+p.orbitYaw;
      const speed=Math.min(0.62,Math.max(0.2,d));
      Object.assign(hud.touchState,{active:true,
        x:(-dx*Math.cos(h)+dz*Math.sin(h))*speed/d,
        y:-(dx*Math.sin(h)+dz*Math.cos(h))*speed/d});
      ticks(1);
    }
    assert.fail('stalled walking to '+JSON.stringify({x,z,pose:session.debugPose()}));
  };
  try {
    session.start('family-home');
    const car=session.debugDriveState();
    assert.equal(car.heading,0);
    // Stage only the seat approach, then keep all movement grounded in the actual session.
    session.debugTeleport(car.x+1.6,car.z,0);
    session.getInVehicle('passenger');
    ticks(90);
    assert.equal(session.debugDriveState().seat,'passenger');
    hud.touchState.interact=true;
    ticks(2);
    hud.touchState.interact=false;
    ticks(100);
    const exit=session.debugPose();
    assert.equal(exit.scene,'scene-family-home');
    assert.equal(exit.mode,'foot');
    assert.ok(exit.player.x>9.55 && exit.player.x<car.x-1,'same-side exit is tight, so passenger falls back into the clear aisle');
    const along=walkTo(exit.player.x,-0.9);
    const behind=walkTo(car.x,-0.9);
    assert.ok(behind.z<car.z-2.8,'walker reaches rear');
    const parked=session.debugDriveState();
    assert.deepEqual([parked.x,parked.z,parked.heading,parked.speed],[car.x,car.z,car.heading,0]);
    console.log('Q006_PROOF',JSON.stringify({car,exit:exit.player,along,behind}));
  } finally { session.destroy(); dom.restore(); }
});
