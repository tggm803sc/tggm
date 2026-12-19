import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { dressRoadLinks } from '../src/world/game/road-link-dressing.js';
import { buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';
import { SCENE_GATES } from '../src/world/geo/guidance.js';
import {
  EXPRESS_LINE, EXPRESS_ROCK_HILL, EXPRESS_CHARLOTTE, EXPRESS_CORRIDOR_LENGTH, EXPRESS_ARRIVAL_LENGTH,
  expressCoachBounds, expressCorridorPose, expressArrivalPose, preflightExpressArrival, boardExpress,
  requestExpressStop, advanceExpress, commitExpressHandoff, disembarkExpress,
} from '../src/world/game/carolinas-express-road.js';
import { installDom } from './fixtures/headless-dom.js';

const charter={...EXPRESS_ROCK_HILL.coach,id:EXPRESS_LINE,speed:0,atStop:true};
const pickup={scene:EXPRESS_ROCK_HILL.scene,coach:charter,player:EXPRESS_ROCK_HILL.curb,look:.62,
  checkpoint:{sceneId:EXPRESS_ROCK_HILL.scene,player:EXPRESS_ROCK_HILL.curb}};
const gate=SCENE_GATES[EXPRESS_ROCK_HILL.scene].outbound;
const clear=()=>true;
const boundsOverlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ&&
  (b.minY??0)<a.maxY&&(b.maxY??Infinity)>0;
const pad=(x,z,half=.36)=>({minX:x-half,maxX:x+half,minZ:z-half,maxZ:z+half,minY:0,maxY:2});
const step=(run,n,options)=>{
  for(let i=0;i<n;i++)run=advanceExpress(run,.1,options);
  return run;
};

test('verified dispatch only boards the stopped Express at the Rock Hill curb',()=>{
  assert.equal(boardExpress(),null);
  assert.equal(boardExpress({...pickup,coach:{...charter,id:'rock-hill-local'}}),null);
  assert.equal(boardExpress({...pickup,coach:{...charter,speed:4}}),null);
  assert.equal(boardExpress({...pickup,player:{...pickup.player,x:-40}}),null);
  assert.equal(boardExpress({...pickup,coach:{...charter,z:905}}),null);
  assert.equal(boardExpress(pickup)?.seat,'window');
});

test('actual authored corridor surfaces carry the swept coach through the z=908 road gate',()=>{
  const dom=installDom();
  try{
    const c=buildCorridor({settings:{detail:'low',mobile:true,dynamicLights:0}});
    const usable=c.grounds.filter(g=>['fuel-forecourt','exit-ramp','i77-north','arrival-forecourt'].includes(g.tag));
    const surfaces=buildSurfaceIndex(usable);
    assert.equal(gate.at,908);
    assert.equal(expressCorridorPose(EXPRESS_CORRIDOR_LENGTH).z,gate.at);
    assert.equal(expressCorridorPose(EXPRESS_CORRIDOR_LENGTH).heading,0);
    for(let d=0;d<EXPRESS_CORRIDOR_LENGTH;d+=.5){
      const p=expressCorridorPose(d), area=expressCoachBounds(p);
      // Check the true oriented tyre/body footprint, not merely the centre.
      for(const forward of [-3.1,0,3.1])for(const side of [-1.1,0,1.1]){
        const x=p.x+Math.sin(p.heading)*forward+Math.cos(p.heading)*side;
        const z=p.z+Math.cos(p.heading)*forward-Math.sin(p.heading)*side;
        assert.ok(groundAt(surfaces,x,z,{feetY:.3}),JSON.stringify({d,x,z,p}));
      }
      assert.ok(!c.colliders.some(o=>boundsOverlap(area,o)),JSON.stringify({p,
        blocked:c.colliders.filter(o=>boundsOverlap(area,o)).map(o=>o.tag)}));
    }
  }finally{dom.restore();}
});

test('authored west driveway and curb are preflighted before handoff and revalidated on exit',()=>{
  const dom=installDom();
  try{
    const a=buildApartments({settings:{detail:'low',mobile:true,dynamicLights:0}});
    assert.equal(preflightExpressArrival(a).ok,false,'raw lot without the designated road link is not enough');
    dressRoadLinks(EXPRESS_CHARLOTTE.scene,a);
    const parked=pad(a.vanSpawn.x,a.vanSpawn.z,1.95);
    const result=preflightExpressArrival(a,[parked]);
    assert.equal(result.ok,true,JSON.stringify(result));
    assert.deepEqual(result.entry,EXPRESS_CHARLOTTE.entry);
    assert.equal(preflightExpressArrival(a,[parked,pad(-19,22)]).reason,'apartment-coach-path-blocked');
    assert.equal(preflightExpressArrival(a,[parked,pad(EXPRESS_CHARLOTTE.curb.x,EXPRESS_CHARLOTTE.curb.z)]).reason,
      'apartment-curb-blocked');
    const initial=boardExpress(pickup);
    const requested=requestExpressStop(initial);
    const stillRockHill=step(requested,100,{clear,arrivalInfo:a});
    assert.equal(stillRockHill.phase,'corridor');
    assert.ok(stillRockHill.pose.z>700&&stillRockHill.pose.z<gate.at);
    assert.equal(disembarkExpress(stillRockHill,{info:a}),null);
    assert.equal(commitExpressHandoff(stillRockHill,{scene:EXPRESS_CHARLOTTE.scene,info:a}),stillRockHill);

    const blockedAtGate=step(stillRockHill,500,{clear,arrivalInfo:a,arrivalBlockers:[pad(-19,22)]});
    assert.equal(blockedAtGate.pose.z,gate.at);
    assert.equal(blockedAtGate.scene,EXPRESS_ROCK_HILL.scene);
    assert.equal(blockedAtGate.speed,0);
    assert.equal(blockedAtGate.phase,'corridor');
    const atGate=advanceExpress(blockedAtGate,.05,{clear,arrivalInfo:a,arrivalBlockers:[parked],look:1.05});
    assert.equal(atGate.phase,'handoff');
    assert.equal(atGate.handoff.gate.z,gate.at);
    assert.equal(commitExpressHandoff(atGate,{scene:'scene-district',info:a}),atGate,'wrong world edge');
    assert.equal(commitExpressHandoff(atGate,{scene:EXPRESS_CHARLOTTE.scene,info:a,blockers:[pad(-19,22)]}),atGate);
    const arrival=commitExpressHandoff(atGate,{scene:EXPRESS_CHARLOTTE.scene,info:a,blockers:[parked]});
    assert.equal(arrival.phase,'approach');
    assert.deepEqual(arrival.pose,EXPRESS_CHARLOTTE.entry);
    assert.equal(arrival.look,1.05);
    assert.equal(arrival.checkpoint,pickup.checkpoint);
    assert.equal(arrival.seat,requested.seat);
    assert.equal(arrival.stopQueued,true);
    assert.equal(disembarkExpress(arrival,{info:a}),null,'must continue along the real destination driveway');

    const terminal=step(arrival,260,{clear,arrivalInfo:a});
    assert.equal(terminal.phase,'terminal',JSON.stringify(terminal));
    assert.equal(terminal.distance,EXPRESS_ARRIVAL_LENGTH);
    assert.deepEqual(terminal.pose,EXPRESS_CHARLOTTE.coach);
    assert.equal(terminal.speed,0);
    assert.equal(disembarkExpress(terminal,{info:a,blockers:[pad(EXPRESS_CHARLOTTE.curb.x,EXPRESS_CHARLOTTE.curb.z)]}),null);
    const receipt=disembarkExpress(terminal,{info:a,blockers:[parked]});
    assert.equal(receipt.state.role,null);
    assert.equal(receipt.player.x,EXPRESS_CHARLOTTE.curb.x);
    assert.equal(receipt.player.z,EXPRESS_CHARLOTTE.curb.z);
  }finally{dom.restore();}
});

test('advance is bounded by actual time and fails closed on traffic or absent clearance',()=>{
  const ride=boardExpress(pickup);
  assert.equal(advanceExpress(ride,20),ride);
  const held=advanceExpress(ride,20,{clear:()=>false});
  assert.deepEqual(held.pose,ride.pose);
  const stepped=advanceExpress(ride,20,{clear});
  assert.ok(stepped.distance>0&&stepped.distance<.1);
  assert.equal(stepped.scene,ride.scene);
  assert.equal(expressArrivalPose(0).z,EXPRESS_CHARLOTTE.entry.z);
});
