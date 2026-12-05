/** Wave 57 — mocap and WebM recording capability diagnostics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MOCAP_MODEL_URLS,
  formatMocapCapabilities,
  mocapCapabilities,
} from '../src/anim/mocap.js';
import {
  RECORDING_MIME_CANDIDATES,
  formatRecordingCapabilities,
  recordingCapabilityReport,
} from '../src/film/recorder.js';

const camera = { mediaDevices: { getUserMedia() {} } };
const webglCanvas = { getContext: () => ({}) };

test('W3-18 mocap diagnostics distinguish every required capability', () => {
  const ready = mocapCapabilities(camera, {
    isSecureContext: true,
    WebAssembly: {},
    document: { createElement: () => webglCanvas },
  });
  assert.equal(ready.supported, true);
  assert.equal(ready.webgl, true);
  assert.equal(ready.wasm, true);
  assert.equal(ready.checks.find((check) => check.id === 'camera').ok, true);
  assert.equal(ready.models.pose, MOCAP_MODEL_URLS.pose);

  const blocked = mocapCapabilities(camera, {
    isSecureContext: true,
    WebAssembly: null,
    document: { createElement: () => webglCanvas },
  });
  assert.equal(blocked.supported, false);
  assert.match(blocked.reason, /WebAssembly/);
  assert.match(formatMocapCapabilities(blocked), /Mocap unavailable/);

  const noWebgl = mocapCapabilities(camera, {
    isSecureContext: true,
    WebAssembly: {},
    document: { createElement: () => ({ getContext: () => null }) },
  });
  assert.equal(noWebgl.supported, false);
  assert.match(noWebgl.reason, /WebGL/);

  const noCamera = mocapCapabilities({}, { isSecureContext: true });
  assert.equal(noCamera.supported, false);
  assert.match(noCamera.reason, /getUserMedia/);
});

test('W3-49 recording diagnostics report codecs and canvas capture', () => {
  const readyClass = class {
    static isTypeSupported(type) {
      return type === 'video/webm;codecs=vp8';
    }
  };
  const ready = recordingCapabilityReport({
    window: {},
    renderer: { domElement: { captureStream() {} } },
    MediaRecorderClass: readyClass,
  });
  assert.equal(ready.supported, true);
  assert.equal(ready.mediaRecorder, true);
  assert.equal(ready.canvasCapture, true);
  assert.equal(ready.mimeType, 'video/webm;codecs=vp8');
  assert.equal(ready.codecs.length, RECORDING_MIME_CANDIDATES.length);
  assert.equal(ready.codecs.find((codec) => codec.type === 'video/webm').supported, false);
  assert.match(formatRecordingCapabilities(ready), /vp8/);

  const noCanvas = recordingCapabilityReport({ window: {}, renderer: null, MediaRecorderClass: readyClass });
  assert.equal(noCanvas.supported, false);
  assert.match(noCanvas.reason, /canvas/);

  const noRecorder = recordingCapabilityReport({ window: {}, renderer: { domElement: { captureStream() {} } } });
  assert.equal(noRecorder.supported, false);
  assert.match(noRecorder.reason, /MediaRecorder/);
  assert.match(formatRecordingCapabilities(noRecorder), /Recording unavailable/);
});
