import { after,test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave,loadSave,writeSave,SAVE_KEY } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { MISSIONS } from '../src/world/data/story.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readStoryGps,storyGpsReadout,storyPhysicalPoint,storyRoadRoute,withStoryGps } from '../src/world/story-gps.js';

const dom=installDom();
after(()=>dom.restore());
const gate9='m1-01-deadline-gate-9';
const home=()=>{
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Story GPS QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
  return skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
};

test('story waypoint saves only an eligible authored identity; stale, planned or oversized values confer no gate',()=>{
  const start=home();
  const selected=withStoryGps(start,gate9,MISSIONS);
  assert.deepEqual(selected.world.storyGps,{version:1,missionId:gate9});
  assert.deepEqual(selected.progress,start.progress);
  assert.deepEqual(readStoryGps(selected,MISSIONS),selected.world.storyGps);
  assert.equal(readStoryGps({...selected,progress:{...selected.progress,missionsCompleted:[gate9]}},MISSIONS),null);
  assert.equal(withStoryGps(start,'m7-01-the-room-answers',MISSIONS),start,'Maya is not an unlocked GPS target');
  assert.equal(withStoryGps(start,'m5-99-not-authored',MISSIONS),start);
  assert.equal(readStoryGps({...selected,world:{...selected.world,storyGps:{version:2,missionId:gate9}}},MISSIONS),null);
  assert.equal(readStoryGps(withStoryGps(selected,null,MISSIONS),MISSIONS),null);
});

test('actual freight trigger order points at curb through return, never an inferred unlock',()=>{
  const curb={x:4,z:-26.5,radius:6},pickup={x:-54,z:48,radius:7.5};
  const hall={x:32,z:8,radius:8},delivery={x:104,z:90,radius:8};
  const info={triggers:{pickup,hall,curb,delivery},npcs:[{id:'tariq-vaughn',position:{x:1.5,z:-24}}]};
  const steps=['meet-tariq','cf-collect-van','cf-load-cargo','cf-deliver-airport','cf-return-van','cf-master-to-studio'];
  const points=steps.map(step=>storyPhysicalPoint(step,{sceneId:'scene-airport',info,van:curb}));
  assert.deepEqual(points.map(({x,z})=>[x,z]),[[1.5,-24],[4,-26.5],[-54,48],[32,8],[4,-26.5],[104,90]]);
  assert.equal(storyPhysicalPoint('cf-return-van',{sceneId:'scene-district',info}),null);
  const maya={mesh:{position:{x:3,z:7}},data:{id:'maya-osei'}};
  const console={x:4,z:3,radius:1.5};
  assert.equal(storyPhysicalPoint('m7-meet-maya',{sceneId:'scene-studio',info:{console},npcs:[maya]}).x,3);
  assert.deepEqual(storyPhysicalPoint('m7-build-loop',{sceneId:'scene-studio',info:{console}}),{...console,label:'Story objective'});
});

test('connected road lines are real graph edges and disconnected roads show a marker without a fake line',()=>{
  const roads={roads:[
    {x:0,z:45,w:16,d:150},
    {x:-40,z:48,w:100,d:18},
    {x:75,z:80,w:180,d:18},
    {x:0,z:-104,w:200,d:30},
  ]};
  const extra=[{from:{x:0,z:8},to:{x:32,z:8},width:8,label:'Dock four apron'}];
  const origin={x:-54,z:48},target={x:32,z:8,label:'Dock four',radius:8};
  const route=storyRoadRoute(roads,origin,target,{extra});
  assert.ok(route.geometry.length>=8,'paved apron connects the two actual road arms');
  assert.ok(route.geometry.every(({x,z})=>x===0||z===48||z===8),'no diagonal shortcuts outside authored geometry');
  const readout=storyGpsReadout({origin,target,map:roads,extra,driving:true});
  assert.equal(readout.status,'route');
  assert.equal(readout.label,'Dock four');
  assert.equal(storyGpsReadout({origin,target:{x:40,z:-104},map:roads,driving:true}).status,'marker');
  assert.deepEqual(storyGpsReadout({origin,target:null,map:roads,driving:true}).route,[]);
  assert.equal(storyGpsReadout({origin,target:null,map:roads,driving:true}).status,'unavailable');
});

test('normal save envelope restores physical scene and live story GPS; Clear preserves progress',()=>{
  const seeded=withStoryGps(home(),gate9,MISSIONS);
  const position={version:1,sceneId:'scene-airport',mode:'foot',player:{x:14,y:0,z:-4,heading:Math.PI},vehicle:null,seatId:null};
  const storage=new Map();
  const store={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  assert.ok(writeSave(withWorldPosition(seeded,position),store).ok);
  assert.ok(storage.has(SAVE_KEY));
  let load=loadSave('slot-1',store).save;
  const {session}=createHeadlessSession({dom,save:load,callbacks:{onStoryGps:id=>{
    load=withStoryGps(load,id,MISSIONS);return {ok:true,save:load};
  }}});
  assert.equal(session.restoreWorldPosition(load.world.position).scene,'scene-airport');
  session.debugTick(0);
  assert.equal(session.missionId,null,'the GPS only restores a destination, not a timed mission');
  assert.match(session.storyGps().label,/Meet Tariq/);
  assert.equal(session.storyGps().status,'walk');
  session.navigateTo('clear');
  assert.equal(session.storyGps(),null);
  assert.deepEqual(load.progress,seeded.progress);
  assert.equal(readStoryGps(load,MISSIONS),null);
  session.destroy();
});
