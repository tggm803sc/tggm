/**
 * TGG World production regression suite.
 *
 * Covers the project document, the sixteen-stage pipeline and its gates, the
 * director departments, continuity, storyboards, the playable mission state
 * machine, vehicle handling, career creation and persistent saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createWorldProject, validateWorldProject, loadWorldProject, saveWorldProject, worldSummary } from '../src/world/schema.js';
import { bootstrapWorldProject } from '../src/world/bootstrap.js';
import {
  approveGate,
  departmentSnapshot,
  gateSummary,
  requestRevision,
  runReadyStages,
  runStage,
  seedFoundingPass,
  withdrawGate,
} from '../src/world/director.js';
import { pipelineProgress, stageStatus, STAGES, GATE_LABELS, generateStageContent } from '../src/world/pipeline.js';
import { DEPARTMENTS } from '../src/world/departments.js';
import { productionSnapshot } from '../src/world/production.js';
import { runContinuityChecks, runQualityReview } from '../src/world/continuity.js';
import { buildShotList, buildAnimatic, buildCameraPath, boardToScene } from '../src/world/storyboard.js';
import { runStructuralPlaytest } from '../src/world/playtest.js';
import {
  MISSION_EVENTS,
  createMissionRun,
  dispatchMissionEvent,
  missionSteps,
  objectiveList,
  objectiveProgress,
  restoreMissionRun,
  checkpointPayload,
} from '../src/world/mission-state.js';
import { createVehicleState, stepVehicle, VAN_SPEC, resolveObstacles, withinRadius } from '../src/world/driving.js';
import {
  createPlayerProfile,
  defaultAvatarConfig,
  levelForXp,
  resolveAvatarPalette,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';
import {
  applyMissionResult,
  addRelease,
  careerSummary,
  createCareerSave,
  loadSave,
  readSaveSlots,
  validateSave,
  writeSave,
} from '../src/world/save.js';
import { MISSIONS, missionById, CHAPTERS, SCENES } from '../src/world/data/story.js';
import { CHARACTERS, relationshipEdges } from '../src/world/data/cast.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const profileFixture = () =>
  createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Test Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 1000,
  });

test('TGG World project is a separate, valid document with build and content references', () => {
  const project = createWorldProject({ now: 10 });
  assert.equal(project.format, 'tgg-world-project');
  assert.equal(project.version, 1);
  assert.equal(project.title, 'TGG World');
  assert.equal(project.build.entry, 'world.html');
  assert.deepEqual(project.build.profiles, ['pc', 'mobile']);
  assert.equal(project.content.stageIds.length, 16);
  assert.equal(project.content.departmentIds.length, 14);
  assert.equal(project.content.characterIds.length, 20);
  assert.equal(validateWorldProject(project).ok, true);
  assert.equal(validateWorldProject({ format: 'nope' }).ok, false);
});

test('project persists and restores without altering the studio project format', () => {
  const storage = memoryStorage();
  const project = createWorldProject({ now: 20 });
  const saved = saveWorldProject(project, storage);
  assert.equal(saved.ok, true);
  const loaded = loadWorldProject(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.project.id, 'tgg-world');
});

test('projects saved with the original twelve cast ids still validate', () => {
  const storage = memoryStorage();
  const project = createWorldProject({ now: 21 });
  const originalIds = new Set([
    'maya-osei',
    'tariq-vaughn',
    'nia-bellamy',
    'harlan-voss',
    'lena-park',
    'rome-castellanos',
    'skye-adeyemi',
    'juno-reyes',
    'ade-okonkwo',
    'zara-kade',
    'deuce-hamilton',
    'marisol-vega',
  ]);
  project.content.characterIds = project.content.characterIds.filter((id) => originalIds.has(id));
  assert.equal(project.content.characterIds.length, 12);
  assert.equal(validateWorldProject(project).ok, true);
  assert.equal(saveWorldProject(project, storage).ok, true);
  assert.equal(loadWorldProject(storage).ok, true);
});

test('founding pass generates all sixteen deliverables and records every gate', () => {
  const project = createWorldProject({ now: 30 });
  const seeded = seedFoundingPass(project, { now: 31 });
  assert.equal(seeded.ok, true, seeded.message);
  const progress = pipelineProgress(project);
  assert.equal(progress.complete, 16);
  assert.equal(progress.percent, 100);
  assert.equal(progress.gates.approved, progress.gates.total);
  STAGES.forEach((stage) => {
    assert.equal(stageStatus(project, stage.id).status, 'complete', `${stage.id} should be complete`);
    assert.ok(project.production.artifacts[stage.id], `${stage.id} should have an artifact`);
  });
  assert.equal(project.production.bootstrap.stages, 16);
  assert.equal(validateWorldProject(project).ok, true);
  const summary = worldSummary(project);
  assert.equal(summary.stagesComplete, 16);
});

test('the directors are real departments with mandates, review criteria, gates and history', () => {
  const project = createWorldProject({ now: 40 });
  seedFoundingPass(project, { now: 41 });
  const departments = departmentSnapshot(project);
  assert.equal(departments.length, 14);
  departments.forEach((department) => {
    assert.ok(department.mandate.length > 20, `${department.id} mandate`);
    assert.ok(department.responsibilities.length >= 3, `${department.id} responsibilities`);
    assert.ok(department.inputs.length >= 2, `${department.id} inputs`);
    assert.ok(department.outputs.length >= 2, `${department.id} outputs`);
    assert.ok(department.reviewCriteria.length >= 2, `${department.id} review criteria`);
    assert.ok(Array.isArray(department.history));
  });
  const withHistory = departments.filter((department) => department.history.length > 0);
  assert.ok(withHistory.length >= 12, 'most departments should have production history after the founding pass');
  const gateIds = gateSummary(project).map((gate) => gate.id);
  Object.keys(GATE_LABELS).forEach((gateId) => {
    assert.ok(gateIds.includes(gateId), `${gateId} should be tracked`);
  });
});

test('a gate blocks dependent stages until a human approves it', () => {
  const project = createWorldProject({ now: 50 });
  assert.equal(stageStatus(project, 'concept').status, 'ready');
  assert.equal(stageStatus(project, 'world-bible').status, 'queued');

  assert.equal(runStage(project, 'concept', { now: 51 }).ok, true);
  assert.equal(project.production.gates.greenlight.approved, false);
  const blocked = stageStatus(project, 'world-bible');
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.gate, 'greenlight');
  assert.equal(runStage(project, 'world-bible', { now: 52 }).ok, false);

  assert.equal(approveGate(project, 'greenlight', { by: 'Test Producer', now: 53 }).ok, true);
  assert.equal(stageStatus(project, 'world-bible').status, 'ready');
  assert.equal(runStage(project, 'world-bible', { now: 54 }).ok, true);
  assert.equal(project.production.artifacts['world-bible'].content.districts.length, 8);
  assert.ok(project.production.artifacts['world-bible'].content.districts.some((district) => district.id === 'west-depot'));

  withdrawGate(project, 'greenlight', { now: 55 });
  assert.equal(stageStatus(project, 'storyline').status, 'blocked');
});

test('runReadyStages stops at the first open creative gate instead of bypassing it', () => {
  const project = createWorldProject({ now: 60 });
  const result = runReadyStages(project, { max: 6, now: 61 });
  assert.equal(result.ok, true);
  assert.equal(project.production.pipeline.concept.status, 'complete');
  assert.equal(project.production.pipeline['world-bible'].status, 'queued');
  assert.equal(result.results.length, 1);
  const waiting = runReadyStages(project, { max: 6, now: 62 });
  assert.equal(waiting.ok, false);
  assert.equal(waiting.gate, 'greenlight');
});

test('a revision regenerates the stage, reopens its gate and marks downstream stages stale', () => {
  const project = createWorldProject({ now: 70 });
  seedFoundingPass(project, { now: 71 });
  const before = project.production.artifacts.storyline.revision;
  const result = requestRevision(project, 'storyline', 'Make the turn sharper.', { now: 72 });
  assert.equal(result.ok, true, result.message);
  assert.equal(project.production.artifacts.storyline.revision, before + 1);
  assert.equal(project.production.gates['story-lock'].approved, false);
  assert.equal(project.production.pipeline['mission-structure'].stale, true);
  assert.match(project.production.artifacts.storyline.revisionNote, /sharper/);
  assert.equal(validateWorldProject(project).ok, true);
});

test('continuity and quality checks catch real cross-reference errors', () => {
  const clean = runContinuityChecks();
  assert.equal(clean.ok, true, clean.checks.filter((check) => check.status === 'fail').map((check) => check.detail).join('; '));
  assert.ok(clean.checks.length >= 9);
  assert.ok(clean.checks.every((check) => check.status !== 'fail'));
  const quality = runQualityReview();
  assert.equal(quality.ok, true);
  assert.ok(quality.criteria.some((criterion) => criterion.id === 'playable-coverage'));

  const airport = missionById('m1-01-deadline-gate-9');
  const studio = missionById('m1-02-the-room');
  assert.ok(airport.order < studio.order);
  assert.equal(airport.locationId, 'runway');
  assert.equal(studio.locationId, 'studio-row');
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch1-arrival').length, 4);
  assert.equal(CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0), MISSIONS.length);
});

test('every stage generator returns a structured deliverable deterministically', () => {
  const project = createWorldProject({ now: 80 });
  STAGES.forEach((stage) => {
    const first = generateStageContent(project, stage.id);
    const second = generateStageContent(project, stage.id);
    assert.equal(first.ok, true, `${stage.id}: ${first.message}`);
    assert.equal(typeof first.content, 'object');
    assert.equal(JSON.stringify(first.content), JSON.stringify(second.content), `${stage.id} must be deterministic`);
    assert.ok(first.summary.length > 3);
  });
  const screenplay = generateStageContent(project, 'screenplay').content;
  assert.ok(screenplay.text.includes('MERIDIAN INTERNATIONAL'));
  assert.ok(screenplay.text.includes('TARIQ VAUGHN'));
  assert.ok(screenplay.text.includes('MAYA OSEI'));
  const implementation = generateStageContent(project, 'mission-implementation').content;
  assert.ok(implementation.missions.length >= 2);
  assert.ok(implementation.triggers.some((trigger) => trigger.event === 'cargo-loaded'));
});

test('storyboards produce a shot list, camera path and an approvable implementation document', () => {
  const list = buildShotList();
  assert.equal(list.shots.length, 10);
  assert.ok(list.totalDuration > 30);
  assert.equal(list.shots[0].start, 0);
  assert.ok(list.shots[1].start > 0);

  const path = buildCameraPath('sc-air-01');
  assert.equal(path.ok, true);
  assert.equal(path.keyframes.length, 3);
  assert.equal(path.keyframes[0].framing, 'WIDE');
  assert.ok(path.keyframes.every((frame) => frame.position.length === 3 && Number.isFinite(frame.position[0])));

  const refused = boardToScene('sc-air-01', { approved: false });
  assert.equal(refused.ok, false);
  const approved = boardToScene('sc-air-01', { approved: true });
  assert.equal(approved.ok, true);
  assert.ok(approved.dialogueTiming.length >= 5);
  assert.equal(approved.choices[0].options.length, 3);
  assert.ok(approved.duration > 0);

  const animatic = buildAnimatic(SCENES.filter((scene) => scene.sceneId !== undefined || true));
  assert.ok(animatic.totalDuration > 0);
  assert.equal(animatic.sceneCount, SCENES.length);
});

test('the airport mission completes through its state machine with correct rewards', () => {
  const steps = missionSteps('m1-01-deadline-gate-9');
  assert.equal(steps.length, 6);
  assert.deepEqual(
    steps.map((step) => step.event),
    ['dialogue-complete', 'enter-vehicle', 'arrive-pickup', 'cargo-loaded', 'arrive-delivery', 'cargo-unloaded'],
  );
  const created = createMissionRun({ missionId: 'm1-01-deadline-gate-9', now: 100 });
  let run = created.run;
  assert.equal(objectiveProgress(run).percent, 0);
  assert.equal(objectiveList(run)[0].state, 'active');

  // Wrong events are rejected, not silently applied.
  const rejected = dispatchMissionEvent(run, { type: 'cargo-loaded' });
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason, /Expected/);

  run = dispatchMissionEvent(run, { type: 'choose', choiceId: 'call-maya' }).run;
  assert.equal(run.choiceId, 'call-maya');
  assert.equal(dispatchMissionEvent(run, { type: 'choose', choiceId: 'invalid-choice' }).ok, false);

  for (const step of steps) {
    const result = dispatchMissionEvent(run, { type: step.event, elapsed: 120, at: 200 });
    assert.equal(result.ok, true, `${step.objectiveId}: ${result.reason}`);
    run = result.run;
  }
  assert.equal(run.status, 'complete');
  assert.equal(run.completed.length, 6);
  assert.equal(run.rewardsGranted, true);
  assert.equal(run.rewards.withinPar, true);
  assert.equal(run.rewards.cash, 1200 + 250);
  assert.equal(run.rewards.reputation, 8);

  const checkpoint = checkpointPayload(run, { x: 1 });
  const restored = restoreMissionRun(checkpoint);
  assert.equal(restored.ok, true);
  assert.equal(restored.run.stepIndex, run.steps.length - 1);
  assert.equal(restored.run.completed.length, 6);
});

test('the Studio 808 mission has its own dispatchable objectives', () => {
  const steps = missionSteps('m1-02-the-room');
  assert.equal(steps.length, 5);
  assert.deepEqual(steps.map((step) => step.event), ['enter-studio', 'dialogue-complete', 'loop-built', 'loop-played', 'session-saved']);
  let run = createMissionRun({ missionId: 'm1-02-the-room', now: 300 }).run;
  for (const step of steps) {
    const result = dispatchMissionEvent(run, { type: step.event, elapsed: 60 });
    assert.equal(result.ok, true, result.reason);
    run = result.run;
  }
  assert.equal(run.status, 'complete');
  assert.equal(run.rewards.cash, 0);
  assert.equal(run.rewards.xp, 200);
});

test('structural playtest proves the mission is implementable and says what it cannot test', () => {
  const report = runStructuralPlaytest();
  assert.equal(report.ok, true, report.checks.filter((check) => check.status === 'fail').map((check) => check.detail).join('; '));
  assert.equal(report.mode, 'structural');
  assert.equal(report.humanPlaytest, false);
  assert.ok(report.limitation.includes('does not validate'));
  // Every playable mission is listed, including the beat-driven expansion.
  assert.equal(report.implementedMissions.length, 49);
  ['m7-01-the-room-answers', 'm7-02-first-take', 'm8-01-the-set-that-sticks', 'm8-02-the-credit', 'm9-01-the-headline', 'm9-02-the-executive-room', 'm1-01-deadline-gate-9', 'm1-02-the-room', 'm1-03-play-it-for-the-city', 'm1-04-first-drop', 'm2-01-crown-offer', 'm2-02-the-vault-set', 'm2-03-harborline-money', 'm2-04-flats-invite', 'm2-05-depot-session', 'm3-01-the-split', 'm3-02-live-at-the-current', 'm3-03-meridian-sound', 'm3-04-signature', 'm4-01-the-price-of-a-name', 'm4-02-the-better-version', 'm4-03-the-letter', 'm4-02-the-second-page', 'm4-05-the-four-folders', 'm4-06-the-thursday', 'm4-07-the-room-rate', 'm4-08-three-minutes', 'm4-09-the-block', 'm5-01-block-walk', 'm5-02-night-market'].forEach((id) => {
    assert.ok(report.implementedMissions.includes(id), `${id} is implemented`);
  });
});

test('production dashboard derives lane statuses, counts and honest blockers', () => {
  const project = createWorldProject({ now: 400 });
  seedFoundingPass(project, { now: 401 });
  const snapshot = productionSnapshot(project);
  assert.equal(snapshot.lanes.length, 10);
  assert.equal(
    snapshot.lanes.map((lane) => lane.id).join(','),
    'story,characters,environments,missions,gameplay,cinematics,audio,ai,testing,build',
  );
  assert.ok(snapshot.counts.verified > 10);
  assert.ok(snapshot.counts.blocked >= 3);
  assert.ok(snapshot.blockers.some((blocker) => /human playtest/i.test(blocker) || /Requires a person/i.test(blocker)));
  assert.ok(snapshot.readiness.score > 0 && snapshot.readiness.score < 100);
  const stageLinked = snapshot.tasks.filter((task) => task.stageId);
  assert.ok(stageLinked.length >= 15);
  stageLinked.forEach((task) => {
    const stage = project.production.pipeline[task.stageId];
    assert.ok(['verified', 'completed', 'active', 'queued', 'blocked'].includes(task.status));
    assert.ok(stage, `${task.id} should point at a real stage`);
  });
});

test('avatar creation validates appearance and applies background effects once', () => {
  const bad = validateAvatarConfig(defaultAvatarConfig({ name: '' }));
  assert.equal(bad.ok, false);
  const avatar = defaultAvatarConfig({ name: 'Nova', skin: 'mahogany', hair: 'locs', outfit: 'stage' });
  assert.equal(validateAvatarConfig(avatar).ok, true);
  const palette = resolveAvatarPalette(avatar);
  assert.equal(palette.skin.id, 'mahogany');
  assert.ok(palette.height > 1.4);

  const producer = createPlayerProfile({ avatar, backgroundId: 'graft', careerId: 'producer' });
  assert.equal(producer.ok, true);
  assert.equal(producer.profile.cash, 1100 + 250);
  assert.equal(producer.profile.energy, 85);
  assert.equal(producer.profile.reputation, 4 + 2);
  assert.equal(producer.profile.careerLabel, 'Music Producer');
  const prodigy = createPlayerProfile({ avatar, backgroundId: 'prodigy', careerId: 'producer' });
  assert.equal(prodigy.profile.skills.production, 5);
  assert.equal(createPlayerProfile({ avatar, backgroundId: 'graft', careerId: 'nope' }).ok, false);

  const level = levelForXp(760);
  assert.equal(level.level, 3);
  assert.equal(level.percent > 0, true);
});

test('career saves round-trip, reward once, record releases and survive a corrupt slot', () => {
  const storage = memoryStorage();
  const created = createCareerSave({ profile: profileFixture().profile, now: 500 });
  assert.equal(created.ok, true);
  const mission = missionById('m1-01-deadline-gate-9');
  const first = applyMissionResult(created.save, {
    missionId: mission.id,
    rewards: { ...mission.rewards, unlocks: mission.unlocks, districts: ['studio-row'] },
  });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.save.progress.missionsCompleted.length, 1);
  assert.ok(first.save.progress.missionsUnlocked.includes('m6-01-airport-freight'));
  assert.ok(!first.save.progress.missionsUnlocked.includes('m1-02-the-room'));
  assert.ok(first.save.progress.districtsUnlocked.includes('studio-row'));

  const replay = applyMissionResult(first.save, { missionId: mission.id, rewards: mission.rewards });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.save.profile.cash, first.save.profile.cash);
  assert.equal(replay.granted.cash, 0);

  assert.equal(writeSave(replay.save, storage).ok, true);
  const loaded = loadSave('slot-1', storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.save.progress.missionsCompleted[0], mission.id);
  assert.equal(validateSave(loaded.save).ok, true);

  const withRelease = addRelease(loaded.save, {
    title: 'Gate 9',
    bpm: 92,
    pattern: { kick: [true], bass: [true], chord: [true], melody: [true] },
  });
  assert.equal(withRelease.ok, true);
  assert.equal(withRelease.save.releases.length, 1);
  const summary = careerSummary(withRelease.save);
  assert.equal(summary.releases, 1);
  assert.ok(summary.reputation >= 8);

  storage.setItem('tgg-world:saves:v1', '{ not json');
  const broken = readSaveSlots(storage);
  assert.equal(broken.ok, false);
  assert.equal(broken.saves.length, 0);
});

test('cargo van handling accelerates, steers, brakes and cannot leave its speed range', () => {
  let van = createVehicleState({ x: 0, z: 0, heading: 0 });
  for (let i = 0; i < 120; i += 1) van = stepVehicle(van, { throttle: 1 }, 1 / 60);
  assert.ok(van.speed > 10, `speed was ${van.speed}`);
  assert.ok(van.z > 5, 'van should have travelled forward');
  const beforeHeading = van.heading;
  for (let i = 0; i < 60; i += 1) van = stepVehicle(van, { throttle: 0.5, steer: 1 }, 1 / 60);
  assert.ok(van.heading > beforeHeading, 'steering should change heading');
  for (let i = 0; i < 240; i += 1) van = stepVehicle(van, { brake: 1 }, 1 / 60);
  assert.ok(Math.abs(van.speed) < 0.001, `van should stop, speed ${van.speed}`);

  let fast = createVehicleState();
  for (let i = 0; i < 900; i += 1) fast = stepVehicle(fast, { throttle: 1 }, 1 / 60);
  assert.ok(fast.speed <= VAN_SPEC.maxSpeed + 0.001);

  const wall = [{ minX: -2, maxX: 2, minZ: 4, maxZ: 8 }];
  const blocked = resolveObstacles({ x: 0.5, z: 4.5, speed: 5 }, wall, 1.2);
  assert.ok(blocked.z < 4 || blocked.x > 2 || blocked.x < -2, 'van should be pushed out of the wall');
  assert.ok(blocked.speed < 5);
  assert.equal(withinRadius({ x: 0, z: 0 }, { x: 1, z: 1 }, 2), true);
  assert.equal(withinRadius({ x: 0, z: 0 }, { x: 5, z: 5 }, 2), false);
});

test('bootstrap creates then restores one project without regenerating it', () => {
  const storage = memoryStorage();
  const first = bootstrapWorldProject({ storage, now: 600 });
  assert.equal(first.ok, true, first.message);
  assert.equal(first.restored, false);
  assert.equal(first.project.production.bootstrap.stages, 16);
  const second = bootstrapWorldProject({ storage, now: 700 });
  assert.equal(second.ok, true);
  assert.equal(second.restored, true);
  assert.equal(second.project.production.bootstrap.at, first.project.production.bootstrap.at);
  assert.equal(Object.keys(second.project.production.artifacts).length, 16);
});

test('cast, scenes and storyboard data keep the opening cast and ordering intact', () => {
  assert.equal(CHARACTERS.length, 20);
  const ids = new Set(CHARACTERS.map((character) => character.id));
  assert.ok(ids.has('maya-osei'));
  assert.ok(ids.has('tariq-vaughn'));
  ['nadine-rowe', 'imani-rowe', 'dre-whitfield', 'keon-mercer', 'rae-sloane', 'otis-bram', 'dee-marchetti'].forEach((id) =>
    assert.ok(ids.has(id), `${id} has a cast record`)
  );
  const edges = relationshipEdges();
  assert.ok(edges.every((edge) => ids.has(edge.from) && ids.has(edge.to)), 'every relationship edge resolves');
  assert.ok(edges.some((edge) => edge.from === 'nadine-rowe' && edge.to === 'marisol-vega'));
  const openingScenes = SCENES.filter((scene) => scene.missionId === 'm1-01-deadline-gate-9');
  assert.equal(openingScenes.length, 5);
  openingScenes.forEach((scene) => {
    scene.dialogue.forEach((line) => {
      if (line.speakerId) assert.ok(ids.has(line.speakerId), `${line.id} speaker exists`);
    });
  });
  assert.ok(Object.keys(MISSION_EVENTS).length >= 11);
});
