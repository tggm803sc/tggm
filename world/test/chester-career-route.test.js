import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_CAREER_STAGES, chesterCareerPoint, chesterCareerView, commitChesterCareerStep,
  createChesterCareerRoutePlayer } from '../src/world/chester-career-route.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { buildSurfaceIndex, groundAt, stepFoot } from '../src/world/game/foot-physics.js';

const sceneId='scene-neighborhood', profileId='chester-test';
const initial={
  profile:{id:profileId,cash:100,reputation:1,xp:42},progress:{mission:'external'},
  world:{entry:{mode:'new-life',stage:'chester'},career:{id:'artist'},cooking:{meal:true},garage:{car:'preserved'}},
};
const fakeTrail=[
  {id:'native-first',x:-151,z:18.42,radius:1.5},{id:'native-walk',x:-152,z:44,radius:1.5},
  {id:'native-end',x:-154,z:70,radius:1.5},
];
const venue={sceneId,stateParkTrail:fakeTrail};
const clone=value=>JSON.parse(JSON.stringify(value));
const typeCount=(row)=>row.type==='beat'?3:row.type==='walk'?row.targets.length:row.type==='setup'?2:1;
const proof=(row,overrides={})=>({id:row.id,type:row.type,profileId,sceneId,verified:true,count:typeCount(row),seconds:row.type==='pickup'?0:3.2,...overrides});
const pass = result=>{assert.equal(result.ok,true,result.reason);return clone(result.save);};
const list=save=>chesterCareerView(save,venue);
const stage=save=>list(save).current;
function advanceCore(save=initial,end=CHESTER_CAREER_STAGES.length){
  for(let i=0;i<end;i++)save=pass(commitChesterCareerStep(save,proof(stage(save)),venue,100+i));
  return save;
}
function fixture(save=initial){
  const row=stage(save), notices=[],settlements=[],cues=[];
  const controller=createChesterCareerRoutePlayer({
    onCommit:receipt=>{settlements.push(receipt);return commitChesterCareerStep(save,receipt,venue,100);},
    onNotice:message=>notices.push(message),onCue:(...args)=>cues.push(args),
  });
  let context={row,sceneId,profileId,eligible:true,grounded:true,moved:true,position:row.point};
  const use=patch=>{context={...context,...patch};return controller.use(context);};
  const tick=(seconds,patch)=>{context={...context,...patch};for(let rest=seconds;rest>1e-7;){
    const dt=Math.min(.1,rest);controller.step(dt,context);rest-=dt;
  }return controller.view(context);};
  return {row,use,tick,settlements,notices,cues,controller};
}

test('only initial opening gear gate is shared; pins are readonly, Chester scenes and preliminary receipts are required',()=>{
  const newSave={...initial,world:{...initial.world,entry:{mode:'new-life',stage:'family-home'}}};
  assert.equal(list(newSave).unlocked,false);
  const unlocked={...newSave,world:{...newSave.world,entry:{mode:'new-life',stage:'family-home',chapterOneKit:true}}};
  const before=clone(unlocked), prepared=list(unlocked);
  assert.equal(prepared.current.id,'collect-kit');
  assert.deepEqual(unlocked,before,'guidance did not write a receipt');
  assert.equal(chesterCareerView(unlocked,{sceneId:'scene-district'}).current.point,null);
  assert.equal(commitChesterCareerStep(initial,proof(CHESTER_CAREER_STAGES.at(-1)),venue).ok,false);
  assert.equal(commitChesterCareerStep(initial,proof(stage(initial),{verified:false}),venue).ok,false);
  assert.equal(commitChesterCareerStep(initial,proof(stage(initial),{profileId:'different-slot'}),venue).ok,false);
  assert.equal(commitChesterCareerStep(initial,proof(stage(initial),{sceneId:'scene-district'}),{sceneId:'scene-district'}).ok,false);
});

