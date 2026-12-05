/**
 * Motion capture studio.
 *
 * MediaPipe Pose + Face landmarkers run in the browser and drive the rig live.
 * A take records baked bone keys into a real editable clip. If the model CDN or
 * camera is unavailable, the session reports exactly why instead of failing
 * silently — every other animation tool keeps working.
 */
import * as THREE from 'three';
import { commit } from '../core/state.js';
import { setOrbitLock, view } from '../core/scene.js';
import { addClip, syncClip } from './timeline.js';
import { applyBodyLandmarks, poseToClip } from '../character/rig.js';
import { startCamera, stopCamera, loadVideo } from '../scan/capture.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const WASM = `${CDN}/wasm`;
const POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const SKELETON = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
  [0, 11], [0, 12],
];

let cachedVision = null;

async function loadVision() {
  if (cachedVision) return cachedVision;
  cachedVision = await import(/* @vite-ignore */ `${CDN}/vision_bundle.mjs`);
  return cachedVision;
}

function convertLandmarks(worldLandmarks, { mirrorInput = false } = {}) {
  return worldLandmarks.map((p) => ({
    x: p.x * (mirrorInput ? -1 : 1),
    y: -p.y,
    z: -p.z,
  }));
}

export const MOCAP_MODEL_URLS = Object.freeze({ pose: POSE_MODEL, face: FACE_MODEL, cdn: CDN });

