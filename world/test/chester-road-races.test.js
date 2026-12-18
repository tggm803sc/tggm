import test from 'node:test';
import assert from 'node:assert/strict';
import { planChesterDowntown,projectChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_DOWNTOWN_WAYS } from '../src/world/geo/chester-downtown-source.js';
import { CHESTER_SC9_POINTS, SC9_EXIT_X, SC9_WIDTH } from '../src/world/life/chester-sc9-route.js';
import { CHESTER_ROAD_RACES, chesterRaceCue, chesterRivalBox, chesterRivalPose,
  createChesterRace, nearbyChesterRace, raceStarts, stepChesterRace } from '../src/world/game/chester-road-races.js';
import { advanceChesterTraffic, createChesterTrafficState } from '../src/world/game/chester-traffic.js';

const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const dt=.1;
const distanceToSegment=(p,a,b)=>{
  const k=Math.min(1,Math.max(0,((p.x-a.x)*(b.x-a.x)+(p.z-a.z)*(b.z-a.z))/Math.max(.0001,d(a,b)**2)));
  return d(p,lerp(a,b,k));
};
const circuit=CHESTER_ROAD_RACES[0],sprint=CHESTER_ROAD_RACES[1];
function live(route,offsetZ=0){
  const p=raceStarts(offsetZ).find(start=>start.id===route.id);
  let state=createChesterRace(route.id,p,{offsetZ});
  for(let i=0;i<35;i++)state=stepChesterRace(state,{position:p,dt});
  assert.equal(state.status,'live');
  return state;
}
function drive(state,points,{pace=27,blockRival=false}={}){
  const pauseRival={minX:-400,maxX:1500,minZ:-400,maxZ:400};
  for(const point of points) {
    const old=state.previous,len=d(point,old);
    for(let n=1,max=Math.max(1,Math.ceil(len/(dt*pace)));n<=max;n++){
      state=stepChesterRace(state,{position:lerp(old,point,n/max),dt,obstacles:blockRival?[pauseRival]:[]});
    }
  }
  return state;
}
test('both normal routes and the shortcut follow existing authored ground and end before the physical Exit 65 handoff',()=>{
  const roads=planChesterDowntown();
  const owns=p=>roads.some(({from,to,width})=>distanceToSegment(p,from,to)<width/2);
  assert.ok(circuit.path.every(owns));
  assert.ok(circuit.checkpoints.every(owns));
  assert.ok(circuit.shortcut.every(owns));
  for (let i=1;i<circuit.path.length;i++)for(const t of [.25,.5,.75])
    assert.ok(owns(lerp(circuit.path[i-1],circuit.path[i],t)),`downtown path leg ${i}`);
  const sc9=p=>CHESTER_SC9_POINTS.slice(1).some((point,i)=>
    distanceToSegment(p,CHESTER_SC9_POINTS[i],point)<SC9_WIDTH/2);
  assert.ok(sprint.path.every(sc9));
  assert.ok(sprint.checkpoints.every(sc9));
  assert.ok(sprint.path.at(-1).x<SC9_EXIT_X-8);
});
test('signed start checks require a stopped, facing driver and use the Chester home frame',()=>{
  const p=raceStarts(17)[0];
  assert.equal(nearbyChesterRace(p,{offsetZ:17}).id,circuit.id);
  assert.equal(nearbyChesterRace(p),null);
  assert.equal(nearbyChesterRace({...p,heading:p.heading+Math.PI},{offsetZ:17}),null);
  assert.equal(nearbyChesterRace({...p,speed:5},{offsetZ:17}),null);
  const state=createChesterRace(circuit.id,p,{offsetZ:17});
  assert.equal(chesterRaceCue(state).current.z,circuit.checkpoints[0].z+17);
  assert.equal(chesterRaceCue(state).countdown,3);
  assert.equal(stepChesterRace(state,{position:p,dt,active:false}).reason,'left-driver-seat');
  assert.equal(stepChesterRace(state,{position:{x:p.x,z:p.z-80},dt}).reason,'left-course');
});
test('the normal circuit, the two-street cut-through, and Exit 65 sprint are finishable',()=>{
  const normal=drive(live(circuit),circuit.path,{blockRival:true});
  assert.equal(normal.status,'won');
  assert.equal(normal.choice,'main');
  assert.equal(normal.elapsed<45,true);
  const byId=id=>CHESTER_DOWNTOWN_WAYS.find(row=>row.id===id).points.map(projectChesterDowntown);
  const short=[circuit.path[0],circuit.path[1],...byId('w12164708'),...byId('w12167162').slice(1),
    ...byId('w12167518').slice(0,7).reverse(),circuit.path.at(-1)];
  const cut=drive(live(circuit),short,{blockRival:true});
  assert.equal(cut.status,'won');
  assert.equal(cut.choice,'shortcut');
  assert.ok(cut.elapsed<normal.elapsed);
  const result=drive(live(sprint),sprint.path,{pace:33,blockRival:true});
  assert.equal(result.status,'won');
  assert.equal(result.elapsed<70,true);
});
test('crossing directly to finish cannot skip gates; racer yields to a vehicle and clock aborts stalls',()=>{
  let state=live(circuit);
  assert.ok(chesterRivalBox(state));
  const old=chesterRivalPose(state);
  for(let n=0;n<80;n++){
    state=stepChesterRace(state,{position:state.previous,dt,obstacles:[{minX:old.x-14,maxX:old.x+14,minZ:old.z-14,maxZ:old.z+14}]});
  }
  assert.equal(state.next,0);
  assert.equal(state.rivalSpeed,0);
  assert.ok(d(chesterRivalPose(state),old)<.001);
  for(let n=0;n<1500&&state.status==='live';n++)state=stepChesterRace(state,{position:state.previous,dt});
  assert.equal(state.status,'lost');
  assert.equal(state.reason,'time-limit');
  assert.equal(chesterRivalBox(state),null);
});
test('ambient traffic yields only when a physical rival overlaps its route; unrelated traffic carries on',()=>{
  const a=createChesterTrafficState(),b=createChesterTrafficState();
  const car=a[0], barrier={minX:car.x+5,maxX:car.x+9,minZ:car.z-.8,maxZ:car.z+.8,tag:'chester-race-rival'};
  for(let i=0;i<25;i++){
    advanceChesterTraffic(a,dt,{raceRival:barrier});
    advanceChesterTraffic(b,dt);
  }
  assert.ok(a[0].x+car.halfLength<barrier.minX);
  assert.equal(a[0].reason,'chester-race-rival');
  assert.ok(b[0].x>a[0].x+5);
  assert.equal(a[1].x,b[1].x);
});
