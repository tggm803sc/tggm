import assert from 'node:assert/strict';
import test from 'node:test';
import { createActiveFitDetector, createActiveFitMotion, MOTION_WIDTH, MOTION_HEIGHT } from '../src/world/game/active-fit-motion.js';

function image(...shapes) {
  const width = MOTION_WIDTH, height = MOTION_HEIGHT;
  const data = new Uint8ClampedArray(width*height*4).fill(12);
  for (const [x1,y1,x2,y2] of shapes) {
    for(let y=y1;y<y2;y++) for(let x=x1;x<x2;x++){
      const i=(y*width+x)*4;
      data[i]=data[i+1]=data[i+2]=215;
    }
  }
  return { width, height, data };
}
const neutral = [[42,11,56,63]];
const lowered = [[39,23,58,64]];
const armLeft = [14,19,36,33], armRight = [61,19,82,33];
const legLeft = [15,49,37,67], legRight = [60,49,82,67];
const torsoLeft = [16,34,37,46], torsoRight = [61,34,82,46];
function observe(exercise, frames) {
  const detector = createActiveFitDetector();
  let time = 0;
  const hits = [];
  for (const pose of [...Array(7).fill(neutral),...frames]) {
    const event = detector.ingest(image(...pose),time,exercise);
    if(event) hits.push(event.gesture);
    time += 140;
  }
  return hits;
}

test('centered contrast patterns estimate five exercise types and ignore stationary pixels', () => {
  assert.deepEqual(observe('squat',[lowered,lowered,neutral]),['squat']);
  const wide = [...neutral,armLeft,armRight,legLeft,legRight];
  assert.deepEqual(observe('jumping-jack',[wide,wide,neutral]),['jumping-jack']);
  const raised = [...neutral,armLeft];
  assert.deepEqual(observe('arm-raise',[raised,raised,neutral]),['arm-raise']);
  for (const [gesture,L,R] of [['jogging',legLeft,legRight],['shadowbox',torsoLeft,torsoRight]]) {
    assert.deepEqual(observe(gesture,[[...neutral,L],neutral,[...neutral,R],neutral,[...neutral,L]]),[gesture]);
  }
  assert.deepEqual(observe('squat',Array(12).fill(neutral)),[]);
  assert.deepEqual(observe('jumping-jack',[raised,raised,neutral]),[]);
});

class Track extends EventTarget {
  constructor() { super(); this.stops=0; }
  stop(){ this.stops++; }
}
const stream = track => ({ getTracks:()=>[track], getVideoTracks:()=>[track] });
const direct = {type:'click',isTrusted:true};
const harness = overrides => {
  const track = new Track(), doc = new EventTarget(), window = new EventTarget();
  doc.visibilityState = 'visible';
  let interval, sample, calls=0, closes=0;
  const statuses = [];
  const motion = createActiveFitMotion({
    document:doc,window,
    getCamera(options) { assert.equal(options.audio,false); assert.equal(options.video.frameRate.max,15); calls++; return stream(track); },
    makeSampler() { return {ready:Promise.resolve(),sample:()=>sample, close:()=>{closes++;}}; },
    startTimer(action,ms){ assert.ok(ms >= 120); interval=action; return 1; },
    stopTimer(){ interval=null; },
    onStatus: s => statuses.push(s),
    ...overrides,
  });
  return { motion, doc, window, track, statuses, get calls(){return calls;},get closes(){return closes;},
    set frame(value){sample=value;}, get tick(){return interval;},
  };
};
test('camera is re-entrant-safe, frame buffers are cleared, and hiding stops camera and timer', async () => {
  const h = harness();
  assert.equal(await h.motion.start(),false);
  assert.equal(await h.motion.start({type:'click',isTrusted:false}),false);
  assert.equal(h.calls,0);
  assert.equal(await h.motion.start(direct),true);
  assert.equal(await h.motion.start(direct),false);
  assert.equal(h.calls,1);
  const frame = image(...neutral);
  h.frame = frame;
  h.tick();
  assert.ok(frame.data.every(value => value === 0));
  h.doc.visibilityState = 'hidden';
  h.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.track.stops,1);
  assert.equal(h.closes,1);
  assert.equal(h.tick,null);
  assert.deepEqual(h.motion.getStatus(),{state:'off',reason:'hidden'});
  assert.equal(await h.motion.start(direct),false);
});
test('cancels stale permission requests and play promises, ending arriving tracks', async () => {
  const track = new Track();
  let resolveCamera;
  const h = harness({ getCamera: () => new Promise(ok=>{resolveCamera=ok;}) });
  const pending = h.motion.start(direct);
  h.window.dispatchEvent(new Event('pagehide'));
  resolveCamera(stream(track));
  assert.equal(await pending,false);
  assert.equal(track.stops,1);
  assert.equal(h.tick,undefined);
  let play, closes=0;
  const waiting = harness({makeSampler: () => ({
    ready: new Promise(ok=>{play=ok;}), close:()=>{closes++;},
  })});
  const startup = waiting.motion.start(direct);
  await Promise.resolve();
  waiting.motion.stop('route-exit');
  play();
  assert.equal(await startup,false);
  assert.equal(waiting.track.stops,1);
  assert.equal(closes,1);
});
test('normalizes permission errors and responds to ended, failed samples and explicit exit', async () => {
  const denied = harness({getCamera(){throw new DOMException('private reason','NotAllowedError');}});
  assert.equal(await denied.motion.start(direct),false);
  assert.deepEqual(denied.motion.getStatus(),{state:'off',reason:'permission-denied'});
  const ended = harness();
  await ended.motion.start(direct);
  ended.track.dispatchEvent(new Event('ended'));
  assert.deepEqual(ended.motion.getStatus(),{state:'off',reason:'camera-ended'});
  assert.equal(ended.track.stops,1);
  const failed = harness({makeSampler:()=>({sample(){throw new Error('unavailable');}})});
  await failed.motion.start(direct);
  failed.tick();
  assert.equal(failed.track.stops,1);
  assert.deepEqual(failed.motion.getStatus(),{state:'off',reason:'camera-error'});
  const quit = harness();
  await quit.motion.start(direct);
  quit.motion.stop('route-exit');
  assert.equal(quit.track.stops,1);
  assert.equal(quit.tick,null);
});
