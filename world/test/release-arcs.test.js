import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNextAlbums, nextAlbumsBoard, nextAlbumsScene, NEXT_ALBUMS_DARK_DAYS_IDS } from '../src/world/story/next-albums-chapters.js';
import { RELEASE_ARCS } from '../src/world/story/release-arcs-playable.js';
import { applyReleaseArc, releaseArcScene, releaseArcsBoard } from '../src/world/story/release-arcs.js';

const context = { inMission:false, onFoot:true, reachable:true };
const at = 2036;
const reload = value => JSON.parse(JSON.stringify(value));
const state = (balance = 500) => ({
  profile:{ id:'fixture-career', cash:balance, reputation:0, xp:24 },
  progress:{ flags:['kept'], xp:24 },
  world:{ darkDays:{ receipts:Object.fromEntries(NEXT_ALBUMS_DARK_DAYS_IDS.map(id => [id,{ missionId:id }])) },
    career:{ gigs:3 }, cooking:{ times:2 } },
});
const pass = result => {
  assert.equal(result.ok,true,result.reason);
  return reload(result.save);
};
const track = (save,id,where=context) => applyReleaseArc(save,'track',{id},where,at);
const choose = (save,id,where={}) => applyReleaseArc(save,'select',{id},{
  ...context, sceneId:releaseArcScene(save)?.target.sceneId, ...where,
},at);

function chaptersFinished(save=state()) {
  for (const row of nextAlbumsBoard(save).rows) {
    save = pass(applyNextAlbums(save,'track',{id:row.id},context,at));
    while (nextAlbumsScene(save)) {
      const beat = nextAlbumsScene(save);
      save = pass(applyNextAlbums(save,'select',{id:beat.options[0].id},{...context,sceneId:beat.target.sceneId},at));
    }
  }
  return save;
}

function runArc(save,route,branchIndex=0) {
  const original = reload(save);
  const branch = route.branches[branchIndex];
  save = pass(track(save,route.id));
  assert.equal(releaseArcScene(save).step,'verse');
  save = pass(choose(save,'setup'));
  assert.equal(releaseArcScene(save).step,'hook');
  save = pass(choose(save,branch.id));
  const beat = releaseArcScene(save);
  assert.equal(beat.place,branch.place);
  assert.equal(beat.step,'consequence');
  for (let task=0; task<branch.tasks.length; task++) {
    assert.match(releaseArcScene(save).line,new RegExp('Task '+(task+1)));
    assert.equal(save.profile.cash,original.profile.cash);
    assert.equal(save.profile.reputation,original.profile.reputation);
    save=pass(choose(save,'task:'+task));
  }
  assert.equal(releaseArcScene(save),null);
  assert.equal(save.profile.cash,original.profile.cash + branch.cash - branch.cost);
  assert.equal(save.profile.reputation,original.profile.reputation + branch.rep);
  assert.equal(save.world.releaseArcs.receipts[route.id].effect,branch.effect);
  assert.equal(track(save,route.id).ok,false);
  assert.equal(choose(save,'task:'+(branch.tasks.length-1)).ok,false);
  for (const field of ['darkDays','nextAlbums','cooking','career']) {
    assert.deepEqual(save.world[field],original.world[field],field);
  }
  assert.deepEqual(save.progress.flags,original.progress.flags);
  return save;
}

test('21 exact unique releases, preserving six canonical sequel paths, seven authored arcs, and eight rotation-only titles', () => {
  const save=state();
  const view=releaseArcsBoard(save);
  const rows=view.groups.flatMap(group=>group.rows);
  assert.equal(rows.length,21);
  assert.equal(new Set(rows.map(row=>row.title)).size,21);
  for(const [kind,count] of Object.entries({canonical:6,story:2,gig:5,rotation:8})) {
    assert.equal(rows.filter(row=>row.kind===kind).length,count,kind);
  }
  for(const title of ['Superstar Status','Star & Money','Dark Spirits']) {
    assert.equal(rows.find(row=>row.title===title).kind,'canonical');
  }
  assert.equal(view.unlocked,false);
  assert.equal(view.total,7);
  assert.ok(rows.filter(row=>row.kind==='rotation').every(row=>row.state==='listed'&&!row.id));
  assert.equal(track(save,'track-dark-spirits').ok,false);
  assert.equal(track(save,'the-demon-inside').ok,false);
  const unlocked=chaptersFinished();
  assert.equal(releaseArcsBoard(unlocked).unlocked,true);
  assert.equal(releaseArcsBoard(unlocked).groups.flatMap(group=>group.rows)
    .find(row=>row.title==='Superstar Status').state,'complete');
});

test('all seven routes and both hook branches each persist distinct venues, tasks, rewards and exactly-once effects', () => {
  for (const branchIndex of [0,1]) {
    let save=chaptersFinished();
    for(const route of RELEASE_ARCS) {
      assert.equal(route.branches.length,2);
      assert.notEqual(route.branches[0].place,route.branches[1].place);
      assert.notEqual(route.branches[0].effect,route.branches[1].effect);
      assert.notDeepEqual(route.branches[0].tasks,route.branches[1].tasks);
      save=runArc(save,route,branchIndex);
    }
    assert.equal(releaseArcsBoard(save).completed,7);
  }
});

test('a real prior story receipt unlocks the later arc and carries the chosen consequence into its verse', () => {
  const initial=chaptersFinished();
  const first=RELEASE_ARCS[0];
  assert.equal(track(initial,'free-me').ok,false);
  for (const branchIndex of [0,1]) {
    const qualified=runArc(initial,first,branchIndex);
    const later=pass(track(qualified,'free-me'));
    assert.ok(releaseArcScene(later).line.includes('Carried forward: '+first.branches[branchIndex].effect+'.'));
    assert.equal(track(later,'music-and-numbers').ok,false,'one tracked arc at a time');
  }
  assert.equal(track({ ...initial, world:{ ...initial.world, nextAlbums:{receipts:{}} } }, 'free-me').ok,false);
});

test('correct physical anchor and current cue required, insufficient funds can reconsider or untrack without any charge', () => {
  const complete=chaptersFinished();
  const zero={...complete,profile:{...complete.profile,cash:0}};
  let save=pass(track(zero,'the-demon-inside'));
  for(const invalid of [{onFoot:false},{inMission:true},{reachable:false},{sceneId:'scene-district'}]) {
    assert.equal(choose(save,'setup',invalid).ok,false);
  }
  assert.equal(releaseArcScene(save).step,'verse');
  save=pass(choose(save,'setup'));
  save=pass(choose(save,'outside-ear'));
  assert.equal(choose(save,'task:1').ok,false);
  save=pass(choose(save,'task:0'));
  assert.equal(choose(save,'task:0').ok,false);
  assert.equal(releaseArcScene(save).affordable,false);
  assert.equal(choose(save,'task:1').ok,false);
  assert.equal(save.profile.cash,0);
  save=pass(choose(save,'reconsider'));
  assert.equal(releaseArcScene(save).step,'hook');
  assert.equal(applyReleaseArc(save,'cancel',{id:'demon-house'},context,at).ok,false);
  const cancelled=pass(applyReleaseArc(save,'cancel',{id:'the-demon-inside'},context,at));
  assert.equal(releaseArcScene(cancelled),null);
  assert.equal(cancelled.profile.cash,0);
  assert.deepEqual(cancelled.world.releaseArcs.receipts,{});
});
