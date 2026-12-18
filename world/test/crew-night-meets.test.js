import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, SAVE_KEY, writeSave, loadSave } from '../src/world/save.js';
import { CREW_MEET_TRACKS, crewMeetBoard, crewMeetCoursePose, crewMeetLocation, crewMeetOffers,
  crewMeetOpen, crewMeetRival, readCrewMeetBackup, settleCrewMeetRace, stageCrewMeetRace, startCrewMeetRun,
  tickCrewMeetRun } from '../src/world/crew-night-meets.js';

function career() {
  const { save }=createCareerSave({profile:{id:'Jordan',name:'Jordan',careerId:'music-producer',cash:1000},now:10});
  save.profile.cash=1000;
  save.world.garage.vehicles.push(
    {id:'pickup',name:'Jordan custom pickup',condition:100,fuel:92},
    {id:'cargo-van',name:'Mission van',condition:100,fuel:92},
  );
  return save;
}
const backing=()=>{const data=new Map();return {
  getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v), removeItem:k=>data.delete(k),
};};
const point='chester-yard';
function stage(save, {storage=backing(),video='cash',mode='drag',confirmed=true,rival=null,protectedRide}={}) {
  return stageCrewMeetRace(save,{meetId:point, mode, page:0,rivalId:rival?.id||crewMeetOffers(save,point)[0].id,
    stakeKind:video,stakeId:'pickup',confirmed},{storage,protectedRide}).ticket;
}
function runToEnd(ticket,input) {
  let run=startCrewMeetRun(ticket);
  for(let i=0;i<1600&&['countdown','driving'].includes(run.phase);i++) run=tickCrewMeetRun(run,input?.(run)||{},.05);
  return run;
}
test('meets open at 8 PM through 4:59 AM and align with both Chester frames',()=>{
  assert.deepEqual([0,4.99,5,12,19.99,20,23.99,24,NaN].map(crewMeetOpen),[true,true,false,false,false,true,true,false,false]);
  const spot=crewMeetLocation('scene-family-home',{connectedChester:true,street:{root:{position:{z:17}}}});
  assert.deepEqual([spot.x,spot.z],[23,72]);
  assert.equal(crewMeetLocation('scene-corridor'),null);
  assert.equal(crewMeetLocation('scene-district').id,'uptown-deck');
});
test('rivals stay deterministic, distinct by plate and class across far feed pages',()=>{
  const save=career();
  const a=crewMeetOffers(save,point),b=crewMeetOffers(save,point,100_000),c=crewMeetOffers(save,'uptown-deck');
  assert.deepEqual(a,crewMeetOffers(save,point));
  assert.equal(new Set([...a,...b,...c].map(x=>x.id)).size,9);
  assert.ok([...a,...b,...c].every(x=>x.name&&x.tune&&x.rank>=1&&x.stake>=80&&x.stake<=320));
  assert.equal(crewMeetRival('bogus',0),null);
  assert.deepEqual(crewMeetOffers(save,point,Infinity),[]);
});
test('requires confirmed real save and an isolated verified backup for staked rounds',()=>{
  const save=career(), storage=backing();
  storage.setItem(SAVE_KEY,'unrelated saved slots');
  assert.equal(stage(save,{storage,confirmed:false}),undefined);
  assert.equal(stage(save,{storage:{getItem:()=>null,setItem(){}}}),undefined);
  assert.ok(stage(save,{storage}));
  assert.equal(storage.getItem(SAVE_KEY),'unrelated saved slots');
  assert.deepEqual(JSON.parse(readCrewMeetBackup(save,storage)).save,save);
  assert.ok(stage(save,{storage:null,video:'exhibition'}));
  assert.equal(stage(save,{video:'pink',protectedRide:'pickup'}),undefined);
  save.profile.cash=0;assert.equal(stage(save),undefined);
});
test('drag needs real checkpoint progression; result pays once across Continue',()=>{
  const storage=backing();
  const save=writeSave(career(),storage).save, ticket=stage(save,{storage});
  const run=runToEnd(ticket,()=>({throttle:1}));
  assert.equal(run.phase,'finished');
  assert.equal(run.next,ticket.track.points.length);
  assert.equal(settleCrewMeetRace(save,{...run}).ok,false);
  assert.equal(settleCrewMeetRace({...save,revision:save.revision+1},run).ok,false);
  const settled=settleCrewMeetRace(save,run);
  assert.equal(settled.ok,true);
  assert.equal(settled.result.outcome,'won');
  assert.equal(settled.save.profile.cash,save.profile.cash+ticket.rival.stake);
  const continued=writeSave(settled.save,storage).save;
  assert.equal(loadSave(save.slot,storage).save.profile.cash,continued.profile.cash);
  assert.equal(crewMeetBoard(continued)[0].rival,ticket.rival.name);
  assert.equal(settleCrewMeetRace(continued,run).ok,false);
});
test('abandoning does not settle; a pink-slip timeout removes only the pledged spare',()=>{
  const save=career();
  const rival=crewMeetOffers(save,point).find(row=>row.pinkStakes.some(car=>car.id==='pickup'));
  assert.ok(rival);
  const ticket=stage(save,{video:'pink',rival});
  const idle=startCrewMeetRun(ticket);
  assert.equal(settleCrewMeetRace(save,idle).ok,false);
  let run=idle;
  while(['countdown','driving'].includes(run.phase))run=tickCrewMeetRun(run,{},.1);
  assert.equal(run.phase,'timed-out');
  const lost=settleCrewMeetRace(save,run);
  assert.equal(lost.result.outcome,'lost');
  assert.equal(lost.save.profile.cash,save.profile.cash);
  assert.deepEqual(lost.save.world.garage.vehicles.map(x=>x.id),['family-sedan','cargo-van']);
});
test('circuit opponent follows authored turns and straight-line play cannot clear circuit',()=>{
  const track=CREW_MEET_TRACKS.circuit;
  assert.notEqual(crewMeetCoursePose(track,.4).heading,0);
  assert.deepEqual(crewMeetCoursePose(track,0),{x:-25,z:-39,heading:0});
  const run=runToEnd(stage(career(),{mode:'circuit'}),()=>({throttle:1}));
  assert.equal(run.phase,'timed-out');
  assert.ok(run.next>1&&run.next<track.points.length);
});
test('a steered circuit run crosses every checkpoint and can beat the ranked rival',()=>{
  const save=career(), ticket=stage(save,{mode:'circuit',video:'exhibition'});
  const run=runToEnd(ticket, run=>{
    const player=run.vehicle,g=run.ticket.track.points[run.next],n=run.ticket.track.points[run.next+1];
    const gap=Math.hypot(g.x-player.x,g.z-player.z);
    const l=n ? Math.hypot(n.x-g.x,n.z-g.z) : 1;
    const target=Math.atan2(g.x+(n?(n.x-g.x)/l:0)-player.x,g.z+(n?(n.z-g.z)/l:0)-player.z);
    const a=target-player.heading, steer=Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*1.7));
    const desired=gap<11?7.4:16;
    return {steer,throttle:player.speed<desired?1:0,brake:player.speed>desired+2?.52:0};
  });
  assert.equal(run.phase,'finished');
  assert.equal(settleCrewMeetRace(save,run).result.outcome,'won');
});
