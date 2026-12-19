import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave } from '../src/world/save.js';
import { createStreetballGame, settleStreetballGame, stepStreetballGame } from '../src/world/streetball.js';
import { installDom } from './fixtures/headless-dom.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildChesterArchitectureInterior, CHESTER_ARCH_RECORDS, CHESTER_RECORD_CRATES } from '../src/world/game/chester-architecture-interiors.js';
import { buildSurfaceIndex, blockedByCapsule } from '../src/world/game/foot-physics.js';
import { simulateRoute } from '../src/world/game/walkability.js';
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { CAROLINAS_CAST_PILOT, applyPilotCastEvent, pilotCastPlacements } from '../src/world/game/carolinas-cast-pilot.js';
import { EXTENDED_CAST_PILOTS as plans, EXTENDED_CAST_PILOT_REGISTRY as registry, applyExtendedPilotEvent as apply,
  completeExtendedCourtReceipt as courtReceipt, extendedPilotProgress as progress } from '../src/world/game/extended-carolinas-cast-pilot.js';

const [vickie,jalen]=plans;
const [coach,keon]=CAROLINAS_CAST_PILOT;
const context = (plan) => ({sceneId:plan.sceneId,venueId:plan.venueId,free:true});
const fresh = () => createCareerSave({profile:{id:'cast-1087',name:'Jordan',cash:120}}).save;
const event = (save,plan,type,extra={}) => apply(save,plan.id,{type,...extra},context(plan),127);
const settings = {mobile:true,detail:'low',dynamicLights:0};

test('the allowlisted actors are grounded on exact surfaces and new triggers leave legacy entrances open', t=>{
  const dom=installDom();t.after(()=>dom.restore());window.__TGG_GEO__=false;
  const room=buildChesterArchitectureInterior(CHESTER_ARCH_RECORDS,settings);
  const city=buildConnectedChester({settings,streetFrame:true});
  const i=room.chesterArchitectureInterior, curb={x:54,z:17.9};
  for (const [scene,plan,protectedPoints,paths] of [
    [room,vickie,[i.door,i.activity,i.service,i.practice],[
      [room.spawn,{x:0,z:1.2},{x:-.88,z:.24}],
      [room.spawn,{x:0,z:1.2},i.activity],
      [room.spawn,{x:0,z:2.53},i.service],
      [room.spawn,{x:0,z:2.48},{x:2.88,z:2.48},i.practice],
      [room.spawn,i.door],
    ]],
    [city,jalen,[CHESTER_COURT],[
      [curb,{x:54,z:19.4},{x:54.13,z:20.62}],
      [curb,{x:53.9,z:21.6},CHESTER_COURT,{x:54,z:30}],
    ]],
  ]){
    const opts={sceneId:plan.sceneId,colliders:scene.colliders,surfaces:buildSurfaceIndex(scene.grounds)};
    const extension=pilotCastPlacements({...opts,plans,registry});
    const core=pilotCastPlacements(opts);
    assert.deepEqual(extension.map(row=>row.npc.id),[plan.id]);
    assert.deepEqual(core.map(row=>row.npc.id),scene===room?[keon.id,"pachino"]:[coach.id]);
    const {x,y,z}=extension[0].position;
    assert.equal(blockedByCapsule(scene.colliders,x,z,y,{radius:.63}),null);
    for(const point of protectedPoints)
      assert.ok(Math.hypot(x-point.x,z-point.z)>plan.reach+point.radius);
    const bodies=[...core,...extension].map(({position:p})=>({
      minX:p.x-.32,maxX:p.x+.32,minZ:p.z-.32,maxZ:p.z+.32,minY:p.y,maxY:p.y+1.75,
    }));
    assert.equal(pilotCastPlacements({...opts,plans,registry,colliders:[...scene.colliders,...bodies]}).length,0);
    for(const path of paths)for(const points of [path,[...path].reverse()]){
      const trace=simulateRoute({points,start:points[0],colliders:[...scene.colliders,...bodies],surfaces:opts.surfaces});
      assert.equal(trace.ok,true,JSON.stringify({id:plan.id,points,trace}));
    }
  }
});

