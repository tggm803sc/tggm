import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PRO_NITROUS, STOCK_PRO_TUNE, applyProDrive, applyProFitment, engineSwapOptions, gearboxTelemetry,
  maxTurboPSI, normalizeProTune, proDynoSweep, proEngine, stepProNitrous } from '../src/world/pro-tuning.js';
import { applyProFitmentVisual, showProNitrousFx } from '../src/world/game/pro-fitment-visuals.js';
import { vehicleConfig, VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';

const horizon='family-sedan';
const spec=vehicleConfig(horizon).tuning;
const tune={boostPsi:11.8,gears:'close',spring:'track',rideDrop:14,camber:1.5,
  nitrous:'violet',finish:'signal-neon',engineSwap:'stock'};

test('fitment validates every option, omits combustion choices on EVs and rejects inherited keys',()=>{
  assert.equal(maxTurboPSI('__proto__'),0);
  assert.equal(proDynoSweep('constructor',tune),null);
  assert.deepEqual(normalizeProTune(horizon,{...tune,camber:9,rideDrop:200,gears:'constructor'}),{
    ...tune,boostPsi:12,camber:3,rideDrop:35,gears:'stock'});
  assert.deepEqual(normalizeProTune('electric-sedan',tune),{...tune,boostPsi:0,gears:'stock',nitrous:'off'});
  for(const id of Object.values(VEHICLE_TYPES))assert.ok(proDynoSweep(id,tune),id);
});

test('dyno has bounded crank torque/horsepower and nitrous shows a distinct trace',()=>{
  const stock=proDynoSweep(horizon,STOCK_PRO_TUNE);
  const tuned=proDynoSweep(horizon,tune);
  const boosted=proDynoSweep(horizon,tune,{nitrous:true});
  assert.ok(tuned.peakHp>stock.peakHp);
  assert.ok(tuned.peakNm>stock.peakNm);
  assert.ok(boosted.peakHp>tuned.peakHp);
  assert.ok(boosted.peakPsi<=maxTurboPSI(horizon));
  assert.equal(boosted.points.at(-1).rpm,boosted.redline);
  assert.ok(boosted.points.every(({nm,hp,rpm})=>Math.abs(hp-nm*rpm/9549*1.34102)<1e-8));
});

test('stock driving stays on the exact authored spec; modified gearing has a launch/top-speed trade-off',()=>{
  assert.equal(applyProDrive(spec,horizon,undefined,18),spec);
  assert.equal(applyProDrive(spec,horizon,STOCK_PRO_TUNE,18),spec);
  const close=applyProDrive(spec,horizon,tune,18);
  const long=applyProDrive(spec,horizon,{...tune,gears:'highway'},18);
  assert.ok(close.acceleration>long.acceleration);
  assert.ok(close.maxSpeed<spec.maxSpeed&&long.maxSpeed>spec.maxSpeed);
  assert.ok(applyProDrive(spec,horizon,tune,18,true).acceleration>close.acceleration);
  const atSpeed=gearboxTelemetry(horizon,tune,30);
  assert.ok(atSpeed.gear>1&&atSpeed.rpm>=900);
});

test('three nitrous stages have independent durations, one stationary purge per press, and bounded refill',()=>{
  for(const tier of ['mint','violet','amber']){
    let state=stepProNitrous(null,tier,{held:true});
    assert.equal(state.purge,true);assert.equal(state.boosting,false);
    assert.equal(stepProNitrous(state,tier,{held:true}).purge,false);
    for(let i=0;i<55;i++)state=stepProNitrous(state,tier,{dt:.1,held:true,throttle:1,speed:15});
    assert.equal(state.tank,0);
    assert.equal(state.boosting,false);
    assert.equal(stepProNitrous(state,tier,{dt:.1,held:true,throttle:1,speed:12,brake:true}).boosting,false);
    for(let i=0;i<300;i++)state=stepProNitrous(state,tier,{dt:.1});
    assert.equal(state.tank,PRO_NITROUS[tier].seconds);
  }
});

test('fitment saves across reload, reverses to factory and never alters another car, paint or cash',()=>{
  const save=createCareerSave({profile:{id:'dyno',name:'Jordan',careerId:'artist',cash:42}}).save;
  const second={id:'sports-coupe',name:'Coupe 808',condition:80,fuel:50};
  save.world.garage.vehicles.push(second);
  assert.equal(applyProFitment(save,'muscle-car',tune).ok,false);
  const applied=applyProFitment(save,horizon,tune,{at:10});
  assert.ok(applied.ok);
  assert.equal(applied.save.profile.cash,42);
  assert.equal(applied.save.world.garage.vehicles[1],second);
  assert.equal(applied.save.world.garage.vehicles[0].paint,null);
  assert.ok(!Object.hasOwn(save.world.garage.vehicles[0],'proTune'));
  const map=new Map();
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  assert.ok(writeSave(applied.save,storage).ok);
  const loaded=loadSave('slot-1',storage);
  assert.deepEqual(loaded.save.world.garage.vehicles[0].proTune,applied.tune);
  const reset=applyProFitment(loaded.save,horizon,STOCK_PRO_TUNE);
  assert.ok(!Object.hasOwn(reset.save.world.garage.vehicles[0],'proTune'));
});

test('fitment swaps live materials and bounded effect meshes; factory restore removes the visual kit',()=>{
  const car=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color:'#e6e2d6'}));
  car.add(body);car.userData.paint=body.material;
  const config=vehicleConfig(horizon);
  applyProFitmentVisual(car,tune,config);
  const fx=car.userData.proFx;
  assert.equal(fx.root.children.length,5);
  assert.equal(body.material.isMeshPhysicalMaterial,true);
  assert.ok(Math.abs(body.material.clearcoat-.65)<1e-9);
  showProNitrousFx(car,{boosting:true,puff:.1});
  assert.ok(fx.flames.every(node=>node.visible));
  assert.ok(fx.purges.every(node=>node.visible));
  applyProFitmentVisual(car,null,config);
  assert.equal(car.userData.proFx,null);
  assert.equal(fx.root.parent,null);
  assert.equal(body.material.clearcoat,0);
});

