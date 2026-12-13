import assert from 'node:assert/strict';
import test from 'node:test';
import { createCinematicPlayer } from '../src/world/game/cinematics.js';
import { createTimeline, frameShotFromPose, updateShot } from '../src/world/ui/cinematic-timeline.js';
import { parsePasted, previewSequenceFrom, timelineToSequence } from '../src/world/ui/cinematic-authoring.js';
import { createCinematicReviewSource, startReviewTake, webpVideoFrame } from '../src/world/ui/cinematic-review-take.js';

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

const sampleWebP = 'UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoQABAAAgA0JaACdLoB+AADsAD+72SX/u837eb9vN/w0f/PTNeYP6aAAAA=';
function fixture({ mime = 'image/webp', frame = sampleWebP } = {}) {
  let consume = null, warnings = null;
  const timers = new Map();
  const source = {
    canvas: { width: 16, height: 16, toDataURL(type) {
      assert.equal(type, 'image/webp');
      return `data:${mime};base64,${frame}`;
    } },
    subscribe(fn, reject) { consume = fn; warnings = reject; return () => { consume = null; }; },
  };
  const options = {
    schedule(fn) { const key = Symbol(); timers.set(key, fn); return key; },
    unschedule(key) { timers.delete(key); },
  };
  return { source, options, timers, draw() { consume?.(); }, warning(reason) { warnings?.(reason); }, isActive() { return !!consume; } };
}

test('CPU-encoded VP8 frames package into WebM and release the real frame subscription', async () => {
  const f = fixture();
  const take = startReviewTake(f.source, f.options);
  assert.equal(take.ok, true);
  f.draw(); f.draw();
  take.finish();
  const result = await take.done;
  assert.equal(result.ok, true);
  assert.equal(result.blob.type, 'video/webm');
  assert.equal(result.frames, 2);
  const header = new Uint8Array(await result.blob.arrayBuffer()).slice(0, 4);
  assert.deepEqual([...header], [0x1a, 0x45, 0xdf, 0xa3]);
  assert.equal(f.isActive(), false);
  assert.equal(f.timers.size, 0);
});

test('empty/single frame, invalid WebP, PNG fallback, timeouts, and cancellation are not videos', async () => {
  for (const [f, tries, diagnostic] of [
    [fixture(), 0, /0 real frames/],
    [fixture(), 1, /1 real frames/],
    [fixture({ frame:'AAAA' }), 2, /valid VP8/],
    [fixture({ mime:'image/png' }), 2, /lossy WebP/],
  ]) {
    const take = startReviewTake(f.source, f.options);
    for (let i = 0; i < tries; i++) f.draw();
    take.finish();
    const result = await take.done;
    assert.equal(result.ok, false);
    assert.match(result.reason, diagnostic);
    assert.equal(result.blob, undefined);
    assert.equal(f.isActive(), false);
  }
  const f = fixture();
  const take = startReviewTake(f.source, f.options);
  f.timers.values().next().value();
  assert.match((await take.done).reason, /did not finish/);
  assert.equal(f.isActive(), false);
  const cancelled = fixture();
  const abort = startReviewTake(cancelled.source, cancelled.options);
  abort.cancel();
  assert.match((await abort.done).reason, /cancelled/);
});

test('WebP extraction obeys RIFF length and validates actual VP8 keyframe data', () => {
  const good = Uint8Array.from(Buffer.from(sampleWebP,'base64'));
  assert.ok(webpVideoFrame(good)?.length > 10);
  assert.equal(webpVideoFrame(good.slice(0,-2)), null);
  good[8] = 0;
  assert.equal(webpVideoFrame(good), null);
});

test('review source copies each existing rendered frame within a fixed raster budget', () => {
  const draws = [];
  let samples = 0, listener = null;
  const canvas = { getContext() { return { drawImage: (...args) => draws.push(args) }; } };
  const sourceFrame = { width: 1920, height: 1080 };
  const engine = { renderer: { domElement: sourceFrame }, observeRenderedFrames(fn) {
    listener = fn;
    return () => { listener = null; };
  } };
  const source = createCinematicReviewSource(engine, { createElement: () => canvas });
  const stop = source.subscribe(() => samples++);
  assert.equal(source.canvas, canvas);
  assert.equal(canvas.width, 640);
  assert.equal(canvas.height, 360);
  assert.equal(draws.length, 0);
  listener(sourceFrame);
  listener(sourceFrame);
  assert.deepEqual(draws, [
    [sourceFrame, 0, 0, 640, 360],
    [sourceFrame, 0, 0, 640, 360],
  ]);
  assert.equal(samples, 2);
  stop();
  assert.equal(listener, null);
});

test('offline review sampling ignores a slow wall clock without changing normal preview timing', (t) => {
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  const sequence = { id:'test', shots:[{duration:0.9}] };
  const manual = createCinematicPlayer();
  const preview = createCinematicPlayer();
  manual.play(sequence);
  preview.play(sequence);
  now = 1350;
  preview.update(0.1);
  assert.equal(preview.active, false);
  manual.update(0.1, {fixedClock:true});
  assert.equal(manual.active, true);
  assert.ok(manual.progress < 0.2);
  for (let i = 0; i < 8; i++) {
    now += 1250;
    manual.update(0.1, {fixedClock:true});
  }
  assert.equal(manual.active, false);
});
