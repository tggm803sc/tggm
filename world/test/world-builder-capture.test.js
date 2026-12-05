/**
 * The capture board: local reference photos for a build. These tests hold the
 * privacy contract (no network primitives in the module), the validation reasons
 * and the immutability of the board.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ACCEPTED_IMAGE_TYPES,
  CAPTURE_PRIVACY,
  CAPTURE_VIEWS,
  MAX_CAPTURE_BYTES,
  MIN_CAPTURE_EDGE,
  attachCapture,
  captureFromJSON,
  captureSummary,
  captureToJSON,
  clearCapture,
  describeCapture,
  emptyBoard,
} from '../src/world/builder/capture.js';

const good = (over = {}) =>
  describeCapture({ name: 'front.jpg', type: 'image/jpeg', size: 2_400_000, width: 3024, height: 4032, ...over });

test('the board is local-only by contract', () => {
  assert.equal(CAPTURE_PRIVACY, 'local-only');
  const source = readFileSync(new URL('../src/world/builder/capture.js', import.meta.url), 'utf8');
  // No upload path, no storage, no form encoding: the bytes stay on the device.
  for (const banned of ['fetch(', 'XMLHttpRequest', 'localStorage', 'FormData', 'WebSocket']) {
    assert.equal(source.includes(banned), false, `capture.js must not contain ${banned}`);
  }
});

test('four named views in capture order', () => {
  assert.deepEqual(
    CAPTURE_VIEWS.map((view) => view.id),
    ['front', 'side', 'rear', 'detail'],
  );
  assert.ok(CAPTURE_VIEWS.every((view) => view.label && view.hint));
  assert.equal(ACCEPTED_IMAGE_TYPES.length, 3);
});

test('a good phone photo becomes a record with derived numbers', () => {
  const result = good();
  assert.equal(result.ok, true);
  assert.equal(result.record.name, 'front.jpg');
  assert.equal(result.record.edge, 3024);
  assert.equal(result.record.megapixels, 12.2);
  assert.match(result.record.note, /Portrait/);
  assert.equal(good().record.size, 2_400_000);
});

test('a wrong mime is refused with the type it actually was', () => {
  const result = good({ type: 'image/gif' });
  assert.equal(result.ok, false);
  assert.match(result.reason, /image\/gif/);
  // A file with no name is still usable; it just gets a placeholder label.
  const unnamed = describeCapture({ type: 'image/jpeg', size: 10, width: 1000, height: 1000 });
  assert.equal(unnamed.ok, true);
  assert.equal(unnamed.record.name, 'Untitled capture');
});

test('an oversize file names both the file size and the limit', () => {
  const result = good({ size: MAX_CAPTURE_BYTES + 1 });
  assert.equal(result.ok, false);
  assert.match(result.reason, /12 MB/);
  assert.equal(good({ size: MAX_CAPTURE_BYTES }).ok, true);
});

test('a small image is refused and quotes the short edge', () => {
  const result = good({ width: MIN_CAPTURE_EDGE - 1, height: 2000 });
  assert.equal(result.ok, false);
  assert.match(result.reason, new RegExp(`${MIN_CAPTURE_EDGE - 1}px`));
  assert.equal(good({ width: MIN_CAPTURE_EDGE, height: 2000 }).ok, true);
});

test('unreadable dimensions are refused rather than guessed', () => {
  assert.equal(describeCapture({ type: 'image/png', size: 1000, width: 0, height: 0 }).ok, false);
  assert.equal(describeCapture({ type: 'image/png', size: 1000 }).ok, false);
});

test('attach and clear return new boards without touching the input', () => {
  const board = emptyBoard();
  const next = attachCapture(board, 'front', good().record);
  assert.equal(board.views.front, null, 'the original board is untouched');
  assert.ok(next.views.front);
  assert.notEqual(next.views, board.views);
  const cleared = clearCapture(next, 'front');
  assert.equal(cleared.views.front, null);
  assert.ok(next.views.front, 'clearing does not mutate the board it was given');
});

test('an unknown view or a rejected record leaves the board unchanged', () => {
  const board = attachCapture(emptyBoard(), 'front', good().record);
  assert.equal(attachCapture(board, 'top', good().record), board);
  assert.equal(attachCapture(board, 'side', { name: 'x', type: 'image/gif' }), board);
  assert.equal(attachCapture(board, 'side', null), board);
  assert.equal(clearCapture(board, 'nope'), board);
});

test('readiness needs the front and the side, not just any two views', () => {
  let board = emptyBoard();
  assert.equal(captureSummary(board).ready, false);
  board = attachCapture(board, 'front', good().record);
  board = attachCapture(board, 'rear', good().record);
  assert.equal(captureSummary(board).ready, false, 'rear alone does not make a set');
  board = attachCapture(board, 'side', good().record);
  const summary = captureSummary(board);
  assert.equal(summary.ready, true);
  assert.equal(summary.filled, 3);
  assert.equal(summary.total, 4);
  assert.deepEqual(summary.missing, ['Detail']);
});

test('guidance is deterministic and only claims what the metadata supports', () => {
  const board = attachCapture(emptyBoard(), 'front', good({ width: 700, height: 1000, size: 500 }).record);
  const first = captureSummary(board);
  const second = captureSummary(board);
  assert.deepEqual(first.guidance, second.guidance);
  assert.ok(first.guidance.some((line) => /side view/i.test(line)), 'the missing side is named');
  assert.ok(first.guidance.some((line) => /700px/.test(line)), 'the short edge is quoted');
  // It has no pixels, so it must never pretend to have judged the photo itself.
  const joined = first.guidance.join(' ').toLowerCase();
  for (const claim of ['lighting is', 'focus is', 'blurry', 'shadow quality']) {
    assert.equal(joined.includes(claim), false, `guidance must not claim ${claim}`);
  }
});

test('a complete set reports complete', () => {
  let board = emptyBoard();
  CAPTURE_VIEWS.forEach((view) => {
    board = attachCapture(board, view.id, good().record);
  });
  const summary = captureSummary(board);
  assert.equal(summary.ready, true);
  assert.equal(summary.filled, 4);
  assert.deepEqual(summary.missing, []);
  assert.ok(summary.guidance.some((line) => /complete/i.test(line)));
});

test('the board round-trips through JSON', () => {
  const board = attachCapture(emptyBoard(), 'front', good().record);
  const parsed = captureFromJSON(captureToJSON(board));
  assert.deepEqual(parsed.views.front, board.views.front);
  assert.equal(parsed.views.side, null);
});

test('garbage JSON yields an empty board instead of throwing', () => {
  for (const input of ['', 'not json', 'null', '[]', '{"views":[]}', '{"views":{"front":{"type":"image/gif"}}}']) {
    const board = captureFromJSON(input);
    assert.deepEqual(board.views.front, null, `input ${input} should be empty`);
  }
  assert.deepEqual(captureFromJSON(undefined), emptyBoard());
});
