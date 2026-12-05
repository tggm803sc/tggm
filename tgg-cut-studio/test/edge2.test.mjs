import test from 'node:test';
import assert from 'node:assert/strict';

test('seeked listener removed on success', async () => {
  global.document = { createElement: () => ({ getContext: () => ({ drawImage(){}, filter:'none', getImageData: () => ({ data: new Uint8ClampedArray(160*90*4).fill(100) }) }) }) };
  let added = 0, removed = 0;
  const video = {
    duration: 2,
    currentTime: 1,
    addEventListener: (ev, cb) => { if (ev==='seeked') { added++; // simulate async seek completion
      setTimeout(() => cb(), 0);
    } },
    removeEventListener: (ev, cb) => { if (ev==='seeked') removed++; },
  };
  const m = await import('../browser-media-analysis.mjs');
  const r = await m.analyzeVideoElement(video);
  assert.equal(video.currentTime, 1);
  assert.ok(added > 0);
  assert.equal(added, removed);
});

test('seeked listener removed on timeout', async () => {
  global.document = { createElement: () => ({ getContext: () => ({ drawImage(){}, filter:'none', getImageData: () => ({ data: new Uint8ClampedArray(160*90*4).fill(100) }) }) }) };
  let added = 0, removed = 0;
  const video = {
    duration: 2,
    currentTime: 1,
    addEventListener: (ev, cb) => { if (ev==='seeked') { added++; /* never call -> timeout */ } },
    removeEventListener: (ev, cb) => { if (ev==='seeked') removed++; },
  };
  const m = await import('../browser-media-analysis.mjs');
  const r = await m.analyzeVideoElement(video);
  assert.equal(video.currentTime, 1);
  assert.ok(added > 0);
  assert.equal(added, removed);
});

test('recorder stop failure rejects finished', async () => {
  global.window = { MediaRecorder: function(stream, opts){ this.state='inactive'; this.start=()=>{this.state='recording';}; this.stop=()=>{ throw new Error('stopfail'); }; this.ondataavailable=null; this.onerror=null; this.onstop=null; } };
  global.MediaRecorder = global.window.MediaRecorder;
  const m = await import('../export-integration.mjs');
  const ctrl = m.exportViaMediaRecorder({}, {});
  ctrl.stop();
  await assert.rejects(ctrl.finished, /stopfail/);
  assert.ok(ctrl);
});
