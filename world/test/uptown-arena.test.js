import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterior } from '../src/world/game/interiors.js';
import { buildUptownPlaza } from '../src/world/game/uptown-arena.js';
import { buildSurfaceIndex, groundAt, blockedByCapsule, stepFoot } from '../src/world/game/foot-physics.js';
import { DISTRICT_BUILDINGS,DISTRICT_LANDMARKS,DISTRICT_ROADS,FORECOURT_LINKS } from '../src/world/data/district.js';
import { ARENA_LIFT_LANDINGS,ROOF_HEIGHT,UPTOWN_PLAZA,buyUptownPlaza,plazaOpen,uptownLighting } from '../src/world/life/uptown-plaza.js';
import { readNeeds } from '../src/world/life/needs.js';
import { isVenueOpen,venueById } from '../src/world/venues.js';
import { createCareerSave } from '../src/world/save.js';
import { residencyPlan, residencySetlist, settleResidencyShow } from '../src/world/uptown-residency.js';
import { crownPerformanceTimeline } from '../src/world/crown-show.js';
const save=()=>createCareerSave({profile:{id:'qa',name:'Arena QA',careerId:'producer',cash:100}}).save;
const venue=venueById('uptown-arena');
function contains(rect,p) {
  return p.x>=rect.x-rect.w/2 && p.x<=rect.x+rect.w/2 && p.z>=rect.z-rect.d/2 && p.z<=rect.z+rect.d/2;
}
test('Charlotte Uptown has a public arena entrance and distinct forecourt booths clear of roads and shells',()=>{
  assert.equal(venue.name,'Uptown Arena');
  assert.equal(isVenueOpen(venue,12),false);
  assert.equal(isVenueOpen(venue,18),true);
  assert.deepEqual(DISTRICT_LANDMARKS.find(p=>p.id===venue.id).entrance,venue.entrance);
  assert.ok(FORECOURT_LINKS.some(r=>r.id==='uptown-arena:forecourt'));
  assert.ok(!DISTRICT_BUILDINGS.some(r=>contains(r,venue.entrance)));
  for(const p of UPTOWN_PLAZA){
    assert.ok(!DISTRICT_ROADS.some(r=>contains(r,p)),p.id);
    assert.ok(!DISTRICT_BUILDINGS.some(r=>contains(r,p)),p.id);
  }
});
test('arena lift has clear lower and upper landings and walkable roof guarded by rails',()=>{
  const room=buildInterior(venue,{settings:{mobile:true}});
  const surfaces=buildSurfaceIndex(room.grounds);
  for(const p of Object.values(ARENA_LIFT_LANDINGS)){
    assert.equal(groundAt(surfaces,p.x,p.z,{feetY:p.y})?.top,p.y);
    assert.equal(blockedByCapsule(room.colliders,p.x,p.z,p.y),null);
  }
  let feet={...ARENA_LIFT_LANDINGS.roof,vy:0,grounded:true};
  for(let i=0;i<320;i++) feet=stepFoot(feet,{dirX:1,dirZ:0,speed:3.5},{surfaces,colliders:room.colliders},1/60);
  assert.equal(feet.y,ROOF_HEIGHT);
  assert.ok(feet.x>34 && feet.x<39,'rail keeps Jordan on the rooftop');
  assert.ok(room.root.getObjectByName('uptown-arena-crowd').isInstancedMesh);
  assert.equal(room.root.getObjectByName('roof-uptown-skyline').count,8);
  assert.equal(room.root.getObjectByName('uptown-arena-crowd').count,16);
  assert.equal(room.lights.length,0);
});
test('day, sunset and night tint the same meshes with no dynamic lighting',()=>{
  const plaza=buildUptownPlaza({settings:{mobile:true},hour:12});
  const room=buildInterior(venue,{settings:{mobile:true}});
  const children=plaza.group.children.length;
  for(const [hour,phase] of [[12,'day'],[18,'sunset'],[23,'night'],[7,'dawn']]){
    plaza.update(hour,{hour});room.update(.01,{hour});
    assert.equal(plaza.snapshot().phase,phase);
    assert.equal(room.uptown.snapshot().phase,phase);
    assert.equal(plaza.snapshot().glow,uptownLighting(hour).glow);
  }
  assert.equal(plaza.group.children.length,children);
  let lamps=0,meshes=0; plaza.group.traverse(node=>{if(node.isLight)lamps++;if(node.isMesh)meshes++;});
  assert.equal(lamps,0);
  assert.ok(meshes<=25,meshes+' drawables');
});
test('plaza vendors and buskers use separate opening hours and only debit completed purchases',()=>{
  const start=save(),[vendor,,busker]=UPTOWN_PLAZA;
  assert.equal(plazaOpen(vendor,12),true);
  assert.equal(plazaOpen(busker,12),false);
  assert.equal(buyUptownPlaza(start,busker.id,{hour:12}).save,start);
  const meal=buyUptownPlaza(start,vendor.id,{hour:17});
  assert.equal(meal.save.profile.cash,89);
  assert.ok(readNeeds(meal.save).hunger>readNeeds(start).hunger);
  const tip=buyUptownPlaza(meal.save,busker.id,{hour:18});
  assert.equal(tip.save.profile.cash,86);
  assert.ok(readNeeds(tip.save).mood>readNeeds(meal.save).mood);
  assert.equal(start.profile.cash,100);
  assert.equal(buyUptownPlaza({...start,profile:{...start.profile,cash:3}},vendor.id,{hour:17}).ok,false);
});
test('arena show unlocks rooftop VIP through the regular set loop, with no midnight duplicate payout',()=>{
  const s=save();
  const tracks=['one','two'].map(id=>({id,title:id,status:'released',percent:91,audience:170,release:{day:2}}));
  s.world.music={tracks};
  const set=residencySetlist(s,['one','two']);
  const cueElapsed=crownPerformanceTimeline(set.tracks).songs.map(song=>song.cue);
  const request={venueId:venue.id,startedDay:4,startedHour:18.5,trackIds:['one','two'],cueElapsed};
  const paid=settleResidencyShow(s,request);
  assert.equal(paid.ok,true);
  assert.equal(paid.result.earnedVIP,true);
  assert.equal(paid.save.profile.cash,260);
  assert.equal(residencyPlan(paid.save,{venueId:venue.id,day:5,hour:1}).vip,true);
  assert.equal(settleResidencyShow(paid.save,{...request,startedDay:5,startedHour:1}).ok,false);
});

