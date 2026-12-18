import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createStreetJuiceEffects,STREET_JUICE_BUDGET} from '../src/world/game/street-juice-effects.js';
import {createStreetStyle,streetStyleClearance,STREET_STYLE_LIMITS} from '../src/world/game/street-style.js';
const config={dimensions:{width:1.86,length:4.6,wheelbase:2.8}};
const base={config,enabled:true,active:true,delta:.05,throttle:.8,sampleSurface:()=>0};
const tick=(x=0,z=0,speed=13,heading=0)=>({x,z,speed,heading});
const parked=(id='traffic',x=2.75,z=0)=>({...tick(x,z,0),id,width:1.8,length:4});
const axis={heading:0,halfW:.9,halfL:2};
const runPass=(style,{distance=2.75,delta=.05,collideAt=Infinity,duration=1,enabled=true}={})=>{
  const events=[];
  for(let t=0;t<duration;t+=delta) {
    events.push(...style.update({delta,enabled,state:tick(0,-5+14*t,14),width:1.8,length:4,
      traffic:[parked('traffic',distance)],collided:t>=collideAt&&t<collideAt+delta*1.1}));
  }
  return events;
};

test('style uses body clearance rather than rewarding overlaps or distant cars',()=>{
  assert.ok(Math.abs(streetStyleClearance(axis,axis,2.7,0)-.9)<1e-8);
  assert.ok(streetStyleClearance(axis,{...axis,heading:Math.PI/2},2.7,0)<0);
  assert.equal(runPass(createStreetStyle(),{distance:1.6}).length,0);
  assert.equal(runPass(createStreetStyle(),{distance:4.3}).length,0);
  assert.equal(runPass(createStreetStyle(),{enabled:false}).length,0);
  assert.equal(runPass(createStreetStyle(),{collideAt:.49}).length,0);
  assert.deepEqual(runPass(createStreetStyle()).map(({label,cash})=>[label,cash]),[['Near Miss',5]]);
});
test('30 Hz, 60 Hz and 120 Hz detect the same completed pass and drift combo',()=>{
  for(const hz of [30,60,120]){
    const delta=1/hz,style=createStreetStyle(),events=runPass(style,{delta});
    for(let i=0;i<2*hz;i++) events.push(...style.update({
      enabled:true,delta,state:tick(0,10+i*delta*13,13),drift:.88,traffic:[],
    }));
    assert.deepEqual(events.map(({label,cash,multiplier})=>[label,cash,multiplier]),
      [['Near Miss',5,1],['Insane Drift',24,2]]);
  }
});
test('parallel traffic, a discontinuous teleport and stationary spins do not award cash',()=>{
  const s=createStreetStyle();
  const updates=[];
  for(let i=0;i<160;i++){
    updates.push(...s.update({enabled:true,delta:.05,state:tick(0,i*.55,11),drift:0,
      traffic:[{...parked(),z:i*.55-1,speed:11}]}));
  }
  updates.push(...s.update({enabled:true,delta:.05,state:tick(0,5501,11),traffic:[parked('teleport',2.6,5500)]}));
  for(let i=0;i<160;i++) updates.push(...s.update({enabled:true,delta:.05,state:tick(0,5501,13),drift:.92}));
  assert.deepEqual(updates,[]);
});
test('combo payouts obey their per-minute limit even with repeated mode resets',()=>{
  const s=createStreetStyle();
  let travelled=0,cash=0;
  for(let run=0;run<15;run++){
    s.reset();
    for(let i=0;i<28;i++) {
      travelled+=.70;
      for(const event of s.update({enabled:true,delta:.05,state:tick(0,travelled,14),drift:.95}))cash+=event.cash;
    }
  }
  assert.equal(cash,STREET_STYLE_LIMITS.cashPerMinute);
});
test('normal driving remains allocation-free; drift rubber persists and disposes cleanly',()=>{
  const scene=new Scene(),fx=createStreetJuiceEffects(scene);
  fx.update({...base,enabled:false,state:tick(),boost:true,drift:true});
  fx.update({...base,state:tick()});
  assert.equal(scene.children.length,0);
  for(let i=0;i<420;i++)fx.update({...base,state:tick(0,i*.65),drift:.88});
  assert.equal(fx.snapshot().marks,STREET_JUICE_BUDGET.standard.marks);
  for(let i=0;i<1000;i++)fx.update({...base,active:false,state:null});
  assert.deepEqual(fx.snapshot(),{marks:144,smoke:0,flames:0});
  assert.equal(scene.getObjectByName('street-juice-rubber').geometry.drawRange.count,144*6);
  let disposed=0;
  const marks=scene.getObjectByName('street-juice-rubber');
  marks.geometry.addEventListener('dispose',()=>disposed++);
  marks.material.addEventListener('dispose',()=>disposed++);
  fx.reset();
  assert.equal(disposed,2);assert.equal(scene.children.length,0);
});
test('burnout smoke works at zero speed, and blue flames require actual boost',()=>{
  const scene=new Scene(),fx=createStreetJuiceEffects(scene);
  fx.update({...base,state:tick(0,0,0),burnout:true});
  assert.equal(fx.snapshot().marks,0);
  assert.ok(fx.snapshot().smoke>0);
  assert.equal(fx.snapshot().flames,0);
  fx.update({...base,state:tick(0,1,10),boost:true});
  assert.equal(fx.snapshot().flames,4);
  fx.update({...base,state:tick(0,2,10)});
  assert.equal(fx.snapshot().flames,0);
});
test('no skid bridges missing road, and Mobile Low / reduced motion stay bounded',()=>{
  const scene=new Scene(),fx=createStreetJuiceEffects(scene);
  for(let i=0;i<80;i++)fx.update({...base,state:tick(0,i*.65),drift:true,sampleSurface:()=>null});
  assert.deepEqual(fx.snapshot(),{marks:0,smoke:0,flames:0});
  for(let i=0;i<200;i++)fx.update({...base,state:tick(0,i*.65),drift:true,boost:true,mobileLow:true});
  assert.ok(fx.snapshot().marks===32&&fx.snapshot().smoke<=6&&fx.snapshot().flames===2);
  fx.reset();
  for(let i=0;i<200;i++)fx.update({...base,state:tick(0,i*.65),drift:true,boost:true,reducedMotion:true});
  assert.deepEqual(fx.snapshot(),{marks:144,smoke:0,flames:0});
});
