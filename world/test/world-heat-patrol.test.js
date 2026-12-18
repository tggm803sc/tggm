import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHeatPatrol, patrolRoadContains } from '../src/world/game/heat-patrol.js';

const paved=p=>Math.abs(p.x)<=2;
const driver=z=>({x:0,z});
function drive(patrol,{stars=5,mobile=false,blocked=()=>false}={}){
  for(let z=0;z<90;z+=.5) patrol.update(.05,{district:'chester',stars,driver:driver(z),paved,mobile,blocked});
  return patrol.snapshot();
}
test('district patrols spawn only at 3+ stars and close safely on the travelled road',()=>{
  const patrol=createHeatPatrol();
  assert.deepEqual(drive(patrol,{stars:2}),[]);
  patrol.clear();
  const cars=drive(patrol,{stars:3});
  assert.equal(cars.length,1);
  assert.ok(cars[0].z>20&&cars[0].z<78&&paved(cars[0]));
  assert.equal(cars[0].heading,0);
  const car=cars[0];
  const settled=patrol.update(.1,{district:'chester',stars:3,driver:driver(car.z+7),paved});
  assert.ok(settled[0]?.z===car.z || !settled.length);
});
test('Mobile Low caps patrols, blocked routes and district exits retire cleanly',()=>{
  const patrol=createHeatPatrol();
  assert.deepEqual(drive(patrol,{blocked:()=>true}),[]);
  patrol.clear();
  assert.equal(drive(patrol,{mobile:true}).length,1);
  assert.deepEqual(patrol.update(.01,{district:'uptown',stars:5,paved}),[]);
  assert.deepEqual(patrol.update(.01,{district:null,stars:5,paved}),[]);
});
test('second unit at high heat respects spacing; cooldown clears without changing saves',()=>{
  const patrol=createHeatPatrol();
  const cars=drive(patrol);
  assert.equal(cars.length,2);
  assert.ok(Math.abs(cars[0].z-cars[1].z)>=11.5);
  assert.deepEqual(patrol.update(.05,{district:'chester',stars:2,driver:driver(90),paved}),[]);
});

test('the diagonal interchange accepts the actual paved lane, not its grass AABB',()=>{
  const roads=[{from:{x:0,z:0},to:{x:80,z:80},width:7}];
  assert.equal(patrolRoadContains(roads,{x:44,z:43}),true);
  assert.equal(patrolRoadContains(roads,{x:4,z:70}),false);
  assert.equal(patrolRoadContains(roads,{x:43,z:37}),false);
  assert.equal(patrolRoadContains([{x:4,z:4,w:7,d:60}],{x:6,z:12}),true);
});

test('renderer lazily allocates one mobile cruiser, sits on pavement, and hides on district exit',async()=>{
  const { Group }=await import('three');
  const { mountHeatPatrol }=await import('../src/world/game/heat-patrol-scene.js');
  const world=new Group();
  const rig=mountHeatPatrol(world);
  const state={district:'chester',paved,night:true,mobile:true,reduced:true,ground:()=>.34};
  for(let z=0;z<50;z+=.5)rig.update(.05,{...state,stars:2,driver:driver(z)});
  assert.equal(world.children.length,0);
  for(let z=50;z<90;z+=.5)rig.update(.05,{...state,stars:4,driver:driver(z)});
  assert.equal(world.children.length,1);
  assert.equal(world.children[0].visible,true);
  assert.equal(world.children[0].position.y,.34);
  assert.equal(world.children[0].userData.chesterFleetLampState.night,true);
  rig.update(.05,{...state,district:null,stars:5});
  assert.equal(world.children[0].visible,false);
});
