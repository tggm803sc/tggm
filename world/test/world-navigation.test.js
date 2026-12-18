import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSceneNavigation, lifeObjective, mapRoadRects, localSceneLabel } from '../src/world/world-navigation.js';
import { newLifeState, MOVING_DAY } from '../src/world/entry.js';
const save = () => ({world:{entry:newLifeState({at:1})}});
const anchors = ['bed','dress','pack','gear','family','breakfast','door','drive','office','unit','studio'].map((id,i)=>({id,x:i,z:0,label:id,radius:1.5}));
test('Chester uses its own bounds and waypoints, not Meridian venue coordinates',()=>{
 const bounds={minX:-10,maxX:20,minZ:-8,maxZ:8};
 const map=buildSceneNavigation({sceneId:'scene-family-home',sceneInfo:{bounds,homeAnchors:anchors},save:save(),player:{x:0,z:1},districtPoints:[{id:'venue:outside',kind:'venue',x:900,z:900}]});
 assert.deepEqual(map.bounds,bounds);
 assert.equal(map.label,'Family home · Chester');
 assert.equal(map.points.find(p=>p.id==='objective').label,'bed');
 assert.equal(map.points.some(p=>p.id==='venue:outside'),false);
 assert.ok(map.points.find(p=>p.id==='local:door'));
});
test('Moving Day next objective follows completed actions',()=>{
 const s=save();
 s.world.entry.movingDay.done=['wake','dress'];
 assert.equal(lifeObjective(s,'scene-family-home',anchors).id,'pack');
 s.world.entry.movingDay.done=MOVING_DAY.map(r=>r.id);
 assert.equal(lifeObjective(s,'scene-family-home',anchors),null);
 assert.equal(lifeObjective(s,'scene-neighborhood',anchors).id,'drive');
});
test('apartment next waypoint follows the actual lease and move-in state',()=>{
 const s=save();
 assert.equal(lifeObjective(s,'scene-apartments',anchors).id,'office');
 s.world.life={apartment:{lease:{number:'2B'},keys:true,movedIn:[]}};
 assert.equal(lifeObjective(s,'scene-apartments',anchors).id,'unit');
 s.world.life.apartment.movedIn=['boxes'];
 assert.equal(lifeObjective(s,'scene-apartments',anchors).id,'studio');
 s.world.life.apartment.studio=true;
 assert.equal(lifeObjective(s,'scene-apartments',anchors),null);
});
test('road rectangles and segment roads share finite map geometry',()=>{
 const rect={x:0,z:2,w:10,d:4};
 const roads=mapRoadRects([rect,{from:{x:-10,z:0},to:{x:10,z:0},width:6},{from:{x:NaN,z:0}}]);
 assert.deepEqual(roads,[rect,{x:0,z:0,w:26,d:6}]);
 const m=buildSceneNavigation({sceneId:'scene-corridor',sceneInfo:{map:{roads}},player:{x:5,z:2}});
 assert.ok(m.bounds.minX < -13 && m.bounds.maxX > 13);
});
test('district keeps venue markers, vehicle name and current mission objective',()=>{
 const m=buildSceneNavigation({sceneId:'scene-district',districtPoints:[{id:'venue:808',kind:'venue',x:1,z:2},{id:'van',kind:'van',x:0,z:0},{id:'objective',kind:'objective',x:2,z:3}],vehicleName:'Meridian Horizon'});
 assert.equal(m.points.length,3);
 assert.equal(m.points[1].label,'Meridian Horizon');
 assert.equal(m.label,'Midtown Meridian');
});
test('venue names and active objective override generic room labels',()=>{
 const m=buildSceneNavigation({sceneId:'scene-venue-the-vault',sceneInfo:{venue:{name:'The Vault'}},objective:{x:2,z:4,label:'Talk to host'}});
 assert.equal(m.label,'The Vault');
 assert.equal(m.points[0].label,'Talk to host');
 assert.equal(localSceneLabel('scene-studio',null),'Studio 808');
});
