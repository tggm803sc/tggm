import { PointLight, Group, Vector3 } from 'three';
import {
  DIRECTOR_BACKING, DIRECTOR_DEFAULT_CUE, DIRECTOR_FORMATS, DIRECTOR_LENSES, DIRECTOR_LIGHTS, DIRECTOR_SHOTS,
  DIRECTOR_MAX_CUES, DIRECTOR_MAX_MS, boundDirectorLens, directorCueAt, directorLensPose, normalizeDirectorTake,
} from './act2-director-take.js';

const LIGHT_RIG = Object.freeze({
  natural: [[0xffffff, 0], [0xffffff, 0]],
  amber: [[0xffb268, 20], [0xff6d2a, 7]],
  neon: [[0x8ad6ff, 19], [0xf848df, 17]],
  'soft-box': [[0xffffef, 19], [0xffdcbb, 10]],
});
const MIME = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'];

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function safeFilename(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'tgg-director';
}

function shortId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** A synthesized, original preview score. Never requests a microphone or external media. */
function makeScore(music, destinationStream = false) {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (music === 'silent' || !Ctx) return null;
  let ctx;
  try {
    ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = .14;
    master.connect(ctx.destination);
    const sink = destinationStream ? ctx.createMediaStreamDestination() : null;
    if (sink) master.connect(sink);
    let beat = 0;
    const interval = music === 'pulse' ? .34 : .55;
    const scale = music === 'pulse' ? [130.81, 130.81, 155.56, 196, 116.54, 116.54, 155.56, 174.61] : [196, 246.94, 293.66, 246.94, 174.61, 220, 261.63, 220];
    void ctx.resume().catch(() => {});
    function tone(hz, peak, span, kind, start) {
      const wave = ctx.createOscillator();
      const envelope = ctx.createGain();
      wave.type = kind;
      wave.frequency.value = hz;
      envelope.gain.setValueAtTime(.001, start);
      envelope.gain.exponentialRampToValueAtTime(peak, start + .025);
      envelope.gain.exponentialRampToValueAtTime(.001, start + span);
      wave.connect(envelope);
      envelope.connect(master);
      wave.start(start);
      wave.stop(start + span + .005);
      wave.onended = () => { wave.disconnect(); envelope.disconnect(); };
    }
    return {
      stream: sink?.stream || null,
      update(ms) {
        if (ctx.state !== 'running' || ms + 10 < beat * interval * 1000) return;
        // Never catch up with a rapid burst after a stalled render.
        const index = Math.max(beat, Math.floor(ms / (interval * 1000)));
        beat = index + 1;
        const start = ctx.currentTime + .015;
        tone(scale[index % scale.length], .42, interval * .85, music === 'pulse' ? 'triangle' : 'sine', start);
        if (index % 2 === 0) tone(music === 'pulse' ? 53 : 98, .57, .22, 'sine', start);
        if (index % 4 === 0 && music === 'dusk') tone(scale[index % scale.length] / 2, .31, .85, 'triangle', start);
      },
      close() {
        sink?.stream.getTracks().forEach((track) => track.stop());
        void ctx.close().catch(() => {});
      },
    };
  } catch {
    void ctx?.close().catch(() => {});
    return null;
  }
}

const labelLens = { wide: 'Wide', standard: 'Normal', portrait: 'Portrait' };

