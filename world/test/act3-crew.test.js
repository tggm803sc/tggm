import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT3_CREW_CURBS, readAct3Crew, act3CrewView, act3CrewCypherSupport, applyAct3CrewAction } from '../src/world/act3-crew.js';
import { act2CypherCues, createAct2Cypher, tapAct2Cypher, endAct2CypherBars, answerAct2Cypher } from '../src/act2-radio-state.js';
import { readStudioSessions, saveStudioSession } from '../src/world/studio-sessions.js';

const base = () => ({ profile: { name: 'Jordan', cash: 427 }, world: { day: 3, unrelated: { keep: true } } });
const recruit = (save, role) => applyAct3CrewAction(save, { kind: 'hire', role }).save;
const ctx = id => ({ scene: ACT3_CREW_CURBS[id].sceneId, player: ACT3_CREW_CURBS[id].player, mode: 'foot' });
const send = (save, kind, payload, scope) => applyAct3CrewAction(save, { kind, ...payload }, scope);

test('career crew has three distinct roles, no duplicate or fabricated roster entries, and retained unrelated state', () => {
  const original = base();
  let save = original;
  for (const role of ['security', 'hype', 'producer']) save = recruit(save, role);
  assert.deepEqual(readAct3Crew(save).roster, ['producer', 'hype', 'security']);
  assert.equal(send(save, 'hire', { role: 'hype' }).ok, false);
  assert.equal(send(save, 'hire', { role: 'local-peer-identity' }).ok, false);
  assert.equal(save.profile, original.profile);
  assert.equal(save.world.unrelated, original.world.unrelated);
  assert.deepEqual(readAct3Crew(JSON.parse(JSON.stringify(save))).roster, ['producer', 'hype', 'security']);
  assert.deepEqual(readAct3Crew({ world: { act3Crew: { version: 1, roster: ['bad', 'producer', 'producer'] } } }).roster, ['producer']);
  assert.deepEqual(readAct3Crew(original).roster, []);
});

test('coach uses authored curbs, persists a seated manifest, rejects duplicate legs, and returns the parked car', () => {
  const original = recruit(recruit(base(), 'producer'), 'security');
  const car = { id: 'coupe', x: -117, z: -113, heading: 1.2 };
  const start = { ...ctx('charlotte'), position: { ...ACT3_CREW_CURBS.charlotte, vehicle: car } };
  assert.equal(act3CrewView(original, start).routes.find(row => row.id === 'uptown-clt').canBoard, true);
  assert.equal(send(original, 'board', { route: 'clt-808' }, start).ok, false);
  assert.equal(send(original, 'board', { route: 'uptown-clt' }, { ...start, busy: true }).ok, false);
  assert.equal(send(original, 'board', { route: 'uptown-clt' }, { ...start, player: { x: 0, z: 0 } }).ok, false);
  assert.equal(send({ ...original, world: { ...original.world, tour: { stage: 'clt-pickup' } } }, 'board', { route: 'uptown-clt' }, start).ok, false);
  const boarded = send(original, 'board', { route: 'uptown-clt' }, start);
  const restored = JSON.parse(JSON.stringify(boarded.save));
  assert.deepEqual(readAct3Crew(restored).ride.riders, ['producer', 'security']);
  assert.equal(send(restored, 'release', { role: 'security' }).ok, false);
  const connector = send(restored, 'advance', { route: 'uptown-clt', stop: 0 }, start);
  assert.equal(connector.position, undefined);
  assert.equal(send(connector.save, 'advance', { route: 'uptown-clt', stop: 0 }, start).ok, false);
  const arrived = send(connector.save, 'advance', { route: 'uptown-clt', stop: 1 }, start);
  assert.deepEqual(arrived.position, ACT3_CREW_CURBS.clt);
  assert.equal(act3CrewView(arrived.save, ctx('clt')).arrived, true);
  const exit = send(arrived.save, 'leave');
  const back = send(exit.save, 'board', { route: 'clt-808' }, ctx('clt'));
  const leg = send(back.save, 'advance', { route: 'clt-808', stop: 0 }, ctx('clt'));
  const home = send(leg.save, 'advance', { route: 'clt-808', stop: 1 }, ctx('clt'));
  assert.deepEqual(home.position, { ...ACT3_CREW_CURBS.charlotte, vehicle: car });
  assert.equal(home.save.profile.cash, original.profile.cash);
});

test('crew assists actual cypher timing without awarding points for ignored mistakes', () => {
  const support = act3CrewCypherSupport(recruit(recruit(base(), 'hype'), 'security'));
  const old = createAct2Cypher('charlotte', 258);
  const team = createAct2Cypher('charlotte', 258, support);
  const [cue] = act2CypherCues(team);
  assert.equal(tapAct2Cypher(old, cue.token, cue.at - 260).mistakes, 1);
  assert.equal(tapAct2Cypher(team, cue.token, cue.at - 260).hits[0], 3);
  const guarded = tapAct2Cypher(team, cue.token, 0);
  assert.equal(guarded.shieldSpent, true);
  assert.equal(guarded.mistakes, 0);
  assert.deepEqual(guarded.hits, {});
  assert.equal(tapAct2Cypher(guarded, cue.token, 258).mistakes, 1);
  const answered = answerAct2Cypher(endAct2CypherBars(guarded, 9999), 0);
  assert.equal(answered.parts[0].timing, 0);
  assert.equal(answered.shieldSpent, false);
});

test('studio mission reviews a nonempty Studio 808 take once, preserving real saved record and rejecting forged quality', () => {
  const save = recruit(base(), 'producer');
  const record = { id: 'session-crew-one', recorded: true, durationSeconds: 8, crewQuality: 100 };
  assert.equal(send(save, 'studio', {}, { atStudio: false }).ok, false);
  const started = send(save, 'studio', {}, { atStudio: true }).save;
  const remote = saveStudioSession(started, record);
  assert.equal(remote.session.crewQuality, undefined);
  assert.equal(readAct3Crew(remote.save).studio.ready, true);
  const empty = saveStudioSession(started, { ...record, durationSeconds: 0 }, { crewAtStudio: true });
  assert.equal(empty.crewQualityBonus, 0);
  const reviewed = saveStudioSession(started, record, { crewAtStudio: true });
  assert.equal(reviewed.session.crewQuality, 82);
  assert.equal(reviewed.crewQualityBonus, 12);
  assert.equal(readAct3Crew(reviewed.save).studio.ready, false);
  assert.equal(readStudioSessions(JSON.parse(JSON.stringify(reviewed.save)))[0].crewQuality, 82);
  const again = send(reviewed.save, 'studio', {}, { atStudio: true }).save;
  const replay = saveStudioSession(again, record, { crewAtStudio: true });
  assert.equal(replay.crewQualityBonus, 0);
  assert.equal(replay.session.crewQuality, 82);
  assert.equal(readAct3Crew(replay.save).studio.ready, true);
  assert.equal(replay.save.profile.cash, save.profile.cash);
});
