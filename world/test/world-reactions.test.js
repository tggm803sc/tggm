import test from 'node:test';
import assert from 'node:assert/strict';
import { recordReleasedTracks, recordCypherWin, recordPickupWin, recordI77Milestone,
  addWorldReaction, worldTrend, I77_TREND_MPS } from '../src/world/life/world-reactions.js';
import { createCareerSave, writeSave, readSaveSlots } from '../src/world/save.js';

test('release, cypher and played 3v3 victories feed one career chart, once each', () => {
  const save=createCareerSave({profile:{name:'Jordan',id:'jordan-qa',careerId:'producer',cash:500}}).save;
  const next={...save,world:{...save.world,music:{tracks:[
    {id:'a',title:'Carolina Lights',status:'released',release:{day:1}},
    {id:'b',title:'Demo only',status:'unreleased'},
  ]}}};
  const released=recordReleasedTracks(save,next);
  assert.notEqual(released,next);
  assert.equal(recordReleasedTracks(released,released),released);
  const radio={lastSerial:{chester:2},cities:{chester:{wins:1,lastScore:121,lastOpponent:99}}};
  const won=recordCypherWin(save,released,radio);
  assert.equal(recordCypherWin(save,won,radio),won);
  const game={phase:'finished',mode:'3v3',id:'tgg-55',courtId:'chester',
    result:{won:true,score:{home:7,away:5},stats:{shots:4}}};
  assert.equal(recordPickupWin(won,{...game,mode:'1v1'}),won);
  assert.equal(recordPickupWin(won,{...game,result:{...game.result,stats:{}}}),won);
  const both=recordPickupWin(won,game);
  assert.equal(recordPickupWin(both,game),both);
  const ending=worldTrend(both);
  assert.deepEqual(ending.posts.map(p=>p.kind),['court','cypher','release']);
  assert.ok(ending.rank<ending.posts.at(-1).newRank);
  assert.equal(both.profile.cash,save.profile.cash);
  const box=new Map();
  const storage={getItem:key=>box.get(key),setItem:(key,value)=>box.set(key,value)};
  assert.ok(writeSave(both,storage).ok);
  assert.deepEqual(worldTrend(readSaveSlots(storage).saves[0]),ending);
});

test('I-77 social event uses true mph conversion, exact scene, and is one per career',()=>{
  const save={world:{day:4}};
  const right={sceneId:'scene-corridor',position:{x:2.6,z:140},speed:I77_TREND_MPS};
  assert.equal(recordI77Milestone(save,{...right,speed:I77_TREND_MPS-.01}),save);
  assert.equal(recordI77Milestone(save,{...right,sceneId:'scene-neighborhood'}),save);
  const next=recordI77Milestone(save,right);
  assert.match(worldTrend(next).posts[0].detail,/140 mph/);
  assert.equal(recordI77Milestone(next,{...right,speed:65,day:5}),next);
  assert.equal(worldTrend({...next,world:{...next.world,day:30}}).rank,100);
  assert.equal(addWorldReaction(save,{kind:'constructor',id:'bad',detail:'fake'}),save);
});

test('only a tuned Vortex GT can reach the milestone through ordinary I-77 throttle', async()=>{
  const {i77VortexTouringSpec}=await import('../src/world/life/world-reactions.js');
  const {stepVehicle}=await import('../src/world/driving.js');
  const {vehicleConfig}=await import('../src/world/game/vehicle-config.js');
  const base=vehicleConfig('sports-coupe').tuning;
  const tuned={id:'sports-coupe',tuning:{ecu:'touring-ecu'}};
  let position={x:6.6,z:120,speed:25,steer:0,heading:0,distance:0};
  const event={sceneId:'scene-corridor',position};
  assert.equal(i77VortexTouringSpec(base,tuned,{...event,sceneId:'scene-district'}),base);
  assert.equal(i77VortexTouringSpec(base,tuned,{...event,position:{...position,z:42}}),base);
  assert.equal(i77VortexTouringSpec(base,{id:'family-sedan'},event),base);
  for(let i=0;i<800 && position.speed<I77_TREND_MPS;i++){
    position=stepVehicle(position,{throttle:1},1/60,i77VortexTouringSpec(base,tuned,{...event,position}));
  }
  assert.ok(position.speed>=I77_TREND_MPS && position.z<930);
  assert.notEqual(recordI77Milestone({world:{day:1}},{...event,position,speed:position.speed}).world.socialReactions,undefined);
});
