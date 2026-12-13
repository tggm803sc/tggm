import {test} from 'node:test';
import assert from 'node:assert/strict';
import {garageInput} from '../scripts/garage-approach.mjs';
import {createVehicleState, stepVehicle, VAN_SPEC, SEDAN_SPEC} from '../src/world/driving.js';

test('stop inside the bay despite delayed keyboard samples',()=>{
  for(const spec of [VAN_SPEC,SEDAN_SPEC])for(const frames of [3,6,9,12]) {
    let car=createVehicleState({x:12.2,z:13.8,heading:Math.PI});
    for(let i=0;i<300;i++){
      const input=garageInput(car);
      const keys={throttle:Number(input==='accelerate'),brake:Number(input==='brake')};
      for(let j=0;j<frames;j++)car=stepVehicle(car,keys,1/60,spec);
      if(input==='brake'&&car.speed===0)break;
    }
    assert.equal(car.speed,0);
    assert.ok(car.z>=1.65&&car.z<=4.5,JSON.stringify({frames,car}));
  }
});
test('reject missing drive samples',()=>assert.throws(()=>garageInput({speed:0})));