test('the authored stop/ground markers agree with both real Chester save frames and native park geometry',()=>{
  for(const frame of ['scene-family-home','scene-neighborhood']){
    const scene=buildConnectedChester({settings:{mobile:true,detail:'low',dynamicLights:0},streetFrame:frame==='scene-neighborhood'});
    const surfaces=buildSurfaceIndex(scene.grounds);
    const points=CHESTER_CAREER_STAGES.flatMap(row=>[row.site.point,...row.gates].map(point=>chesterCareerPoint({...row.site,point},frame)));
    assert.equal(scene.stateParkTrail.length,5);
    for (const {x,z} of [...points,...scene.stateParkTrail]) {
      const ground=groundAt(surfaces,x,z,{feetY:Infinity});
      assert.ok(Number.isFinite(ground?.top),`${frame} has no surface at ${x},${z}`);
      const pose=stepFoot({x,y:ground.top,z,grounded:true},{dirX:0,dirZ:0,speed:0},
        {surfaces,colliders:scene.colliders,floorY:0});
      assert.equal(pose.depenetrated,false,`${frame} blocked at ${x},${z}`);
      assert.equal(pose.grounded,true);
    }
  }
});

test('first four physical completions leave wallet and other state alone; real fifth stage settles once across reload',()=>{
  const pending=advanceCore(initial,4);
  assert.equal(pending.profile.cash,initial.profile.cash);
  assert.equal(list(pending).carrying,true);
  const show=stage(pending);
  assert.equal(show.id,'square-show');
  assert.equal(commitChesterCareerStep(pending,proof(show,{count:2}),venue).ok,false);
  assert.equal(commitChesterCareerStep(pending,proof(show,{seconds:show.seconds+.1}),venue).ok,false);
  const done=pass(commitChesterCareerStep(pending,proof(show),venue));
  assert.equal(done.profile.cash,186);assert.equal(done.profile.reputation,8);
  for(const field of ['entry','garage','cooking','career'])assert.deepEqual(done.world[field],initial.world[field],field);
  assert.equal(done.progress.mission,initial.progress.mission);
  assert.equal(list(done).carrying,false);
  assert.equal(commitChesterCareerStep(done,proof(show),venue).already,true);
  assert.equal(stage(done).id,'state-park-trail');
  const trail=pass(commitChesterCareerStep(done,proof(stage(done)),venue));
  assert.equal(trail.profile.cash,186);
  assert.equal(list(trail).trailComplete,true);
  assert.equal(list(trail).current,null);
  assert.equal(chesterCareerView(done,{sceneId}).current,null,'missing park does not block core settlement');
});

test('pickup needs player action on the ground; real cue timing counts three distinct hits or fails without writing',()=>{
  const pickup=fixture();
  assert.equal(pickup.use({grounded:false}),false);
  assert.equal(pickup.use({grounded:true,position:{x:200,z:200}}),false);
  assert.equal(pickup.use({position:pickup.row.point}),true);
  assert.equal(pickup.settlements[0].id,'collect-kit');
  const record=fixture(advanceCore(initial,1));
  assert.equal(record.use(),true);
  assert.equal(record.use(),false,'not on a cue');
  record.tick(1.05);assert.equal(record.use(),true);assert.equal(record.use(),false);
  record.tick(.95);assert.equal(record.use(),true);
  record.tick(.95);assert.equal(record.use(),true);
  record.tick(1.45);
  assert.equal(record.settlements.length,1);
  assert.equal(record.settlements[0].count,3);
  const missed=fixture(advanceCore(initial,1));missed.use();missed.tick(5);
  assert.equal(missed.settlements.length,0);
  assert.match(missed.notices.at(-1),/missed/);
});

test('court and State Park progress only through distinct ordered moving foot gates; Saluda needs a separate clip interaction',()=>{
  const court=fixture(advanceCore(initial,2));
  const [a,b,c]=court.row.targets;
  court.use();
  assert.match(court.tick(1,{position:c}).info,/1\/3/);
  assert.match(court.tick(1,{position:a,moved:false}).info,/1\/3/);
  assert.match(court.tick(1,{moved:true}).info,/2\/3/);
  assert.match(court.tick(1,{position:c}).info,/2\/3/);
  court.tick(1,{position:b});court.tick(1,{position:c});
  assert.equal(court.settlements[0].count,3);
  const board=fixture(advanceCore(initial,3));board.use();
  assert.equal(board.use(),false,'no stationary next-button settlement');
  board.tick(1,{position:board.row.targets[0]});
  assert.equal(board.use(),true);
  assert.equal(board.settlements[0].count,2);
  const trail=fixture(advanceCore());
  trail.use();
  trail.tick(1,{position:trail.row.targets[1]});
  assert.equal(trail.settlements.length,0);
  trail.tick(1,{position:trail.row.targets[0]});trail.tick(1,{position:trail.row.targets[1]});
  assert.equal(trail.settlements[0].count,2);
});
