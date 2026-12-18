// Local motion estimates, not pose recognition, health metrics or body measurements.
// Dim/static scenes, poor contrast and loose framing are better served by manual controls.
export const MOTION_WIDTH = 96;
export const MOTION_HEIGHT = 72;
const SAMPLE_MS = 140;
const WARMUP_FRAMES = 5;
export const ACTIVE_FIT_GESTURES = Object.freeze(['jogging', 'squat', 'jumping-jack', 'arm-raise', 'shadowbox']);

const ZONES = ['upperL','upperR','torsoL','torsoR','legL','legR'];
const zoneFor = (x,y) => y < 0.43 ? (x < 0.5 ? 0 : 1)
  : y < 0.64 ? (x < 0.5 ? 2 : 3) : (x < 0.5 ? 4 : 5);

/** Consume downsampled pixels synchronously. Return only a coarse gesture hint. */
export function createActiveFitDetector() {
  let neutral, previous, width, height, count = 0, exercise = null, lastGesture = -Infinity;
  let loweredAt, raisedAt, jackedAt, lastSide, pairs, changedAt;
  const resetPattern = () => {
    loweredAt = raisedAt = jackedAt = lastSide = changedAt = null;
    pairs = 0;
  };
  resetPattern();
  return {
    reset() {
      previous?.fill(0);
      previous = neutral = exercise = null;
      count = 0;
      lastGesture = -Infinity;
      resetPattern();
    },
    ingest(frame, now, selected) {
      if (!Number.isFinite(now)) return null;
      const { width:w, height:h, data } = frame || {};
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 32 || h < 24 ||
          w > MOTION_WIDTH || h > MOTION_HEIGHT || data?.length !== w*h*4) return null;
      if (!previous || width !== w || height !== h || exercise !== selected) {
        this.reset();
        previous = new Uint8Array(w*h);
        width = w; height = h;
        exercise = selected;
      }
      const contrast = new Float32Array(ZONES.length), movement = new Float32Array(ZONES.length);
      const samples = new Uint16Array(ZONES.length);
      const luma = (x,y) => {
        const i = (y*w+x)*4;
        return (data[i]*54+data[i+1]*183+data[i+2]*19) >> 8;
      };
      let moving = 0, inspected = 0, crown = -1, upperRows = 0;
      for (let y = Math.floor(h*.07); y < h*.94; y++) {
        const left = (luma(2,y) + luma(4,y))*.5;
        const right = (luma(w-3,y) + luma(w-5,y))*.5;
        // A nearby person should not occupy the edges. Treat whole-frame
        // lighting shifts as unreliable instead of interpreting them as a rep.
        const backgroundShift = count && ((left+right)*.5-previous[y*w]);
        previous[y*w] = (left+right)*.5;
        let headPixels = 0;
        for (let x = Math.floor(w*.12); x < w*.88; x++) {
          const unitX = x/w, unitY = y/h, g = zoneFor(unitX,unitY);
          const i = y*w+x, value = luma(x,y);
          const background = left+(right-left)*unitX;
          const foreground = Math.abs(value-background) > 27;
          const change = count > 0 && Math.abs(value-previous[i]-backgroundShift) > 21;
          previous[i] = value;
          inspected++;
          if (change) moving++;
          if (unitX > .37 && unitX < .63 && foreground) headPixels++;
          // Strips by the sides measure arm reach/foot spread; legs/torso use
          // the full region for left/right motion alternation.
          if (g < 2 || g >= 4) {
            if (unitX < .34 || unitX > .66) {
              samples[g]++;
              if (foreground) contrast[g]++;
            }
          }
          if (change) movement[g]++;
        }
        if (crown < 0) {
          upperRows = headPixels >= w*.08 ? upperRows + 1 : 0;
          if (upperRows >= 3) crown = (y-2)/h;
        }
      }
      if (!inspected || moving/inspected > .42 || crown < 0 || crown > .67) {
        resetPattern();
        return null;
      }
      const reach = Array.from(contrast, (value, i) => value / Math.max(1, samples[i]));
      const features = { crown, reach };
      if (count++ < WARMUP_FRAMES) {
        // Quiet, centered, standing neutral pose at camera startup.
        if (!neutral) neutral = features;
        else {
          neutral.crown += (crown-neutral.crown)/count;
          reach.forEach((value,i) => { neutral.reach[i] += (value-neutral.reach[i])/count; });
        }
        return null;
      }
      if (!neutral) return null;
      const [armL,armR,,,footL,footR] = reach.map((value,i) => value-neutral.reach[i]);
      const arms = Math.max(armL,armR), feet = Math.min(footL,footR);
      const eligible = id => !ACTIVE_FIT_GESTURES.includes(exercise) || exercise === id;
      const finish = (gesture, confidence) => {
        resetPattern();
        if (now - lastGesture < 490) return null;
        lastGesture = now;
        return { gesture, confidence };
      };
      const peakAge = t => t == null ? Infinity : now-t;
      if (eligible('squat')) {
        const depth = crown-neutral.crown;
        if (depth > .10 && arms < .13) loweredAt ??= now;
        else if (depth < .06 && loweredAt != null) {
          if (peakAge(loweredAt) >= 220 && peakAge(loweredAt) <= 2900) return finish('squat', .65);
          loweredAt = null;
        }
      }
      if (eligible('jumping-jack')) {
        if (Math.min(armL,armR) > .10 && feet > .07) jackedAt ??= now;
        else if (arms < .06 && feet < .04 && jackedAt != null) {
          if (peakAge(jackedAt) >= 100 && peakAge(jackedAt) <= 2400) return finish('jumping-jack', .75);
          jackedAt = null;
        }
      }
      if (eligible('arm-raise')) {
        if (arms > .14 && feet < .055 && Math.abs(crown-neutral.crown) < .09) raisedAt ??= now;
        else if (arms < .06 && raisedAt != null) {
          if (peakAge(raisedAt) >= 100 && peakAge(raisedAt) <= 2650) return finish('arm-raise', .65);
          raisedAt = null;
        }
      }
      const movementHint = (left,right) => {
        if (Math.max(left,right) < w*h*.009 || Math.abs(left-right) < w*h*.004) return null;
        return left>right?'left':'right';
      };
      let alternation = null;
      if (eligible('jogging') && arms < .14) {
        const str = movementHint(movement[4],movement[5]);
        if (str && movement[4]+movement[5] > movement[2]+movement[3]) alternation = { id:'jogging', str };
      }
      if (!alternation && eligible('shadowbox') && Math.abs(crown-neutral.crown) < .084) {
        const str = movementHint(movement[2],movement[3]);
        if (str && movement[2]+movement[3] > (movement[4]+movement[5])*1.7) alternation = { id:'shadowbox', str };
      }
      if (alternation) {
        if (now-changedAt > 850 || lastSide?.id !== alternation.id) pairs = 0;
        else if (lastSide.str !== alternation.str && now-changedAt >= 120) pairs++;
        if (lastSide?.str !== alternation.str || now-changedAt > 850) {
          lastSide = alternation;
          changedAt = now;
        }
        if (pairs >= 2) return finish(alternation.id, .58);
      }
      return null;
    },
  };
}

