import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLE_CONFIGS, VEHICLE_IDS } from '../src/world/game/vehicle-config.js';
import { stanceProfile, stanceDrawing } from '../src/world/ui/vehicle-stance-profile.js';

test('each authored vehicle uses its own exact scaled dimensions',()=>{
  for(const id of VEHICLE_IDS){
    const d=VEHICLE_CONFIGS[id].dimensions,p=stanceProfile(id);
    assert.equal(p.id,id);
    for(const key of ['width','height','length','wheelbase']) assert.equal(p[key],Math.round(d[key]*1000));
    assert.equal(p.tire,Math.round(d.wheelRadius*2000));
    assert.equal(p.offset,0);
  }
  assert.equal(stanceProfile('unknown'),null);
  assert.equal(stanceProfile('constructor'),null);
  assert.equal(stanceProfile('family-sedan','unknown').offset,0);
  assert.notEqual(stanceProfile('cargo-van').wheelbase,stanceProfile('motorcycle').wheelbase);
});

test('stance presets only move the body over fixed wheels, not authored specs',()=>{
  const id='family-sedan', serialized=JSON.stringify(VEHICLE_CONFIGS[id]);
  const low=stanceDrawing(stanceProfile(id,'low')), high=stanceDrawing(stanceProfile(id,'high'));
  const stock=stanceDrawing(stanceProfile(id,'stock'));
  assert.ok(low.offsetY>0 && high.offsetY<0 && stock.offsetY===0);
  for(const key of ['leftAxle','rightAxle','axleY','wheel','floor','scale']) assert.equal(low[key],high[key]);
  assert.deepEqual(low.shell,high.shell);
  assert.equal(high.wheel+high.axleY,high.floor);
  assert.equal(JSON.stringify(VEHICLE_CONFIGS[id]),serialized);
});
