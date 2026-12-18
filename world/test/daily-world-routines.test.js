import assert from 'node:assert/strict';
import {test} from 'node:test';
import { Group } from 'three';
import { DAILY_ROUTINE_SITES,dailyRoutinePlan,mountDailyWorldRoutines,routinePose } from '../src/world/game/daily-world-routines.js';

const active=(scene,hour)=>dailyRoutinePlan(scene,hour).map(s=>s.activity);
test('career clock swaps work, diner crowds, pickup and the rooftop late set',()=>{
  assert.deepEqual(active('scene-corridor',7),['work']);
  assert.deepEqual(active('scene-corridor',13),['social']);
  assert.deepEqual(active('scene-corridor',23),[]);
  assert.deepEqual(active('scene-neighborhood',15),['pickup']);
  assert.deepEqual(active('scene-neighborhood',4),[]);
  assert.deepEqual(active('scene-venue-meridian-diner',7),['coffee']);
  assert.deepEqual(active('scene-venue-meridian-diner',12),['meal']);
  assert.deepEqual(active('scene-venue-meridian-diner',16),[]);
  assert.deepEqual(active('scene-venue-meridian-diner',21),['meal']);
  assert.deepEqual(active('scene-venue-meridian-diner',23),[]);
  assert.deepEqual(active('scene-venue-uptown-arena',21),['dance']);
  assert.deepEqual(active('scene-venue-uptown-arena',25),['dance']);
  assert.deepEqual(active('scene-venue-uptown-arena',3),[]);
  assert.deepEqual(active('scene-family-home',8),[],'existing household routes own named breakfast actors');
});

test('activity pose loops are small and reduced-motion keeps a stable pose',()=>{
  for(const site of DAILY_ROUTINE_SITES){
    const p=site.points[0];
    const a=routinePose(site,p,0,0),b=routinePose(site,p,0,1.2);
    assert.notDeepEqual(a,b);
    assert.ok(Math.hypot(b.x-p.x,b.z-p.z)<.24);
    assert.deepEqual(routinePose(site,p,0,1,{reducedMotion:true}),routinePose(site,p,0,100,{reducedMotion:true}));
  }
});

test('same scene switches by hour, caps mobile draws and never renders on the wrong floor',()=>{
  const root=new Group();
  const scene='scene-venue-uptown-arena';
  const [roof]=dailyRoutinePlan(scene,21);
  const p=roof.points[0];
  const lane=mountDailyWorldRoutines({root,sceneId:scene});
  lane.update(.2,{x:p.x,z:p.z,y:0,hour:21,mobile:true});
  assert.equal(lane.root.visible,false);
  lane.update(.2,{...p,hour:21,mobile:true});
  assert.equal(lane.root.visible,true);
  assert.equal(lane.snapshot().count,2);
  lane.update(.2,{...p,hour:21,mobile:false});
  assert.equal(lane.snapshot().count,3);
  lane.update(.2,{...p,hour:11,mobile:false});
  assert.equal(lane.snapshot().count,0);
  assert.equal(lane.root.visible,false);
  assert.equal(root.children.length,1);
});

test('render is culled far away and respects actual blocked slots',()=>{
  const [diner]=dailyRoutinePlan('scene-venue-meridian-diner',12);
  const [p]=diner.points;
  const lane=mountDailyWorldRoutines({root:new Group(),sceneId:diner.scene,sceneInfo:{
    colliders:[{minX:p.x-.1,maxX:p.x+.1,minZ:p.z-.1,maxZ:p.z+.1,maxY:2}],
  }});
  lane.update(.2,{...p,hour:12});
  assert.equal(lane.snapshot().count,2);
  lane.update(.2,{x:100,y:0,z:100,hour:12});
  assert.equal(lane.snapshot().count,0);
  assert.equal(mountDailyWorldRoutines({root:new Group(),sceneId:'scene-family-home'}),null);
});

test('all seven windows reserve accessible, nonblocked pockets in actual game builders',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {buildCorridor}=await import('../src/world/game/corridor-scene.js');
  const {buildInterior}=await import('../src/world/game/interiors.js');
  const {venueById}=await import('../src/world/venues.js');
  const dom=installDom();
  const settings={mobile:true};
  let seen=0;
  try{
    for(const [sceneId,build] of [
      ['scene-neighborhood',()=>buildConnectedChester({settings,streetFrame:true})],
      ['scene-corridor',()=>buildCorridor({settings})],
      ['scene-venue-meridian-diner',()=>buildInterior(venueById('meridian-diner'),{settings})],
      ['scene-venue-uptown-arena',()=>buildInterior(venueById('uptown-arena'),{settings})],
    ]){
      const sceneInfo=build();
      const lane=mountDailyWorldRoutines({root:sceneInfo.root,sceneId,sceneInfo,settings});
      assert.ok(lane);
      for(const site of DAILY_ROUTINE_SITES.filter(s=>s.scene===sceneId)){
        lane.update(.2,{...site.points[0],hour:site.window[0],mobile:true});
        assert.equal(lane.snapshot().active?.id,site.id);
        assert.ok(lane.snapshot().count>0 && lane.snapshot().count<=2);
        seen++;
      }
    }
  }finally{dom.restore();}
  assert.equal(seen,7);
});
