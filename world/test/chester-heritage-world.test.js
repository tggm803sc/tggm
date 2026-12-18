import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {WALNUT_CROSSING as rail} from '../src/world/game/chester-walnut-railroad.js';
import {CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
import {CHESTER_BURR_ROCK} from '../src/world/game/chester-civic-landmarks.js';
import {resolveVehicleFootprint} from '../src/world/driving.js';

for(const streetFrame of [true,false]) {
  test('Walnut gates and historic interactions track the '+(streetFrame?'street':'family')+' coordinate frame',()=>{
    const world=buildConnectedChester({settings:{mobile:true,detail:'low'},streetFrame});
    const dz=streetFrame?0:CHESTER_HOUSE_SETBACK;
    const crossing=world.walnutRailroad;
    assert.ok(crossing);
    const rock=world.chesterHeritage.places.find(place=>place.id==='aaron-burr-rock');
    assert.equal(rock.z,CHESTER_BURR_ROCK.approach.z+dz);
    assert.equal(world.map.zones.find(zone=>zone.label==='Walnut Street Railroad Crossing').z,rail.z+dz);
    assert.ok(world.root.getObjectByName('chester-courthouse-1852-plaque'));
    let bells=[];
    const van={x:rail.x+1.8,z:rail.z+dz+8.75,heading:Math.PI,speed:3};
    const pass={...van,z:rail.z+dz+rail.gateOffset+.2};
    const radius={radius:1,halfLength:1.35};
    assert.equal(resolveVehicleFootprint(pass,crossing.obstacleBoxes(),radius).impact,0);
    for(let i=0;i<120;i++)crossing.update(.25,{vehicle:van,onBell:event=>bells.push(event)});
    assert.ok(bells.length>0);
    assert.ok(bells.every(event=>event.z===rail.z+dz));
    const gate=crossing.obstacleBoxes().find(box=>box.minZ>rail.z+dz);
    assert.ok(gate);
    assert.ok(Math.abs((gate.minZ+gate.maxZ)/2-(rail.z+rail.gateOffset+dz))<1e-6);
    assert.ok(resolveVehicleFootprint(pass,crossing.obstacleBoxes(),radius).impact>0);
    for(let i=0;i<104;i++)crossing.update(.25,{vehicle:van});
    assert.equal(crossing.snapshot().stage,'open');
    assert.deepEqual(crossing.obstacleBoxes(),[]);
  });
}

test('the full rotated tree canopies clear the Walnut track corridor',async()=>{
  const {Matrix4,Box3}=await import('three');
  const world=buildConnectedChester({settings:{mobile:true,detail:'low'},streetFrame:true});
  for(const name of ['chester-horizon-oaks','chester-horizon-pines']){
    const batch=world.root.getObjectByName(name);
    assert.ok(batch?.isInstancedMesh,name);
    const bounds=new Box3(), matrix=new Matrix4();
    batch.geometry.computeBoundingBox();
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,matrix);
      bounds.copy(batch.geometry.boundingBox).applyMatrix4(matrix);
      assert.ok(bounds.max.x<rail.west||bounds.min.x>rail.east||
        bounds.max.z<rail.z-2.7||bounds.min.z>rail.z+2.7,name+' #'+i);
    }
  }
});
