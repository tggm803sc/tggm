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

function fixture() {
  let consume = null, closed = false;
  const timers = new Map();
  class Encoder {
    static async isConfigSupported(config) { return { supported: config.codec === 'vp8' }; }
    constructor(callbacks) { this.callbacks = callbacks; this.state = 'unconfigured'; this.encodeQueueSize = 0; }
    configure(config) { this.state = 'configured'; assert.equal(config.width, 640); }
    encode(frame, options) {
      this.callbacks.output({
        type: options.keyFrame ? 'key' : 'delta',
        timestamp: frame.timestamp, byteLength: 2,
        copyTo(buffer) { buffer.set([0x10, 0x42]); },
      });
    }
    async flush() {}
    close() { this.state = 'closed'; closed = true; }
  }
  class Frame {
    constructor(canvas, init) { this.timestamp = init.timestamp; assert.equal(canvas.width, 640); }
    close() {}
  }
  const source = {
    canvas: { width: 640, height: 360 },
    subscribe(fn) { consume = fn; return () => { consume = null; }; },
  };
  const options = {
    Encoder, Frame,
    schedule(fn) { const key = Symbol(); timers.set(key, fn); return key; },
    unschedule(key) { timers.delete(key); },
  };
  return { source, options, timers, draw(time) { consume?.(time); }, inspect() { return { active: !!consume, closed }; } };
}

test('confirmed VP8 frames package into a WebM and release the real frame subscription', async () => {
  const f = fixture();
  const take = await startReviewTake(f.source, f.options);
  assert.equal(take.ok, true);
  f.draw(110); f.draw(190);
  take.finish();
  const result = await take.done;
  assert.equal(result.ok, true);
  assert.equal(result.blob.type, 'video/webm');
  assert.equal(result.frames, 2);
  const header = new Uint8Array(await result.blob.arrayBuffer()).slice(0, 4);
  assert.deepEqual([...header], [0x1a, 0x45, 0xdf, 0xa3]);
  assert.deepEqual(f.inspect(), { active: false, closed: true });
  assert.equal(f.timers.size, 0);
});

test('zero/one-frame output and cancelled takes never claim to be videos', async () => {
  for (const draw of [false, true]) {
    const f = fixture();
    const take = await startReviewTake(f.source, f.options);
    if (draw) f.draw(100);
    take.finish();
    const result = await take.done;
    assert.equal(result.ok, false);
    assert.match(result.reason, new RegExp(draw ? '1 encoded' : '0 encoded'));
    assert.equal(result.blob, undefined);
  }
  const f = fixture();
  const take = await startReviewTake(f.source, f.options);
  take.cancel('No playable preview.');
  assert.match((await take.done).reason, /No playable preview/);
  assert.deepEqual(f.inspect(), { active: false, closed: true });
});

test('unsupported encoders never tap the game', async () => {
  const f = fixture();
  const result = await startReviewTake(f.source, { Encoder: null });
  assert.equal(result.ok, false);
  assert.equal(f.inspect().active, false);
});

test('review source taps real rendered frames, scales, throttles, and unsubscribes', () => {
  const draws = [], times = [];
  const canvas = { getContext() { return { drawImage: (...args) => draws.push(args) }; } };
  let listener = null;
  const sourceFrame = { width: 1920, height: 1080 };
  const engine = { renderer: { domElement: sourceFrame }, observeRenderedFrames(fn) {
    listener = fn;
    return () => { listener = null; };
  } };
  const source = createCinematicReviewSource(engine, { createElement: () => canvas });
  const stop = source.subscribe((time) => times.push(time));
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
  assert.deepEqual(times, [0, 90]);
  stop();
  assert.equal(listener, null);
});