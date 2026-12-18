import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from 'three';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave} from '../src/world/save.js';

test('live session mounts clear train platforms without blocking a passenger approach or departure',()=>{
  const dom=installDom();
  const {save}=createCareerSave({profile:{id:'rail-no-renderer',name:'Jordan QA',cash:800,careerId:'producer'}});
  const {session,engine}=createHeadlessSession({dom,save:{...save,world:{...save.world,
    entry:{...save.world.entry,stage:'chester',starterGaragePending:false}}},displayProfile:'mobile-low'});
  Object.assign(engine.settings,{detail:'low',mobile:true,dynamicLights:0});
  try{
    for(const scene of ['scene-neighborhood','scene-corridor','scene-district']){
      assert.equal(session.enterScene(scene).ok,true);
      const stops=session.passengerRailState().stops;
      assert.equal(stops.length,scene==='scene-district'?2:1);
      for(const {id,pad} of stops){
        if(id==='rock-hill'){
          const platform=engine.scene.getObjectByName('passenger-platform-rock-hill');
          const overpass=engine.scene.getObjectByName('i77-overpass-640-embankments');
          const eastMain=engine.scene.getObjectByName('old-town-east-main-pavement');
          assert.ok(overpass&&eastMain,'actual Exit 82 embankment and Old Town approach are mounted');
          const coordinates=new Box3().setFromObject(platform);
          const mainRoad=new Box3().setFromObject(eastMain);
          assert.ok(!mainRoad.isEmpty(),'inspect real East Main pavement rather than a static placeholder');
          assert.ok(!coordinates.intersectsBox(new Box3().setFromObject(overpass)),
            'rail coach and foot aprons remain outside the visibly sloped Exit 82 embankment');
          assert.ok(!coordinates.intersectsBox(mainRoad),'rail platform does not block Old Town motorists');
          assert.ok(coordinates.min.x>=-69,'platform/aprons stay inside the shared stable geo clearing');
          const oldPlacement=new Box3().setFromObject(platform).translate({x:-67+61.6,y:0,z:622.5-588});
          assert.ok(oldPlacement.intersectsBox(mainRoad),'previous placement across East Main is reproduced');
        }
        assert.equal(session.debugPointBlocked(pad.x,pad.z),null,id+' exit point');
        session.debugTeleport(pad.x,pad.z,0);
        session.debugTick(1/60);
        const path=session.debugWalkProbe({x:pad.x-3,z:pad.z,heading:Math.PI/2,seconds:1.25});
        assert.ok(!path.blocked&&Math.abs(path.x-pad.x)<.1&&Math.abs(path.y-.14)<.025,
          JSON.stringify({id,path,pad}));
        const leave=session.debugWalkProbe({x:pad.x,z:pad.z,heading:-Math.PI/2,seconds:1.25});
        assert.ok(!leave.blocked&&leave.x<pad.x-2.85,JSON.stringify({id,leave,pad}));
      }
    }
  }finally{session.destroy();dom.restore();}
});