test('live ACT opens the arena and rides the rooftop lift both ways',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const {skipMovingDay}=await import('../src/world/entry.js');
  const {ARENA_LIFT,ROOF_LIFT}=await import('../src/world/life/uptown-plaza.js');
  const dom=installDom();
  const starting=skipMovingDay(save()).save;
  starting.world.venues={...starting.world.venues,[venue.id]:{residency:{joinedOn:1}}};
  const {session,hud,prompts}=createHeadlessSession({dom,save:starting});
  function tick(count=5){for(let i=0;i<count;i++)session.debugTick(.05);}
  function act(){hud.touchState.interact=true;tick(1);hud.touchState.interact=false;tick(2);}
  function go({x,z}){session.debugTeleport(x,z,Math.PI);tick();}
  try{
    session.start('free-roam');
    session.enterScene('scene-district',{spawn:{...venue.entrance,heading:Math.PI}});
    session.skipCinematic();
    session.debugSetHour(22);
    tick();
    assert.match(prompts.at(-1),/enter Uptown Arena/);
    act();
    assert.equal(session.sceneName,'venue-uptown-arena');
    go(ARENA_LIFT);
    assert.match(prompts.at(-1),/lift to Rooftop VIP Lounge/);
    act();
    assert.equal(session.debugPose().player.y,ROOF_HEIGHT);
    assert.ok(session.debugPose().camera.y>ROOF_HEIGHT+.8);
    go(ROOF_LIFT);
    assert.match(prompts.at(-1),/lift down to Uptown Arena/);
    act();
    assert.equal(session.debugPose().player.y,0);
  } finally {session.destroy();dom.restore();}
});


test('the real arena stage answers the authored show cue with steady color and a timed end',()=>{
  const room=buildInterior(venue,{settings:{mobile:true}});
  const cue=room.root.getObjectByName('uptown-arena-call-and-response');
  const wash=room.root.getObjectByName('uptown-arena-steady-show-wash');
  const crowd=room.root.getObjectByName('uptown-arena-crowd');
  const colliders=structuredClone(room.colliders);
  assert.equal(cue.visible,false);
  room.uptown.setPerformance('playing',55,{singalong:true});
  assert.equal(cue.visible,false);
  room.uptown.setPerformance('playing',77,{singalong:true,reducedMotion:true});
  assert.equal(cue.visible,true);
  assert.equal(crowd.position.y,0);
  assert.ok(wash.material.emissiveIntensity>.6);
  room.update(1.5,{hour:20});
  assert.equal(cue.visible,false);
  assert.equal(crowd.visible,true);
  assert.deepEqual(room.colliders,colliders);
  assert.equal(room.lights.length,0);
});
