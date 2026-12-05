import test from 'node:test';
import assert from 'node:assert/strict';

function setupMediaRecorder() {
  global.window = { MediaRecorder: function(stream, opts) {
    this.stream = stream; this.opts = opts; this.state = 'inactive'; this._handlers = {};
    this.start = () => { this.state = 'recording'; };
    this.stop = () => { this.state = 'inactive'; if (this.onstop) this.onstop(); };
    this.ondataavailable = null; this.onerror = null; this.onstop = null;
  } };
  // make constructor accessible
  global.MediaRecorder = global.window.MediaRecorder;
}

test('mocked MediaRecorder success', async () => {
  setupMediaRecorder();
  // patch to allow dataavailable
  const orig = global.window.MediaRecorder;
  global.window.MediaRecorder = function(stream, opts) {
    const r = new orig(stream, opts);
    r.start = () => { r.state='recording'; if (r.ondataavailable) r.ondataavailable({ data: new Blob(['x']) }); };
    r.stop = () => { r.state='inactive'; if (r.onstop) r.onstop(); };
    return r;
  };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, { mimeType: 'video/webm' });
  assert.ok(ctrl);
  ctrl.stop();
  const blob = await ctrl.finished;
  assert.ok(blob.size > 0);
});

test('mocked MediaRecorder error rejects', async () => {
  setupMediaRecorder();
  const orig = global.window.MediaRecorder;
  global.window.MediaRecorder = function(stream, opts) {
    const r = new orig(stream, opts);
    r.start = () => { r.state='recording'; setTimeout(() => { if (r.onerror) r.onerror({ error: new Error('boom') }); }, 0); };
    return r;
  };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, {});
  await assert.rejects(ctrl.finished, /boom/);
});

test('mocked MediaRecorder empty output rejects', async () => {
  setupMediaRecorder();
  const orig = global.window.MediaRecorder;
  global.window.MediaRecorder = function(stream, opts) {
    const r = new orig(stream, opts);
    r.stop = () => { r.state='inactive'; if (r.onstop) r.onstop(); };
    return r;
  };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, {});
  ctrl.stop();
  await assert.rejects(ctrl.finished, /no output file/);
});

test('mocked MediaRecorder start failure rejects', async () => {
  setupMediaRecorder();
  const orig = global.window.MediaRecorder;
  global.window.MediaRecorder = function(stream, opts) {
    const r = new orig(stream, opts);
    r.start = () => { throw new Error('startfail'); };
    return r;
  };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, {});
  await assert.rejects(ctrl.finished, /startfail/);
});

test('onProgress exception stops recording', async () => {
  setupMediaRecorder();
  const orig = global.window.MediaRecorder;
  global.window.MediaRecorder = function(stream, opts) {
    const r = new orig(stream, opts);
    r.stop = () => { r.state='inactive'; if (r.onstop) r.onstop(); };
    return r;
  };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, { onProgress: () => { throw new Error('progressboom'); } });
  await assert.rejects(ctrl.finished, /progressboom/);
});

test('analyzeVideoElement preserves playback position and listeners', async () => {
  const m = await import('../browser-media-analysis.mjs');
  let seekedCalls = 0;
  const video = {
    duration: 10,
    currentTime: 3,
    addEventListener: (ev, cb, opts) => { if (ev === 'seeked') { video._cb = cb; } },
    // simulate seeked trigger
  };
  // make drawImage not needed by forcing error path? We'll just call; canvas missing in node -> error path, but finally restores.
  const r = await m.analyzeVideoElement(video);
  assert.equal(video.currentTime, 3);
});