function makeRawSampler(stream, { document, onError }) {
  const video = document.createElement('video'), canvas = document.createElement('canvas');
  video.muted = true;
  video.playsInline = true;
  canvas.width = MOTION_WIDTH;
  canvas.height = MOTION_HEIGHT;
  const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  if (!context) throw new Error('Camera sampling unavailable');
  const failure = () => onError('camera-error');
  video.addEventListener('error', failure);
  video.srcObject = stream;
  return {
    ready: Promise.resolve().then(() => video.play()),
    sample() {
      if (video.readyState < 2) return null;
      // Fit, don't crop. The same neutral visual space is used throughout.
      const scale = Math.min(MOTION_WIDTH/video.videoWidth, MOTION_HEIGHT/video.videoHeight);
      const w = video.videoWidth*scale, h = video.videoHeight*scale;
      if (!Number.isFinite(w+h) || w < 1 || h < 1) return null;
      context.fillStyle = '#000';
      context.fillRect(0,0,MOTION_WIDTH,MOTION_HEIGHT);
      context.drawImage(video,(MOTION_WIDTH-w)/2,(MOTION_HEIGHT-h)/2,w,h);
      const frame = context.getImageData(0,0,MOTION_WIDTH,MOTION_HEIGHT);
      context.clearRect(0,0,MOTION_WIDTH,MOTION_HEIGHT);
      return frame;
    },
    close() {
      video.removeEventListener('error', failure);
      video.pause();
      video.srcObject = null;
      canvas.width = canvas.height = 1;
    },
  };
}

