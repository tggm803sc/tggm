import test from 'node:test';
import assert from 'node:assert/strict';
import { localSceneLabel } from '../src/world/world-navigation.js';
import { columbiaRoadExit,COLUMBIA_APPROACH,COLUMBIA_ARRIVAL } from '../src/world/data/columbia-corridor-review.js';
import { SOUTHERN_I77 } from '../src/world/data/i77-southern.js';
import { roadLinksFor } from '../src/world/world-road-links.js';
import { scVisitAction } from '../src/world/life/south-carolina-region.js';
test('Columbia and southern road have actual minimap and HUD names', ()=>{
 assert.equal(localSceneLabel(SOUTHERN_I77,{},'The Runway'),'I-77 South · Great Falls');
 assert.equal(localSceneLabel(COLUMBIA_APPROACH,{},'The Runway'),'I-77 · Columbia approach');
 assert.equal(localSceneLabel(COLUMBIA_ARRIVAL,{},'The Runway'),'Columbia arrival district');
 assert.equal(localSceneLabel('scene-neighborhood',{}),'Downtown Chester');
});
test('review links select the physical lane and preserve explicit GPS selection',()=>{
 const links=roadLinksFor(COLUMBIA_APPROACH);
 assert.equal(columbiaRoadExit(COLUMBIA_APPROACH,links,{x:28,heading:Math.PI}).id,'columbia-approach-arrival');
 assert.equal(columbiaRoadExit(COLUMBIA_APPROACH,links,{x:5,heading:0}).id,'columbia-great-falls');
 assert.equal(columbiaRoadExit(COLUMBIA_APPROACH,links,{x:28,targetId:'road:columbia-great-falls'}).id,'columbia-great-falls');
 assert.equal(columbiaRoadExit(SOUTHERN_I77,roadLinksFor(SOUTHERN_I77),{x:28}).id,'great-falls-columbia');
 assert.equal(columbiaRoadExit(SOUTHERN_I77,roadLinksFor(SOUTHERN_I77),{x:5}).id,'i77-north-exit65-return');
 assert.equal(columbiaRoadExit(COLUMBIA_ARRIVAL,roadLinksFor(COLUMBIA_ARRIVAL),{}).id,'columbia-arrival-return');
 assert.equal(columbiaRoadExit('scene-corridor',roadLinksFor('scene-corridor'),{x:28}),null);
 assert.equal(scVisitAction('columbia').kind,'blocked');
});
import { canPlanColumbiaReview,columbiaDepartureSpawn,COLUMBIA_REVIEW_PLAN } from '../src/world/data/columbia-corridor-review.js';
test('review route is a transient Chester-only lane selection, not a destination unlock',()=>{
 const base={sceneId:'scene-neighborhood',save:{world:{entry:{mode:'free-roam'}}}};
 assert.equal(COLUMBIA_REVIEW_PLAN,'route:columbia-review');
 assert.equal(canPlanColumbiaReview(base),true);
 assert.equal(canPlanColumbiaReview({...base,missionId:'story'}),false);
 assert.equal(canPlanColumbiaReview({...base,sceneId:COLUMBIA_ARRIVAL}),false);
 assert.equal(canPlanColumbiaReview({...base,save:{world:{entry:{mode:'campaign'}}}}),false);
 assert.equal(columbiaDepartureSpawn({...base,planned:false,seated:true}),null);
 assert.equal(columbiaDepartureSpawn({...base,planned:true,seated:false}),null);
 assert.deepEqual(columbiaDepartureSpawn({...base,planned:true,seated:true}),{x:28,z:96,heading:Math.PI});
 assert.equal(scVisitAction('columbia').kind,'blocked');
});