test('only compatible chassis receive engine packages; stock legacy and EV behavior remain unchanged',()=>{
  const stock=engineSwapOptions(horizon)[0];
  assert.equal(stock.id,'stock');
  assert.deepEqual(engineSwapOptions(horizon).map(option=>option.id),['stock','tgg-forged-i4','tgg-track-i6']);
  for(const id of ['motorcycle','electric-sedan'])assert.deepEqual(engineSwapOptions(id),[stock]);
  assert.deepEqual(engineSwapOptions('__proto__'),[]);
  for(const engineSwap of ['constructor','tgg-torque-v8',undefined]) {
    assert.equal(normalizeProTune(horizon,{engineSwap,boostPsi:50}).engineSwap,'stock');
    assert.equal(maxTurboPSI(horizon,{engineSwap}),12);
  }
  const {engineSwap:unused,...legacy}=STOCK_PRO_TUNE;
  assert.equal(applyProDrive(spec,horizon,legacy,18),spec);
  assert.deepEqual(proDynoSweep(horizon,legacy),proDynoSweep(horizon,STOCK_PRO_TUNE));
});

test('engine choice changes the real crank curve, rev limit and live driving response',()=>{
  const i4={...STOCK_PRO_TUNE,engineSwap:'tgg-forged-i4',boostPsi:999};
  const i6={...STOCK_PRO_TUNE,engineSwap:'tgg-track-i6'};
  const stock=proDynoSweep(horizon,STOCK_PRO_TUNE);
  const hybrid=proDynoSweep(horizon,i4);
  const track=proDynoSweep(horizon,i6);
  assert.equal(normalizeProTune(horizon,i4).boostPsi,maxTurboPSI(horizon,i4));
  assert.equal(hybrid.redline,proEngine(horizon,i4)[1]);
  assert.ok(hybrid.peakPsi<=maxTurboPSI(horizon,i4));
  assert.ok(hybrid.redline>track.redline&&track.redline>stock.redline);
  assert.ok(track.peakHp>stock.peakHp&&track.peakNm>stock.peakNm);
  assert.ok(applyProDrive(spec,horizon,i6,15).acceleration>spec.acceleration);
  assert.notDeepEqual(gearboxTelemetry(horizon,i6,20),gearboxTelemetry(horizon,STOCK_PRO_TUNE,20));
});

test('an installed engine survives a real save round trip, an incompatible request does not erase it, and factory restore removes it',()=>{
  const input=createCareerSave({profile:{id:'swaps',name:'Jordan',careerId:'artist',cash:42}}).save;
  const applied=applyProFitment(input,horizon,{...STOCK_PRO_TUNE,engineSwap:'tgg-track-i6'});
  assert.ok(applied.ok);
  const map=new Map();
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  assert.ok(writeSave(applied.save,storage).ok);
  const saved=loadSave('slot-1',storage).save;
  assert.equal(saved.world.garage.vehicles[0].proTune.engineSwap,'tgg-track-i6');
  assert.equal(saved.profile.cash,42);
  const invalid=applyProFitment(saved,horizon,{engineSwap:'tgg-torque-v8'});
  assert.equal(invalid.ok,false);
  assert.equal(invalid.save,saved);
  const reset=applyProFitment(saved,horizon,STOCK_PRO_TUNE);
  assert.ok(reset.ok);
  assert.equal(Object.hasOwn(reset.save.world.garage.vehicles[0],'proTune'),false);
});