/** Instantiate without activating any camera, tasks or event listeners. */
export function createActiveFitMotion({
  onGesture = () => {}, onStatus = () => {},
  document = globalThis.document, window = globalThis.window,
  getCamera = options => globalThis.navigator?.mediaDevices?.getUserMedia(options),
  makeSampler = makeRawSampler, clock = () => globalThis.performance.now(),
  startTimer = (fn, ms) => globalThis.setInterval(fn,ms),
  stopTimer = id => globalThis.clearInterval(id),
} = {}) {
  const detector = createActiveFitDetector();
  let generation = 0, state = 'off', reason = null, stream, sampler, timer, exercise;
  let detachTracks = () => {};
  function status(next, why = null) {
    state = next; reason = why;
    onStatus({state,reason});
  }
  const closeTracks = camera => camera?.getTracks?.().forEach(track => {
    try { track.stop(); } catch { /* still stop the remaining tracks */ }
  });
  const onHidden = () => { if (document?.visibilityState === 'hidden') stop('hidden'); };
  const onExit = () => stop('left-page');
  function stop(why = 'disabled') {
    generation++;
    if (timer != null) stopTimer(timer);
    timer = null;
    detachTracks(); detachTracks = () => {};
    document?.removeEventListener('visibilitychange',onHidden);
    window?.removeEventListener('pagehide',onExit);
    const currentSampler = sampler, currentStream = stream;
    sampler = stream = null;
    detector.reset();
    try { currentSampler?.close?.(); } catch { /* always release the tracks */ }
    closeTracks(currentStream);
    if (state !== 'off' || reason !== why) status('off',why);
  }
  async function start(event) {
    if (event?.isTrusted !== true || !['click','pointerup','keydown'].includes(event.type) ||
        state !== 'off' || document?.visibilityState === 'hidden') return false;
    const request = ++generation;
    document?.addEventListener('visibilitychange',onHidden);
    window?.addEventListener('pagehide',onExit);
    status('requesting');
    if (request !== generation) return false;
    const fail = why => { if (generation === request) stop(why); };
    try {
      const candidate = await getCamera({
        audio: false, video: { facingMode: { ideal: 'user' },
          width: { ideal: 320, max: 480 }, height: { ideal: 240, max: 360 }, frameRate: { ideal: 10, max: 15 } },
      });
      if (request !== generation) { closeTracks(candidate); return false; }
      stream = candidate;
      const videos = stream?.getVideoTracks?.() || [];
      if (stream?.getAudioTracks?.().length || !videos.length || videos.every(track => track.readyState === 'ended')) {
        stop('camera-unavailable'); return false;
      }
      const ended = () => fail('camera-ended');
      for (const track of videos) track.addEventListener?.('ended',ended);
      detachTracks = () => videos.forEach(track => track.removeEventListener?.('ended',ended));
      sampler = makeSampler(stream,{ document, onError: fail });
      await sampler.ready;
      if (request !== generation) return false;
      const interval = startTimer(() => {
        if (request !== generation) return;
        try {
          const frame = sampler.sample();
          if (!frame) return;
          let event;
          try { event = detector.ingest(frame,clock(),exercise); }
          finally { frame.data?.fill(0); }
          if (event && request === generation) onGesture(event);
        } catch { fail('camera-error'); }
      },SAMPLE_MS);
      if (request !== generation) { stopTimer(interval); return false; }
      timer = interval;
      status('active');
      return request === generation;
    } catch (error) {
      fail(error?.name === 'NotAllowedError' ? 'permission-denied' : 'camera-unavailable');
      return false;
    }
  }
  return {
    start, stop,
    setExercise(value) { if (exercise !== value) { exercise = value; detector.reset(); } },
    getStatus: () => ({state,reason}),
  };
}
