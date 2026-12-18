import test from 'node:test';
import assert from 'node:assert/strict';
import {activityPrompt,activityChoice,ACTIVITY_ICONS} from '../src/world/ui/activity-prompt.js';
import { gameplayPad,PAD } from '../src/world/game/controller.js';

test('priced vendor and food prompts keep exact charges in a separate pill',()=>{
  const sample=activityPrompt('Press E · Plaza Food Truck · Grilled Street Wrap ($11)');
  assert.deepEqual(sample,{type:'food',category:'Food',title:'Grilled Street Wrap',price:'$11',available:true});
  assert.equal(activityPrompt('Press E to order the grilled cheese ($12) · sit at the table').price,'$12');
  const fuel=activityPrompt('Press E to refuel at Rock Hill Fuel & Go · $3.49/gal');
  assert.equal(fuel.type,'fuel');assert.equal(fuel.price,'$3.49/gal');
  assert.ok(ACTIVITY_ICONS.fuel);
});
test('actual names cover shop, arena and all planned race starts without invented fees',()=>{
  for(const name of ['808 Kicks Sneaker Boutique','Uptown Custom Jeweler','Nadine’s Salon','Chester Market'])
    assert.equal(activityPrompt('Press E to enter '+name)?.type,'shop');
  for(const name of ['Uptown Arena','Rooftop VIP Lounge']) {
    const p=activityPrompt('Press E to enter '+name);
    assert.equal(p.type,'arena');assert.equal(p.price,'');
  }
  for(const name of ['Chester 5K Fun Run','Catawba River Half-Marathon','Charlotte Uptown Night Marathon','Charlotte City Cycling 10K']){
    const p=activityPrompt('Press E · Resume '+name);assert.equal(p.type,'race');assert.equal(p.available,true);
  }
});
test('blocked and descriptive prompts never advertise active controller actions',()=>{
  for(const label of ['Stop at the Meridian Diner pickup window to order','Rooftop VIP Lounge · earn an Uptown Arena residency','Nadine’s Salon · closed','Active Fit · return to the marked route']){
    const p=activityPrompt(label);assert.ok(p);assert.equal(p.available,false);
  }
  assert.equal(activityPrompt('Press E to enter Uptown Arena',{kind:'guide'}).available,false);
  assert.equal(activityPrompt('Hold E to stock the Chester Market', {progress:.2}),null);
  assert.equal(activityPrompt('Press E to get out of bed'),null);
  assert.equal(activityPrompt('Press E to put the notebook away'),null);
});
test('choice pills distinguish charges from earnings; A maps to the existing interact action',()=>{
  assert.equal(activityChoice('Pay $65',{speaker:'808 Kicks'})?.price,'$65');
  assert.equal(activityChoice('Meridian Mids · $65',{speaker:'808 Kicks'})?.title,'Meridian Mids');
  assert.equal(activityChoice('Earn $80 after the shift',{speaker:'Nadine’s Salon'})?.price,'');
  const buttons=Array.from({length:16},()=>({pressed:false}));
  buttons[PAD.A].pressed=true;
  assert.equal(gameplayPad({buttons}).interact,true);
});
