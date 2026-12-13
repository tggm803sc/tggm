import assert from 'node:assert/strict';
import test from 'node:test';
import { createTimeline, frameShotFromPose, updateShot } from '../src/world/ui/cinematic-timeline.js';
import { parsePasted, previewSequenceFrom, timelineToSequence } from '../src/world/ui/cinematic-authoring.js';
import { createCinematicReviewSource, startReviewTake } from '../src/world/ui/cinematic-review-take.js';

test('live frame preserves dialogue, cancels the old move, and reaches preview and source export', () => {
  const timeline = createTimeline({ shots: [
    {title:'Opening',hold:800,story:{relative:'top',cameraEnd:{pos:[1,4,2]},line:{speaker:'Maya'},cue:{key:'A'}}},
    {title:'Second angle'},
  ]});
  const pose = { pos:[15,2.5,-8], target:[17,1.4,-7], fov:52 };
  const framed = frameShotFromPose(timeline, 0, pose);
  assert.ok(framed);
  assert.equal(framed.shots[1], timeline.shots[1]);
  assert.deepEqual(framed.shots[0].story, { ...pose, line:{speaker:'Maya'}, cue:{key:'A'} });
  assert.notEqual(framed.shots[0].story.pos, pose.pos);
  assert.ok(timeline.shots[0].story.cameraEnd);
  assert.deepEqual(previewSequenceFrom(framed).shots[0].camera, pose);
  const changed = updateShot(framed,0,{title:'A new title'});
  assert.deepEqual(timelineToSequence(changed).shots[0].camera,pose);
  assert.deepEqual(parsePasted(JSON.stringify(changed)).timeline.shots[0].story, changed.shots[0].story);
  assert.equal(frameShotFromPose(timeline, 0, {...pose,target:[...pose.pos]}), null);
  assert.equal(frameShotFromPose(timeline, 1, {...pose,fov:NaN}), null);
});

function setup(kinds = ['video']) {
  let stopped = 0, fps, stoppedRecording = 0;
  const timers = new Map();
  const canvas = { captureStream(value) {
    fps = value;
    return { getTracks: () => kinds.map((kind) => ({kind, stop() { stopped++; }})) };
  } };
  class MockRecorder {
    static isTypeSupported(type) { return type === 'video/webm'; }
    constructor(stream, {mimeType}) { this.mimeType = mimeType; this.state = 'inactive'; this.events = new Map(); }
    addEventListener(name, fn) { this.events.set(name, fn); }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive'; stoppedRecording++;
      this.events.get('dataavailable')({data:new Blob(['sample bytes'],{type:this.mimeType})});
      this.events.get('stop')();
    }
  }
  const options = {
    Recorder: MockRecorder,
    schedule(fn, wait) { const key = Symbol(); timers.set(key, {fn,wait}); return key; },
    unschedule(key) { timers.delete(key); },
  };
  return {
    canvas,options,timers,
    values: () => ({ stopped, fps, stoppedRecording }),
  };
}

test('a short take uses only the canvas, saves a local blob, and releases its track', async () => {
  const fixture = setup();
  const take = startReviewTake(fixture.canvas, fixture.options);
  assert.equal(take.ok, true);
  take.finish();
  const result = await take.done;
  assert.equal(result.ok, true);
  assert.equal(result.blob.type, 'video/webm');
  assert.equal(result.blob.size, 12);
  assert.deepEqual(fixture.values(), { stopped: 1, fps: 24, stoppedRecording: 1 });
  assert.equal(fixture.timers.size, 0);
});

test('unsupported audio-bearing sources are refused and all tracks are released', () => {
  const fixture = setup(['video','audio']);
  assert.equal(startReviewTake(fixture.canvas, fixture.options).ok, false);
  assert.equal(fixture.values().stopped, 2);
  assert.equal(fixture.values().stoppedRecording, 0);
});

test('failed preview cancels the take, clears its deadline, and never exposes a partial blob', async () => {
  const fixture = setup();
  const take = startReviewTake(fixture.canvas, fixture.options);
  take.cancel('No playable timeline.');
  assert.deepEqual(await take.done, {ok:false,reason:'No playable timeline.'});
  assert.equal(fixture.values().stopped, 1);
  assert.equal(fixture.timers.size, 0);
});

test('review source taps real rendered frames, throttles, scales, and unsubscribes', () => {
  const draws = [];
  const canvas = { captureStream() {}, getContext() { return { drawImage: (...args) => draws.push(args) }; } };
  let listener = null;
  const sourceFrame = { width: 1920, height: 1080 };
  const engine = { renderer: { domElement: sourceFrame }, observeRenderedFrames(fn) {
    listener = fn;
    return () => { listener = null; };
  } };
  const source = createCinematicReviewSource(engine, { createElement: () => canvas });
  assert.equal(source.canvas, canvas);
  assert.ok(canvas.width <= 854 && canvas.height <= 480);
  assert.equal(draws.length, 0);
  listener(sourceFrame, 0);
  listener(sourceFrame, 24);
  listener(sourceFrame, 90);
  assert.deepEqual(draws, [
    [sourceFrame, 0, 0, canvas.width, canvas.height],
    [sourceFrame, 0, 0, canvas.width, canvas.height],
  ]);
  source.release();
  assert.equal(listener, null);
});

test('unsupported MediaRecorder releases the frame tap instead of retaining a render observer', () => {
  let released = 0;
  const result = startReviewTake({ captureStream() {} }, { Recorder: null, onRelease: () => released++ });
  assert.equal(result.ok, false);
  assert.equal(released, 1);
});
