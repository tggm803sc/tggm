import test from 'node:test';
import assert from 'node:assert/strict';
import { importVideoMocapTake } from '../src/anim/mocap.js';

test('video mocap requires a selected character before touching browser media APIs', async () => {
  await assert.rejects(
    importVideoMocapTake({ type: 'video/mp4', name: 'take.mp4', size: 1024 }),
    /Select a character/,
  );
});

test('video mocap rejects non-video files before decoding', async () => {
  await assert.rejects(
    importVideoMocapTake({ type: 'image/png', name: 'still.png', size: 1024 }, { character: {} }),
    /Choose an MP4, WebM, MOV or M4V video/,
  );
});

test('video mocap caps local imports at 100 MB before creating object URLs', async () => {
  await assert.rejects(
    importVideoMocapTake({ type: 'video/mp4', name: 'oversized.mp4', size: 100 * 1024 * 1024 + 1 }, { character: {} }),
    /100 MB import limit/,
  );
});