function webglAvailable(context) {
  const canvas = context?.document?.createElement?.('canvas');
  if (!canvas?.getContext) return null;
  try {
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Browser capability report for the mocap studio. Camera and secure context
 * decide whether a session can start; WebGL, WebAssembly and the CDN model
 * configuration are reported separately so a failure can be explained without
 * starting a camera. Unknown probes stay `null` rather than becoming a false
 * failure (for example in a DOM-less test host).
 */
export function mocapCapabilities(nav = globalThis.navigator, context = globalThis) {
  const camera = !!nav?.mediaDevices?.getUserMedia;
  const protocol = context?.location?.protocol || '';
  const host = context?.location?.hostname || '';
  const secureContext =
    typeof context?.isSecureContext === 'boolean'
      ? context.isSecureContext
      : protocol === 'https:' || host === 'localhost' || host === '127.0.0.1';
  const webgl = webglAvailable(context);
  const hasWasmKey = context && Object.prototype.hasOwnProperty.call(context, 'WebAssembly');
  const wasm = hasWasmKey ? Boolean(context.WebAssembly) : context === globalThis ? Boolean(globalThis.WebAssembly) : null;
  let reason = '';
  if (!camera) reason = 'This browser or device does not expose camera capture (getUserMedia).';
  else if (!secureContext) reason = 'Camera access requires HTTPS or localhost.';
  else if (webgl === false) reason = 'WebGL is unavailable, so the pose renderer cannot start.';
  else if (wasm === false) reason = 'WebAssembly is unavailable, so the pose model cannot run.';
  const checks = [
    { id: 'camera', ok: camera, label: 'Camera capture', detail: camera ? 'getUserMedia is available.' : 'getUserMedia is missing.' },
    {
      id: 'secure-context',
      ok: secureContext,
      label: 'Secure context',
      detail: secureContext ? 'Camera access is allowed on this origin.' : 'Camera access requires HTTPS or localhost.',
    },
    {
      id: 'webgl',
      ok: webgl,
      label: 'WebGL',
      detail: webgl == null ? 'Not probed before the viewport starts.' : webgl ? 'A WebGL context is available.' : 'No WebGL context.',
    },
    {
      id: 'wasm',
      ok: wasm,
      label: 'WebAssembly',
      detail: wasm == null ? 'Not probed in this host.' : wasm ? 'WASM is available for MediaPipe.' : 'WASM is unavailable.',
    },
  ];
  return {
    supported: camera && secureContext && webgl !== false && wasm !== false,
    camera,
    secureContext,
    webgl,
    wasm,
    models: MOCAP_MODEL_URLS,
    checks,
    reason,
  };
}

export function formatMocapCapabilities(report = mocapCapabilities()) {
  const details = report.checks.map((check) => `${check.ok === false ? '✗' : check.ok === null ? '?' : '✓'} ${check.label}`);
  return report.supported
    ? `Mocap ready: ${details.join(' · ')}`
    : `Mocap unavailable: ${report.reason || 'a required capability is missing'} (${details.join(' · ')})`;
}

export function cameraErrorMessage(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera permission was denied. Allow camera access in the browser site settings, then retry.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No usable camera was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The camera is busy or could not be read by the browser.';
  }
  const capabilities = mocapCapabilities();
  if (!capabilities.supported) return capabilities.reason;
  return `Camera could not start: ${error?.message || error || 'unknown error'}.`;
}

export async function startMocapSession({
  video,
  overlay,
  character,
  face = true,
  onStatus = () => {},
  onFrame = () => {},
  mirrorPreview = true,
} = {}) {
  if (!character) throw new Error('Select a character to drive.');
  if (!video) throw new Error('No video element.');
  const capabilities = mocapCapabilities();
  if (!capabilities.supported) throw new Error(capabilities.reason);
  onStatus({ phase: 'camera', message: 'Requesting camera…' });
  try {
    await startCamera(video, { facing: 'user', width: 960, height: 720 });
  } catch (err) {
    throw new Error(cameraErrorMessage(err));
  }

  onStatus({ phase: 'model', message: 'Loading pose AI (first run downloads ~6 MB)…' });
  let vision;
  let poseLandmarker;
  let faceLandmarker = null;
  let faceAvailable = !face;
  try {
    vision = await loadVision();
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM);
    poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      outputSegmentationMasks: false,
    });
    if (face) {
      try {
        faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
        faceAvailable = true;
      } catch (err) {
        console.warn('[TGG] face landmarker unavailable', err);
        faceLandmarker = null;
        faceAvailable = false;
      }
    }
  } catch (err) {
    stopCamera();
    throw new Error(
      `Pose AI could not load (${err.message || err}). Check the network, or use procedural clips and the rig sliders instead.`,
    );
  }

  const ctx = overlay?.getContext?.('2d');
  let running = true;
  let lastVideoTime = -1;
  let lastFrameAt = 0;
  let recording = false;
  let startedAt = 0;
  let frames = [];
  let status = {
    phase: 'live',
    message: face && !faceAvailable ? 'Tracking body (face AI unavailable)' : 'Tracking',
    lost: false,
    faceAvailable,
    camera: true,
  };
  let lastLandmarks = null;
  let lastExpression = {};
  const started = performance.now();

  const setStatus = (patch) => {
    status = { ...status, ...patch };
    onStatus(status);
  };

  const drawOverlay = (landmarks) => {
    if (!ctx || !overlay) return;
    overlay.width = video.videoWidth || 640;
    overlay.height = video.videoHeight || 480;
    ctx.save();
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    if (mirrorPreview) {
      ctx.translate(overlay.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, overlay.width, overlay.height);
    ctx.strokeStyle = 'rgba(79,209,197,0.85)';
    ctx.lineWidth = 3;
    if (landmarks) {
      SKELETON.forEach(([a, b]) => {
        const pa = landmarks[a];
        const pb = landmarks[b];
        if (!pa || !pb) return;
        ctx.beginPath();
        ctx.moveTo(pa.x * overlay.width, pa.y * overlay.height);
        ctx.lineTo(pb.x * overlay.width, pb.y * overlay.height);
        ctx.stroke();
      });
      ctx.fillStyle = '#f5b544';
      landmarks.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x * overlay.width, p.y * overlay.height, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
  };

  const loop = () => {
    if (!running) return;
    requestAnimationFrame(loop);
    if (video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) {
      drawOverlay(lastLandmarks);
      return;
    }
    lastVideoTime = video.currentTime;
    let poseResult;
    try {
      poseResult = poseLandmarker.detectForVideo(video, performance.now());
    } catch (err) {
      console.warn('[TGG] pose detect failed', err);
      return;
    }
    const world = poseResult?.worldLandmarks?.[0];
    const screen = poseResult?.landmarks?.[0];
    lastLandmarks = screen;
    if (world) {
      const before = status.lost;
      if (before) {
        status.lost = false;
        setStatus({ lost: false, message: 'Tracking' });
      }
      const converted = convertLandmarks(world);
      applyBodyLandmarks(character, converted, { allowTurn: true });
      lastExpression = {};
      if (faceLandmarker) {
        try {
          const faceResult = faceLandmarker.detectForVideo(video, performance.now());
          const shapes = faceResult?.faceBlendshapes?.[0]?.categories || [];
          const map = {};
          shapes.forEach((s) => {
            map[s.categoryName] = s.score;
          });
          if (shapes.length) {
            lastExpression = {
              smile: Math.min(1, ((map.mouthSmileLeft || 0) + (map.mouthSmileRight || 0)) / 1.4),
              jaw: Math.min(1, (map.jawOpen || 0) * 1.5),
              browRaise: Math.min(1, (map.browInnerUp || 0) * 1.7),
              blink: Math.min(1, ((map.eyeBlinkLeft || 0) + (map.eyeBlinkRight || 0)) / 1.6),
            };
            character.setExpression(lastExpression);
          }
        } catch (err) {
          // face is optional; ignore dropped frames
        }
      }
      if (recording) {
        const now = performance.now();
        if (now - lastFrameAt > 33) {
          lastFrameAt = now;
          const pose = character.capturePose();
          frames.push({
            t: (now - startedAt) / 1000,
            quat: pose.quat,
            hipsPos: pose.pos.Hips,
            expr: { ...lastExpression },
          });
          if (frames.length > 3600) stopRecording();
        }
      }
      onFrame({ landmarks: screen, expression: lastExpression, recording });
    } else if (!status.lost) {
      setStatus({ lost: true, message: 'Step into frame' });
    }
    drawOverlay(screen);
  };
  loop();

  const stopRecording = () => {
    if (!recording) return null;
    recording = false;
    if (frames.length < 6) {
      frames = [];
      setStatus({ message: 'Take was too short.' });
      return null;
    }
    const clip = poseToClip(character, frames, {
      name: `Mocap Take ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      fps: 30,
    });
    frames = [];
    if (clip) {
      clip.characterId = character.id;
      addClip(clip);
      syncClip();
      commit('Motion capture take');
      setStatus({ message: `Take recorded (${clip.duration.toFixed(1)}s)` });
      // Release only mocap's own lock; another tool may still hold the pointer.
      setOrbitLock('mocap', false);
    }
    return clip;
  };

  return {
    character,
    video,
    get status() {
      return status;
    },
    get elapsed() {
      return (performance.now() - started) / 1000;
    },
    get takeElapsed() {
      return recording ? (performance.now() - startedAt) / 1000 : 0;
    },
    get isRecording() {
      return recording;
    },
    get frameCount() {
      return frames.length;
    },
    startRecording() {
      if (recording) return;
      frames = [];
      startedAt = performance.now();
      lastFrameAt = 0;
      recording = true;
      setStatus({ message: 'Recording take…', faceAvailable });
    },
    stopRecording,
    stop() {
      running = false;
      if (recording) stopRecording();
      try {
        poseLandmarker.close();
        faceLandmarker?.close();
      } catch (err) {
        // landmarkers may already be closed by the browser
      }
      stopCamera();
      if (overlay) {
        const c = overlay.getContext('2d');
        c?.clearRect(0, 0, overlay.width, overlay.height);
      }
    },
  };
}

export function mocapSupported() {
  return mocapCapabilities().supported;
}

export function mirrorLandmarkDirection(character) {
  // Utility for manual takes: mirror the current pose left/right.
  const swap = (a, b) => {
    const qa = character.bones[a]?.quaternion.clone();
    const qb = character.bones[b]?.quaternion.clone();
    if (qa && qb) {
      character.bones[a].quaternion.copy(qb);
      character.bones[b].quaternion.copy(qa);
    }
  };
  ['Shoulder', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'].forEach((bone) => {
    swap(`${bone}L`, `${bone}R`);
  });
  character.group.updateMatrixWorld(true);
}

export function applyPoseJSON(character, pose) {
  if (!character || !pose) return;
  character.applyPose(pose);
  commit('Apply pose');
}

export async function importVideoMocapTake(file, {
  character,
  fps = 15,
  maxDuration = 60,
  face = true,
  onProgress = () => {},
} = {}) {
  if (!character) throw new Error('Select a character before importing a motion take.');
  if (!file) throw new Error('Choose a video file first.');
  if (Number.isFinite(file.size) && file.size > 100 * 1024 * 1024) {
    throw new Error('Video is larger than the 100 MB import limit. Trim or compress it and retry.');
  }
  if (!file.type?.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || '')) {
    throw new Error('Choose an MP4, WebM, MOV or M4V video.');
  }
  const sampleRate = Math.max(5, Math.min(30, Math.round(fps)));
  const durationLimit = Math.max(1, Math.min(60, Number(maxDuration) || 60));
  const url = URL.createObjectURL(file);
  let video = null;
  let poseLandmarker = null;
  let faceLandmarker = null;
  try {
    onProgress({ phase: 'decode', progress: 0, message: 'Opening video…' });
    video = await loadVideo(url);
    const duration = Number(video.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('The video duration could not be read. Export it as MP4 or WebM and retry.');
    }
    const sampledDuration = Math.min(duration, durationLimit);
    const total = Math.floor(sampledDuration * sampleRate);
    if (total < 6) {
      throw new Error('The video is too short for a reliable motion take. Use at least 0.4 seconds of footage.');
    }
    onProgress({ phase: 'model', progress: 0, message: 'Loading pose tracking AI…' });
    const vision = await loadVision();
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM);
    poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      outputSegmentationMasks: false,
    });
    if (face) {
      try {
        faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      } catch (error) {
        onProgress({ phase: 'model', progress: 0, message: 'Body tracking ready; face tracking unavailable.' });
      }
    }
    if (video.readyState < 2) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video decoding timed out.')), 10000);
        video.addEventListener('loadeddata', () => { clearTimeout(timer); resolve(); }, { once: true });
        video.addEventListener('error', () => { clearTimeout(timer); reject(new Error('The selected video could not be decoded.')); }, { once: true });
      });
    }
    const frames = [];
    let tracked = 0;
    let lastExpression = {};
    for (let index = 0; index < total; index += 1) {
      const time = Math.min(sampledDuration - 0.001, index / sampleRate);
      if (Math.abs(video.currentTime - time) > 0.005) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`Could not decode video at ${time.toFixed(2)}s.`)), 5000);
          const onSeeked = () => { clearTimeout(timer); resolve(); };
          video.addEventListener('seeked', onSeeked, { once: true });
          video.currentTime = time;
        });
      }
      const timestamp = Math.max(1, Math.round(time * 1000));
      const poseResult = poseLandmarker.detectForVideo(video, timestamp);
      const world = poseResult?.worldLandmarks?.[0];
      if (world) {
        applyBodyLandmarks(character, convertLandmarks(world), { allowTurn: true });
        lastExpression = {};
        if (faceLandmarker) {
          try {
            const faceResult = faceLandmarker.detectForVideo(video, timestamp);
            const shapes = faceResult?.faceBlendshapes?.[0]?.categories || [];
            const map = Object.fromEntries(shapes.map((shape) => [shape.categoryName, shape.score]));
            if (shapes.length) {
              lastExpression = {
                smile: Math.min(1, ((map.mouthSmileLeft || 0) + (map.mouthSmileRight || 0)) / 1.4),
                jaw: Math.min(1, (map.jawOpen || 0) * 1.5),
                browRaise: Math.min(1, (map.browInnerUp || 0) * 1.7),
                blink: Math.min(1, ((map.eyeBlinkLeft || 0) + (map.eyeBlinkRight || 0)) / 1.6),
              };
              character.setExpression?.(lastExpression);
            }
          } catch {
            // Body animation remains valid when optional face tracking drops a frame.
          }
        }
        const pose = character.capturePose();
        frames.push({ t: time, quat: pose.quat, hipsPos: pose.pos.Hips, expr: { ...lastExpression } });
        tracked += 1;
      }
      if (index % Math.max(1, Math.floor(sampleRate / 2)) === 0 || index === total - 1) {
        onProgress({
          phase: 'tracking',
          progress: (index + 1) / total,
          processed: index + 1,
          total,
          tracked,
          message: `Tracking video: ${index + 1} / ${total} frames`,
        });
      }
    }
    if (frames.length < 6) {
      throw new Error('Not enough clear body poses were found. Use a well-lit video with the full body visible.');
    }
    const clip = poseToClip(character, frames, {
      name: `Imported Mocap · ${(file.name || 'Video').replace(/\.[^.]+$/, '')}`,
      fps: sampleRate,
    });
    if (!clip) throw new Error('The animation take could not be built from these frames.');
    clip.characterId = character.id;
    clip.source = 'imported-video';
    clip.sourceFileName = file.name || 'video';
    clip.trackedFrames = tracked;
    clip.sampledFrames = total;
    addClip(clip);
    syncClip();
    commit('Import video motion capture take');
    onProgress({ phase: 'complete', progress: 1, tracked, total, clip, message: `Editable take created · ${clip.duration.toFixed(1)}s` });
    return clip;
  } finally {
    try { poseLandmarker?.close(); } catch {}
    try { faceLandmarker?.close(); } catch {}
    if (video) {
      video.pause?.();
      video.removeAttribute('src');
      video.load?.();
    }
    URL.revokeObjectURL(url);
  }
}

export function mocapSupported() {
  return mocapCapabilities().supported;
}

export function mirrorLandmarkDirection(character) {
  // Utility for manual takes: mirror the current pose left/right.
  const swap = (a, b) => {
    const qa = character.bones[a]?.quaternion.clone();
    const qb = character.bones[b]?.quaternion.clone();
    if (qa && qb) {
      character.bones[a].quaternion.copy(qb);
      character.bones[b].quaternion.copy(qa);
    }
  };
  ['Shoulder', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'].forEach((bone) => {
    swap(`${bone}L`, `${bone}R`);
  });
  character.group.updateMatrixWorld(true);
}

export function applyPoseJSON(character, pose) {
  if (!character || !pose) return;
  character.applyPose(pose);
  commit('Apply pose');
}