test('Vickie only completes after all three distinct physical crate results and grants XP/REP once',()=>{
  const save=fresh();
  assert.equal(event(save,vickie,'record-crate',{crate:'saluda'}).ok,false);
  assert.equal(apply(save,vickie.id,{type:'offer'},context(jalen)).ok,false);
  const offering=event(save,vickie,'offer');
  assert.ok(offering.ok);
  assert.equal(offering.save.profile.cash,save.profile.cash);
  assert.equal(offering.save.progress.xp,save.progress.xp);
  assert.equal(event(offering.save,jalen,'offer').ok,false);
  assert.equal(event(offering.save,vickie,'record-crate',{crate:'wrong'}).ok,false);
  const ids=CHESTER_RECORD_CRATES.map(row=>row.id);
  const first=event(offering.save,vickie,'record-crate',{crate:ids[2]});
  assert.equal(first.ok,true);
  assert.equal(event(first.save,vickie,'record-crate',{crate:ids[2]}).ok,false);
  const second=event(first.save,vickie,'record-crate',{crate:ids[0]});
  assert.equal(second.completed,undefined);
  const completed=event(second.save,vickie,'record-crate',{crate:ids[1]});
  assert.equal(completed.completed,true);
  assert.equal(completed.save.progress.xp,save.progress.xp+18);
  assert.equal(completed.save.profile.reputation,(save.profile.reputation||0)+1);
  assert.equal(completed.save.profile.cash,save.profile.cash);
  const loaded=JSON.parse(JSON.stringify(completed.save));
  assert.deepEqual(progress(loaded),{active:null,completed:{[vickie.id]:true}});
  assert.equal(event(loaded,vickie,'offer').ok,false);
  assert.equal(event(loaded,vickie,'record-crate',{crate:ids[1]}).ok,false);
  const core=applyPilotCastEvent(save,keon.id,{type:'offer'},context(keon),128);
  assert.ok(core.ok);
  assert.equal(event(core.save,vickie,'offer').ok,false);
});

const game = (overrides={}) => ({...createStreetballGame({mode:'3v3',id:'approved-local-result'}),
  phase:'finished',result:{winner:'away',won:false,stats:{passes:1,assists:1}},...overrides});
test('Jalen requires a new authoritative finished Chester 3v3 save with a real measured assist',()=>{
  const original=fresh();
  const offer=event(original,jalen,'offer').save;
  const fixture=game();
  for(const invalid of [game({phase:'playing'}),game({mode:'1v1'}),game({courtId:'west-end'}),
    game({result:{winner:'home',won:true,stats:{passes:2,assists:0}}})]){
    assert.equal(courtReceipt(offer,settleStreetballGame(offer,invalid).save,invalid,context(jalen)),null);
  }
  const settled=settleStreetballGame(offer,fixture);
  assert.ok(settled.ok&&!settled.already);
  assert.equal(courtReceipt(offer,offer,fixture,context(jalen)),null,'no successful new receipt');
  assert.equal(courtReceipt(settled.save,settled.save,fixture,context(jalen)),null,'settled already');
  assert.equal(courtReceipt(offer,settled.save,fixture,{...context(jalen),free:false}),null);
  const complete=courtReceipt(offer,settled.save,fixture,context(jalen),129);
  assert.equal(complete?.completed,true);
  assert.equal(complete.save.world.streetball.stats.assists,1);
  assert.equal(complete.save.progress.xp,offer.progress.xp+24);
  assert.equal(complete.save.profile.reputation,(offer.profile.reputation||0)+2);
  assert.equal(complete.save.profile.cash,original.profile.cash);
  assert.equal(progress(complete.save).completed[jalen.id],true);
  assert.equal(courtReceipt(complete.save,complete.save,fixture,context(jalen)),null);
});

test('real 3v3 simulation produces the qualifying receipt from passing, without a manufactured win',()=>{
  let played=createStreetballGame({courtId:'chester',mode:'3v3',seed:2027,id:'jalen-controlled-pickup'});
  for(let i=0;i<5000&&played.phase==='playing';i++){
    const pass=played.ball.ownerId===played.playerId&&played.elapsedPossession>1.2;
    played=stepStreetballGame(played,{pass},.025);
  }
  assert.equal(played.phase,'finished');
  assert.ok(played.result.stats.assists>=1);
  const offer=event(fresh(),jalen,'offer').save;
  const settlement=settleStreetballGame(offer,played);
  const grant=courtReceipt(offer,settlement.save,played,context(jalen));
  assert.ok(grant?.completed);
  assert.equal(progress(grant.save).completed[jalen.id],true);
  assert.equal(grant.save.world.streetball.stats.assists,played.result.stats.assists);
});
