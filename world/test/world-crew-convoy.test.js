import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beginCrewConvoy, crewConvoyCue, CREW_CONVOY_ROUTES, CREW_CONVOY_SCENE,
  readCrewConvoy, recordCrewConvoy, stepCrewConvoy,
} from '../src/world/story/crew-convoy.js';
import { DARK_DAYS_UNDERTOW_SPAN } from '../src/world/story/dark-days-drive.js';

const frame = (x, z, overrides = {}) => ({
  sceneId: CREW_CONVOY_SCENE, mode: 'vehicle', dt: .2,
  position: { x, z }, speed: 22, ...overrides,
});

function fullRoute(id, boost = false) {
  let run = beginCrewConvoy(id);
  const events = [];
  const gates = CREW_CONVOY_ROUTES[id].gates;
  let x = gates[0].x;
  let z = gates[0].z - 4;
  run = stepCrewConvoy(run, frame(x, z));
  for (const gate of gates) {
    const xEnd = gate.x;
    const zEnd = gate.z + .5;
    const count = Math.ceil(Math.hypot(xEnd - x, zEnd - z) / 4);
    for (let i = 1; i <= count; i++) {
      run = stepCrewConvoy(run, frame(x + (xEnd - x) * i / count, z + (zEnd - z) * i / count,
        { boost: (boost === 'late' ? i === count : boost) && gate.showcase }));
      if (run.event) events.push(run.event);
    }
    assert.notEqual(run.status, 'failed');
    x = xEnd;
    z = zEnd;
  }
  return { run, events };
}

test('both live corridor routes finish in sequence with the named race crew', () => {
  assert.equal(beginCrewConvoy('__proto__'), null);
  assert.equal(beginCrewConvoy('constructor'), null);
  for (const spec of Object.values(CREW_CONVOY_ROUTES)) {
    const { run, events } = fullRoute(spec.id, true);
    assert.equal(run.status, 'complete');
    assert.equal(run.next, spec.gates.length);
    assert.equal(events.length, spec.gates.length);
    assert.deepEqual([...new Set(events.map((event) => event.speaker))].sort(), ['Dante', 'Ray', 'Tariq']);
    assert.equal(run.elapsed > 0 && run.elapsed < spec.seconds, true);
    assert.equal(events.filter((event) => event.type === 'highlight').length, 1);
    assert.equal(crewConvoyCue(run), null);
    assert.equal(stepCrewConvoy(run), run);
  }
});

test('The Undertow keeps its gate and tunnel exits on the authored Dark Days lane', () => {
  const gates = CREW_CONVOY_ROUTES.undertow.gates;
  const { x, fromZ, toZ } = DARK_DAYS_UNDERTOW_SPAN;
  assert.ok(gates.some((gate) => gate.x === x && gate.z === fromZ));
  assert.ok(gates.some((gate) => gate.x === x && gate.z === toZ));
  assert.ok(gates.every((gate, i) => i === 0 || gate.z > gates[i - 1].z));
});

test('missed gates, wrong direction and position jumps cannot earn race progress', () => {
  let run = beginCrewConvoy('i77-north');
  const point = crewConvoyCue(run);
  run = stepCrewConvoy(run, frame(point.x, point.z + 1));
  run = stepCrewConvoy(run, frame(point.x, point.z - 1));
  assert.equal(run.status, 'approach');
  run = stepCrewConvoy(run, frame(point.x, point.z + 1));
  assert.equal(run.status, 'running');
  const jump = stepCrewConvoy(run, frame(point.x, point.z + 28));
  assert.equal(jump.reason, 'position-gap');
  assert.equal(stepCrewConvoy(run, frame(point.x, point.z + 2, { mode: 'foot' })).reason, 'left-course');
  assert.equal(stepCrewConvoy(run, frame(point.x, point.z + 2, { sceneId: 'scene-district' })).reason, 'left-course');
  const next = crewConvoyCue(run);
  assert.equal(next.checkpoint, 2);
  for (let z = point.z + 2; z < next.z + 20; z += 2) run = stepCrewConvoy(run, frame(0, z));
  assert.equal(run.reason, 'missed-marker');
});

test('a stopped car can time out after the rally marker but not before it', () => {
  let run = beginCrewConvoy('i77-north');
  const point = crewConvoyCue(run);
  const at = frame(point.x, point.z - 1, { speed: 0, dt: 5 });
  for (let i = 0; i < 450; i++) run = stepCrewConvoy(run, at);
  assert.equal(run.status, 'approach');
  const stopped = frame(point.x, point.z, { speed: 0, dt: 5 });
  run = stepCrewConvoy(run, stopped);
  run = stepCrewConvoy(run, stopped);
  assert.equal(run.elapsed, .25);
  for (let i = 0; i < 450; i++) run = stepCrewConvoy(run, stopped);
  assert.equal(run.reason, 'timeout');
});

test('personal bests persist safely without a career payout and replays do not erase a highlight', () => {
  const plain = fullRoute('i77-north').run;
  const highlight = fullRoute('i77-north', true).run;
  assert.equal(plain.showcase, false);
  assert.equal(fullRoute('i77-north', 'late').run.showcase, false, 'boost at the gate after passing is too late');
  assert.equal(highlight.showcase, true);
  const save = { profile: { id: 'jordan', cash: 200 }, world: { music: { rep: 7 } } };
  assert.equal(recordCrewConvoy(save, beginCrewConvoy('i77-north')).ok, false);
  const first = recordCrewConvoy(save, plain);
  assert.ok(first.ok && first.improved);
  assert.equal(first.save.profile, save.profile);
  assert.equal(first.save.world.music, save.world.music);
  const second = recordCrewConvoy(first.save, highlight);
  assert.equal(second.improved, false);
  assert.equal(readCrewConvoy(JSON.parse(JSON.stringify(second.save))).best['i77-north'].highlight, true);
  assert.equal(recordCrewConvoy(second.save, plain).save, second.save);
  assert.deepEqual(readCrewConvoy({ world: { crewConvoy: { best: {
    'i77-north': { timeMs: -1, highlight: true }, undertow: { timeMs: 0 }, extra: { timeMs: 40 },
  } } } }).best, {});
});
