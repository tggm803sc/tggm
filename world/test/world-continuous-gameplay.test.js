import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { applyMissionResult, createCareerSave } from '../src/world/save.js';
import { recordStoryCompletion, recordStoryStart } from '../src/world/story-journey.js';
import { createMissionRun, dispatchMissionEvent, missionSteps } from '../src/world/mission-state.js';
import { worldMissionRoute } from '../src/world/world-mission-route.js';

const dom = installDom();
after(() => dom.restore());

test('mission passed does not play a movie, open a modal, or rebuild the scene', () => {
  const profile = createPlayerProfile({ avatar:defaultAvatarConfig({name:'Continuous QA'}),
    backgroundId:'graft', careerId:'producer', now:10 }).profile;
  let save = createCareerSave({profile, now:20}).save;
  const first = applyMissionResult(save,{missionId:'m1-01-deadline-gate-9',rewards:{
    unlocks:['m6-01-airport-freight'],districts:['studio-row']}});
  assert.ok(first.ok);
  // Setup for the later room continuity unit: the genuine runtime contract
  // contains a curb return and won't settle when only the hall handoff landed.
  const freightId = 'm6-01-airport-freight';
  let freight = createMissionRun({missionId:freightId}).run;
  for(const step of missionSteps(freightId)) freight=dispatchMissionEvent(freight,{type:step.event}).run;
  assert.equal(freight.status,'complete');
  const returned=applyMissionResult(first.save,{missionId:freightId,rewards:{}});
  assert.ok(returned.ok);
  save = returned.save;
  const paid = [];
  const exits = [];
  const {session,hud,engine,toasts} = createHeadlessSession({dom,save,callbacks:{
    onMissionStart: ({missionId,save:next}) => (save=recordStoryStart(next,missionId)),
    onMissionComplete: ({missionId,rewards}) => {
      paid.push(missionId);
      const result=applyMissionResult(save,{missionId,rewards});
      assert.ok(result.ok);
      return (save=recordStoryCompletion(result.save,missionId));
    },
    onExit:()=>exits.push('menu'),
  }});
  let modal = 0;
  hud.showComplete = () => { modal++; };
  const missionId='m1-02-the-room';
  assert.equal(session.start(missionId).missionId,missionId);
  const scene=engine.scene.getObjectByName('scene-studio');
  const children=[...engine.scene.children];
  const before=session.debugPosition;
  for(const step of missionSteps(missionId)) assert.ok(session.debugDispatch(step.event).ok,step.objectiveId);
  assert.equal(session.cinematicActive,false);
  assert.equal(modal,0);
  assert.deepEqual(paid,[missionId]);
  assert.equal(session.debugDispatch('session-saved').ok,false,'repeat event cannot repay');
  session.debugTick(0);
  assert.equal(session.missionId,null,'control returns to free roam on the next frame');
  assert.equal(session.sceneName,'studio');
  assert.equal(session.cinematicActive,false);
  assert.equal(modal,0);
  const after = session.debugPosition;
  // The HUD's location label changes from mission-specific to the physical
  // Studio 808 label; world coordinates and vehicle state must stay identical.
  const pose = ({x,z,heading,mode,vehicle,venue}) => ({x,z,heading,mode,vehicle,venue});
  assert.deepEqual(pose(after),pose(before));
  assert.ok(children.every(node=>engine.scene.children.includes(node)),'same mounted scene objects');
  if(scene) assert.equal(engine.scene.getObjectByName('scene-studio'),scene);
  assert.deepEqual(exits,[]);
  assert.ok(save.progress.missionsCompleted.includes(missionId));
  assert.match(toasts.join(' '),/Mission passed: The Room/);
  assert.match(toasts.join(' '),/Play It for the City/);
  const xp=save.profile.xp;
  const selected = session.phoneAction('continueStory');
  assert.equal(selected.pending,'world-travel');
  assert.equal(session.missionId,null,'selection is a destination, not a level load');
  assert.equal(session.sceneName,'studio');
  assert.deepEqual(pose(session.debugPosition),pose(after));
  // Exercise the actual studio door threshold, not another mission load.
  session.debugTeleport(0,5.7,0);
  session.debugTick(0);
  assert.equal(session.sceneName,'district');
  const street = pose(session.debugPosition);
  const streetNodes = [...engine.scene.children];
  session.debugTick(0);
  assert.equal(session.missionId,'m1-03-play-it-for-the-city');
  assert.deepEqual(pose(session.debugPosition),street);
  assert.ok(streetNodes.every(node=>engine.scene.children.includes(node)),
    'starting the next mission does not rebuild the street');
  assert.equal(session.cinematicActive,false);
  assert.equal(save.profile.xp,xp);
  assert.deepEqual(paid,[missionId]);
  session.destroy();
});

test('world mission routing follows authored road and door connections', () => {
  assert.deepEqual(worldMissionRoute('scene-district','scene-district'),{kind:'local'});
  assert.deepEqual(worldMissionRoute('scene-district','scene-studio'),{kind:'entrance',venue:'studio-808'});
  assert.deepEqual(worldMissionRoute('scene-district','scene-venue-neon-room'),{kind:'entrance',venue:'neon-room'});
  assert.deepEqual(worldMissionRoute('scene-studio','scene-district'),{kind:'exit'});
  assert.deepEqual(worldMissionRoute('scene-family-home','scene-venue-neon-room'),{kind:'exit'});
  assert.equal(worldMissionRoute('scene-neighborhood','scene-studio').link,'chester-i77');
  assert.equal(worldMissionRoute('scene-corridor','scene-studio').destination,'meridian');
  assert.equal(worldMissionRoute('scene-apartments','scene-studio').link,'apartments-meridian');
  assert.equal(worldMissionRoute('scene-airport','scene-district').link,'airport-meridian');
  assert.equal(worldMissionRoute('scene-district','scene-airport').link,'meridian-airport');
});