export function createAct2Director({ root = document.body, engine, getSubject, getCameraBounds, onClip, rollout = null } = {}) {
  if (!engine?.camera || !engine?.scene || !engine?.renderer) throw new TypeError('Director requires a live game engine.');
  const camera = engine.camera;
  const panel = document.createElement('section');
  panel.className = 'act2-director';
  panel.setAttribute('aria-label', 'Hollywood Director');
  panel.setAttribute('data-act2-director', '');
  panel.hidden = true;
  const titlebar = document.createElement('header');
  const heading = document.createElement('h2');
  heading.textContent = 'Hollywood Director';
  titlebar.append(heading);
  panel.append(titlebar);
  const fields = document.createElement('div');
  fields.className = 'act2-dir-fields';
  panel.append(fields);
  const field = (name, text, el) => {
    const label = document.createElement('label');
    label.append(text, el);
    el.dataset.directorField = name;
    fields.append(label);
    return el;
  };
  function select(name, title, options, initial) {
    const el = document.createElement('select');
    for (const [key, value] of Object.entries(options)) {
      const item = document.createElement('option');
      item.value = key;
      item.textContent = value;
      el.append(item);
    }
    el.value = initial;
    return field(name, title, el);
  }
  const title = field('title', 'Take title', document.createElement('input'));
  title.maxLength = 72;
  title.value = rollout?.title || 'Studio 808 Take';
  const format = select('format', 'Format', DIRECTOR_FORMATS, 'music');
  const music = select('music', 'Backing track', DIRECTOR_BACKING, 'silent');
  const shot = select('shot', 'Camera move', DIRECTOR_SHOTS, 'dolly-in');
  const lighting = select('lighting', 'Lighting', DIRECTOR_LIGHTS, 'natural');
  const lens = select('lens', 'Lens', labelLens, 'standard');
  const azimuth = field('azimuth', 'Camera angle', document.createElement('input'));
  azimuth.type = 'range';
  azimuth.min = '-180';
  azimuth.max = '180';
  azimuth.step = '1';
  azimuth.value = '25';
  const controls = document.createElement('div');
  controls.className = 'act2-dir-actions';
  panel.append(controls);
  const status = document.createElement('output');
  status.setAttribute('role', 'status');
  panel.append(status);
  const meter = document.createElement('progress');
  meter.setAttribute('aria-label', 'Take progress');
  meter.max = DIRECTOR_MAX_MS;
  meter.value = 0;
  panel.append(meter);
  const info = document.createElement('p');
  info.textContent = rollout ? 'Frame the location and roll for at least one second. Keep the cut in this career; nothing is uploaded.' : 'Roll a take to capture your camera and lighting changes. Replay restages them here; video saves the rendered scene.';
  panel.append(info);
  const importer = document.createElement('input');
  importer.type = 'file';
  importer.accept = '.json,application/json';
  importer.hidden = true;
  panel.append(importer);
  root.append(panel);

  const lights = new Group();
  lights.name = 'Act II Director temporary lighting';
  const key = new PointLight(0xffffff, 0, 8, 2);
  const fill = new PointLight(0xffffff, 0, 8, 2);
  key.position.set(2.3, 2.4, 2.8);
  fill.position.set(-1.2, 1.7, -.9);
  lights.add(key, fill);
  const target = new Vector3();
  const origin = new Vector3();
  const forward = new Vector3();
  let previousCamera = null;
  let previousFocus = null;
  let mode = 'preview';
  let elapsed = 0;
  let previewElapsed = 0;
  let modeTake = null;
  let lastTake = null;
  let draft = null;
  let id = null;
  let activeScore = null;
  let capture = null;
  let lastLight = null;
  let openState = false;
  let shared = false;
  let lastSecond = -1;

  function note(message) { status.textContent = message; }
  function button(action, label, callback, parent = controls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.directorAction = action;
    b.textContent = label;
    b.addEventListener('click', callback);
    parent.append(b);
    return b;
  }
  const byName = (n) => panel.querySelector(`[data-director-action="${n}"]`);
  function available() {
    const locked = mode === 'rolling' || mode === 'replaying' || mode === 'rendering';
    byName('roll').disabled = locked;
    byName('stop').disabled = !locked;
    for (const name of ['replay', 'replay-file', 'video-file', 'share']) {
      const item = byName(name);
      if (item) item.disabled = !lastTake || locked || (name === 'share' && (shared || !onClip));
    }
    const importButton = byName('import');
    if (importButton) importButton.disabled = locked;
    if (rollout) byName('keep-rollout').disabled = locked || !lastTake || lastTake.durationMs < 1000;
    title.disabled = format.disabled = music.disabled = locked || Boolean(rollout);
    for (const el of [shot, lighting, lens, azimuth]) el.disabled = locked && mode !== 'rolling';
    panel.dataset.directorMode = mode;
  }

  function liveCue(atMs = 0) {
    return { atMs, shot: shot.value, lighting: lighting.value, lens: lens.value, azimuth: Number(azimuth.value) };
  }
  function updateLiveCue() {
    previewElapsed = 0;
    if (mode !== 'rolling') return;
    const atMs = Math.min(DIRECTOR_MAX_MS - 1, Math.floor(elapsed));
    const next = liveCue(atMs);
    const previous = draft.cues.at(-1);
    if (Object.keys(next).every((key) => key === 'atMs' || next[key] === previous[key])) return;
    if (previous.atMs === atMs) draft.cues[draft.cues.length - 1] = next;
    else if (draft.cues.length < DIRECTOR_MAX_CUES) draft.cues.push(next);
    else note('Take has reached its 64-cut limit.');
  }
  for (const el of [shot, lighting, lens]) el.addEventListener('change', updateLiveCue);
  azimuth.addEventListener('input', updateLiveCue);

  function open() {
    if (openState) return true;
    openState = true;
    previousFocus = document.activeElement;
    previousCamera = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, near: camera.near };
    panel.hidden = false;
    mode = 'preview';
    previewElapsed = 0;
    meter.value = 0;
    lastSecond = -1;
    note('Set camera, lens and lighting, then roll.');
    available();
    byName('close').focus();
    return true;
  }

  function stopScore() { activeScore?.close(); activeScore = null; }

  function close() {
    if (!openState) return false;
    openState = false;
    panel.hidden = true;
    if (capture) stopCapture(true);
    stopScore();
    mode = 'preview';
    draft = modeTake = null;
    lights.removeFromParent();
    if (previousCamera) {
      camera.position.copy(previousCamera.position);
      camera.quaternion.copy(previousCamera.quaternion);
      camera.fov = previousCamera.fov;
      camera.near = previousCamera.near;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      previousCamera = null;
    }
    previousFocus?.focus?.({ preventScroll: true });
    previousFocus = null;
    rollout?.onClose?.();
    return true;
  }

  function installTake(take) {
    lastTake = take;
    id = `director-${shortId()}`;
    shared = false;
    title.value = take.title;
    format.value = take.format;
    music.value = take.music;
  }
  function roll() {
    mode = 'rolling';
    elapsed = 0;
    lastSecond = -1;
    draft = {
      version: 1, title: title.value.trim() || 'Studio 808 Take', format: format.value,
      music: music.value, cues: [liveCue()],
    };
    activeScore = makeScore(draft.music);
    meter.max = DIRECTOR_MAX_MS;
    meter.value = 0;
    note('Rolling · 0.0s · change angle or lighting while filming.');
    available();
  }
  function finishRoll() {
    const durationMs = Math.min(DIRECTOR_MAX_MS, Math.floor(elapsed));
    const take = normalizeDirectorTake({ ...draft, durationMs, cues: draft.cues.filter((cue) => cue.atMs < durationMs) });
    draft = null;
    stopScore();
    mode = 'preview';
    previewElapsed = 0;
    if (take) {
      installTake(take);
      note(`Cut · ${(take.durationMs / 1000).toFixed(1)}s · ${take.cues.length} camera cue${take.cues.length === 1 ? '' : 's'}.`);
    } else note('Hold the take at least a quarter of a second.');
    available();
    return take;
  }
  function startReplay(take, rendering = false) {
    if (!take || (openState && mode !== 'preview')) return false;
    open();
    elapsed = 0;
    lastSecond = -1;
    modeTake = take;
    activeScore = makeScore(take.music, rendering);
    if (rendering && !startCapture(take)) {
      stopScore();
      modeTake = null;
      return false;
    }
    mode = rendering ? 'rendering' : 'replaying';
    meter.max = take.durationMs;
    meter.value = 0;
    note(rendering ? 'Rendering the live game canvas to video…' : `Replay · ${take.title}`);
    available();
    return true;
  }

  function startCapture(take) {
    const MediaRecorder = globalThis.MediaRecorder;
    const canvas = engine.renderer.domElement;
    if (!MediaRecorder || !canvas?.captureStream) {
      note('Video recording is unavailable in this browser. Export the replay file instead.');
      return false;
    }
    let stream;
    try {
      stream = canvas.captureStream(24);
      const audio = activeScore?.stream?.getAudioTracks();
      for (const track of audio || []) stream.addTrack(track);
      const mimeType = MIME.find((type) => MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 4_000_000 });
      const state = { recorder, stream, chunks: [], cancelled: false, take };
      capture = state;
      recorder.ondataavailable = (event) => { if (event.data?.size) state.chunks.push(event.data); };
      recorder.onstop = () => {
        state.stream.getTracks().forEach((track) => track.stop());
        if (capture === state) capture = null;
        if (state.cancelled || !openState) return;
        if (state.chunks.length) {
          const type = recorder.mimeType || 'video/webm';
          const ext = type.includes('mp4') ? 'mp4' : 'webm';
          saveBlob(new Blob(state.chunks, { type }), `${safeFilename(state.take.title)}.${ext}`);
          note('Video downloaded.');
        } else note('No video frames reached the encoder. Replay file export is still available.');
      };
      recorder.onerror = () => {
        state.cancelled = true;
        state.stream.getTracks().forEach((track) => track.stop());
        if (capture === state) { capture = null; finishReplay(false); note('Video encoder failed. Replay file export is still available.'); }
      };
      recorder.start(250);
      return true;
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      capture = null;
      note('The world canvas could not be recorded. Replay file export is still available.');
      return false;
    }
  }
  function stopCapture(cancelled) {
    const state = capture;
    if (!state) return;
    capture = null;
    state.cancelled = cancelled;
    if (state.recorder.state !== 'inactive') {
      try { state.recorder.stop(); }
      catch { state.stream.getTracks().forEach((track) => track.stop()); }
    } else state.stream.getTracks().forEach((track) => track.stop());
  }

  function finishReplay(done) {
    if (mode === 'rendering') stopCapture(!done);
    if (mode === 'replaying') note(done ? 'Replay complete.' : 'Replay stopped.');
    else if (mode === 'rendering') note(done ? 'Finishing video export…' : 'Video export cancelled.');
    stopScore();
    mode = 'preview';
    modeTake = null;
    previewElapsed = 0;
    available();
  }

  button('close', 'Exit Director', close, titlebar);
  button('roll', 'Roll Take', roll);
  button('stop', 'Cut / Stop', () => { if (mode === 'rolling') finishRoll(); else finishReplay(false); });
  button('replay', 'Replay Take', () => startReplay(lastTake));
  button('replay-file', 'Download Replay', () => {
    const blob = new Blob([JSON.stringify(lastTake, null, 2) + '\n'], { type: 'application/json' });
    saveBlob(blob, `${safeFilename(lastTake.title)}.tgg-replay.json`);
    note('Replay file downloaded.');
  });
  button('video-file', 'Export Video', () => startReplay(lastTake, true));
  button('import', 'Open Replay File', () => importer.click());
  button('share', 'Post to TGG Gram', () => {
    const take = normalizeDirectorTake(lastTake);
    if (!take || !onClip || shared) return;
    const first = take.cues[0];
    try {
      if (onClip({ id, title: take.title, durationMs: take.durationMs, kind: 'director', shot: first.shot, lighting: first.lighting, take }) === false) {
        note('The feed could not save this take.');
        return;
      }
      shared = true;
      available();
      note('Camera replay posted to the in-game feed.');
    } catch { note('The feed could not save this take.'); }
  });
  if (rollout) {
    for (const name of ['replay-file', 'video-file', 'import', 'share']) byName(name).remove();
    button('keep-rollout', 'Keep this location cut', () => {
      if (!lastTake || !rollout.onKeep?.(lastTake)) return note('This cut could not be saved.');
      close();
    });
  }
  importer.addEventListener('change', async () => {
    const file = importer.files?.[0];
    importer.value = '';
    if (!file || mode !== 'preview') return;
    if (file.size > 16_384) return note('Replay file exceeds the 16 KiB limit.');
    try {
      const take = normalizeDirectorTake(JSON.parse(await file.text()));
      if (!openState || mode !== 'preview') return;
      if (!take) return note('Not a valid TGG Director replay.');
      installTake(take);
      available();
      startReplay(take);
    } catch { note('Could not read this replay file.'); }
  });

  return {
    open,
    close,
    isOpen: () => openState,
    dispose() { close(); panel.remove(); },
    playSharedClip(clip) {
      const take = normalizeDirectorTake(clip?.take || clip);
      return take ? startReplay(take) : false;
    },
    update(dt) {
      if (!openState) return false;
      const subject = getSubject?.();
      let yaw = 0;
      if (subject?.isObject3D) {
        subject.getWorldPosition(origin);
        // Three.js Object3D forward is local +Z (Jordan's facing direction).
        subject.getWorldDirection(forward);
        yaw = Math.atan2(forward.x, forward.z);
      } else if (subject && [subject.x, subject.y, subject.z].every(Number.isFinite)) origin.set(subject.x, subject.y, subject.z);
      else return false;
      if (![origin.x, origin.y, origin.z, yaw].every(Number.isFinite)) return false;
      const deltaMs = Math.max(0, Math.min(150, (Number(dt) || 0) * 1000));
      const isReplay = mode === 'replaying' || mode === 'rendering';
      const track = mode === 'rolling' ? draft : (isReplay ? modeTake : null);
      if (track) elapsed = Math.min(elapsed + deltaMs, track.durationMs ?? DIRECTOR_MAX_MS);
      else previewElapsed = Math.min(previewElapsed + deltaMs, 4200);
      const cue = track ? directorCueAt(track, elapsed) : { ...DIRECTOR_DEFAULT_CUE, ...liveCue() };
      const pose = directorLensPose(cue, track ? elapsed - cue.atMs : previewElapsed, yaw);
      target.copy(origin).y += pose.aimHeight;
      const desired = { x: origin.x + pose.x, y: origin.y + pose.y, z: origin.z + pose.z };
      const bounds = getCameraBounds?.();
      const safe = bounds ? boundDirectorLens(target, desired, bounds) : desired;
      camera.position.set(safe.x, safe.y, safe.z);
      camera.lookAt(target);
      if (camera.fov !== pose.fov || camera.near !== .075) {
        camera.fov = pose.fov;
        camera.near = .075;
        camera.updateProjectionMatrix();
      }
      if (cue.lighting === 'natural') lights.removeFromParent();
      else {
        if (!lights.parent) engine.scene.add(lights);
        lights.position.copy(origin);
        lights.rotation.y = yaw;
      }
      if (lastLight !== cue.lighting) {
        [key, fill].forEach((light, i) => {
          const [color, intensity] = LIGHT_RIG[cue.lighting][i];
          light.color.setHex(color);
          light.intensity = intensity;
        });
        lastLight = cue.lighting;
      }
      if (track) {
        activeScore?.update(elapsed);
        meter.value = elapsed;
        if (mode === 'rolling') {
          const second = Math.floor(elapsed / 1000);
          if (second !== lastSecond) {
            note(`Rolling · ${second}s · ${draft.cues.length} camera cues.`);
            lastSecond = second;
          }
          if (elapsed >= DIRECTOR_MAX_MS) finishRoll();
        } else if (elapsed >= track.durationMs) finishReplay(true);
      }
      return true;
    },
    snapshot() {
      return { mode, elapsed, take: lastTake && normalizeDirectorTake(lastTake), current: { ...liveCue() } };
    },
  };
}
