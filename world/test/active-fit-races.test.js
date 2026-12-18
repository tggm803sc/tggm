import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVE_FIT_RACES,registerActiveFitRace,stepActiveFitRace,settleActiveFitRace,
  activeFitRaceView,activeFitCourseMarkers,pointOnActiveFitCourse} from '../src/world/life/active-fit-races.js';

for(const course of ACTIVE_FIT_RACES)test(course.name+' meters are physically walked/ridden, persist, and award one bib',()=>{
  const place={...course.start,hour:21,sceneId:course.sceneId};
  const registered=registerActiveFitRace({world:{}},course.id,place);
  assert.ok(registered.ok,registered.reason);
  let race=registered.race;
  const speed=course.sport==='run'?3.6:8;
  const mode=course.sport==='run'?'foot':'bicycle';
  let travelled=0;
  // Follow the authored segments, including exact corners, at meter-scaled speed.
  for(let lap=0;!race.finish&&lap<1000;lap++){
    for(const seg of course.segments){
      for(let offset=0;offset<seg.length&&!race.finish;){
        const until=Math.min(seg.length,offset+speed*.1), dist=until-offset;
        offset=until; travelled+=dist;
        const t=offset/seg.length;
        race=stepActiveFitRace(race,{sceneId:course.sceneId,mode,
          x:seg.from.x+t*(seg.to.x-seg.from.x),z:seg.from.z+t*(seg.to.z-seg.from.z)},dist/speed);
      }
    }
  }
  assert.ok(race.finish,JSON.stringify(race));
  assert.equal(race.distance,course.meters);
  assert.ok(Math.abs(travelled-race.distance)<=speed*.1+1);
  assert.ok(Math.abs(race.paceSecondsPerKm-1000/speed)<1);
  assert.equal(race.mile,Math.floor(course.meters/1609.344));
  const persisted=JSON.parse(JSON.stringify(registered.save));
  const finish=settleActiveFitRace(persisted,race);
  assert.ok(finish.ok);
  assert.equal(finish.bib,registered.race.bib);
  assert.equal(activeFitRaceView(finish.save,course.id).personal.finishes,1);
  assert.equal(settleActiveFitRace(finish.save,race).ok,false);
  assert.ok(pointOnActiveFitCourse(course.id,course.meters));
});

test('no daytime marathon, vehicle shortcuts, or skipped checkpoints; bib and water markers are physical',()=>{
  const marathon=ACTIVE_FIT_RACES.find(c=>c.id==='uptown-marathon');
  assert.equal(registerActiveFitRace({world:{}},marathon.id,{sceneId:marathon.sceneId,...marathon.start,hour:12}).ok,false);
  const [course]=ACTIVE_FIT_RACES;
  const initial=registerActiveFitRace({world:{}},course.id,{sceneId:course.sceneId,...course.start});
  const race=initial.race;
  const full=(mode,x,z,water=false)=>stepActiveFitRace(race,{sceneId:course.sceneId,mode,x,z},.1,{water});
  assert.equal(full('vehicle',course.start.x+.3,course.start.z).distance,0);
  assert.equal(full('foot',course.start.x+50,course.start.z).distance,0);
  assert.equal(full('foot',course.start.x,course.start.z+10).distance,0);
  const markers=activeFitCourseMarkers(initial.save,course.sceneId,race);
  assert.ok(markers.some(m=>m.label==='Mile 1'&&m.meters===1609.344));
  const watered=stepActiveFitRace({...race,hydration:42},{sceneId:course.sceneId,mode:'foot',...course.start},.1,{water:true});
  assert.equal(watered.hydration,72);
  assert.equal(watered.waterUsed,1);
});

test('a normal career save can suspend and resume the same bib at its exact ordered distance',async()=>{
  const { checkpointActiveFitRace,resumeActiveFitRace }=await import('../src/world/life/active-fit-races.js');
  const [c]=ACTIVE_FIT_RACES, here={sceneId:c.sceneId,...c.start};
  const started=registerActiveFitRace({world:{}},c.id,here);
  let race=started.race;
  for(let i=1;i<=20;i++)race=stepActiveFitRace(race,{...here,x:here.x+i*.3,mode:'foot'},.1);
  const suspended=checkpointActiveFitRace(started.save,race);
  assert.ok(suspended.ok,suspended.reason);
  const continued=resumeActiveFitRace(JSON.parse(JSON.stringify(suspended.save)));
  assert.equal(continued.distance,race.distance);
  assert.equal(continued.bib,race.bib);
  assert.equal(continued.elapsed,race.elapsed);
  assert.equal(continued.hydration,race.hydration);
  assert.equal(checkpointActiveFitRace(started.save,{...race,distance:10000}).ok,false);
  assert.equal(checkpointActiveFitRace(started.save,{...race,bib:999}).ok,false);
});
