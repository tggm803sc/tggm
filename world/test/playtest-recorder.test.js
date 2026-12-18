import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlaytestRecorder, controllerPlaytestActions, PLAYTEST_LIMITS } from '../src/world/game/playtest-recorder.js';

function fixture() {
  let time = 0;
  const recorder = createPlaytestRecorder({ now: () => time, date: () => '2026-12-18T08:30:00.000Z',
    id: () => '56d88cf1-559b-4b11-9bed-dd4cbdc5bc33' });
  const advance = ms => { time += ms; };
  const key = (code, down, extra = {}) => recorder.key({ code, ...extra }, down, 'foot');
  return { recorder, advance, key };
}

test('explicit recording emits bounded semantic actions and sampled FPS only', () => {
  const { recorder, advance, key } = fixture();
  key('KeyW', true);
  assert.equal(recorder.envelope(), null);
  recorder.start({ profile: 'mobile-low', scene: 'scene-family-home', build: '654650d', width: 390, height: 844 });
  key('KeyQ', true);
  key('KeyA', true, { target: { closest: () => true } });
  key('KeyB', true, { ctrlKey:true });
  key('KeyW', true);
  key('ArrowUp', true);
  key('KeyW', false);
  key('ArrowUp', false);
  recorder.sample(62, () => 123456);
  advance(250);
  recorder.sample(259);
  advance(1000);
  recorder.sample(40);
  recorder.pad(['interact', 'user@example.test']);
  recorder.pad(['interact']);
  recorder.stop();
  recorder.feedback('Camera stutter', 'Opening step near the living room.');
  const { report, signature, schema } = recorder.envelope();
  assert.equal(schema, 'tgg.beta.report.v1');
  assert.equal(signature, null);
  assert.deepEqual(report.inputs, [
    { tMs: 0, action:'move-forward', phase:'start' },
    { tMs: 0, action:'move-forward', phase:'end' },
    { tMs: 1250, action:'interact', phase:'start' },
    { tMs: 1250, action:'interact', phase:'end' },
  ]);
  assert.deepEqual(report.metrics, { fps: 51, minFps: 40, heapBytes: 123456, durationMs: 1250 });
  assert.deepEqual(report.device, { profile: 'mobile-low', width:390, height:844, input:'mixed' });
});

test('limits time, trace cardinality, attachment count, bytes, and optional fields', () => {
  const { recorder, advance, key } = fixture();
  recorder.start({ scene: 'https://user.example/credential', build: 'a path', width: -9 });
  for (let i = 0; i < PLAYTEST_LIMITS.events; i++) { key('KeyW', true); key('KeyW', false); }
  assert.equal(recorder.eventCount, PLAYTEST_LIMITS.events);
  assert.equal(recorder.screenshot({mime:'image/png',data:'<html/>'}), false);
  assert.equal(recorder.screenshot({mime:'image/svg+xml',data:'aAa='}), false);
  assert.equal(recorder.screenshot({mime:'image/png',data:'AAAA'.repeat(PLAYTEST_LIMITS.imageBytes)}), false);
  assert.equal(recorder.screenshot({mime:'image/png',data:'aAa='}), true);
  assert.equal(recorder.screenshot({mime:'image/jpeg',data:'aAa='}), true);
  assert.equal(recorder.screenshot({mime:'image/jpeg',data:'aAa='}), false);
  assert.equal(recorder.voice({mime:'audio/webm',data:'aAa='}), true);
  advance(PLAYTEST_LIMITS.durationMs + 2000);
  assert.equal(recorder.active, false);
  recorder.feedback('x'.repeat(250), 'z'.repeat(3000));
  const { report } = recorder.envelope();
  assert.equal(report.scene, 'unknown');
  assert.equal(report.build, 'dev');
  assert.equal(report.device.width, 0);
  assert.deepEqual(report.metrics, { fps:null, minFps:null, heapBytes:null, durationMs:PLAYTEST_LIMITS.durationMs });
  assert.equal(report.title.length, PLAYTEST_LIMITS.title);
  assert.equal(report.notes.length, PLAYTEST_LIMITS.notes);
  assert.equal(report.audio.mime, 'audio/webm');
  assert.equal(report.screenshots.length, 2);
  recorder.discard();
  assert.equal(recorder.envelope(), null);
  assert.equal(recorder.audio, null);
  assert.equal(recorder.screenshotCount, 0);
});

test('controller reports only normalized gameplay actions, not pad identity or raw axes', () => {
  const input = { x:.83, y:.19, lookX:-.14, accelerate:.85, brake:.05, act: true };
  const pad = { id:'Sensitive hardware ID', buttons: [{}, {}, { pressed:true }] };
  assert.deepEqual(controllerPlaytestActions(input, pad, 'vehicle'),
    ['steer-right', 'move-forward', 'horn']);
  assert.deepEqual(controllerPlaytestActions(input, pad, 'foot'),
    ['move-right', 'move-forward', 'interact']);
  assert.deepEqual(controllerPlaytestActions(null, pad, 'foot'), []);
});
