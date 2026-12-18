import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPEARANCE } from '../src/world/avatar-config.js';
import {
  CHARACTER_BATCH_STORE_KEY,
  buildBatchPreviewAvatar,
  changeBatchCandidateOutfit,
  createBatchPreviewState,
  loadCharacterLibrary,
  regenerateBatchCandidate,
  saveCharacterBatch,
  selectedBatchCandidates,
  toggleBatchCandidate,
} from '../src/world/ui/character-batch-studio.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
  };
}

test('3D preview resolves the selected wardrobe into the live Studio 2026 rig config', () => {
  const state = createBatchPreviewState({ seed: 'live-preview-test', count: 1 });
  const candidate = state.candidates[0];
  const previewAvatar = buildBatchPreviewAvatar(candidate);
  assert.equal(previewAvatar.identityId, 'studio-2026');
  assert.equal(previewAvatar.outfit, candidate.wardrobe.outfitId);
  assert.equal(previewAvatar.name, candidate.displayName);
  assert.deepEqual(previewAvatar.faceRig, candidate.identity.avatar.faceRig);
});

test('batch preview creates the requested number of repeatable specifications', () => {
  const first = createBatchPreviewState({ seed: 'preview-test', count: 10 });
  const second = createBatchPreviewState({ seed: 'preview-test', count: 10 });
  assert.equal(first.candidates.length, 10);
  assert.deepEqual(first.candidates, second.candidates);
  assert.equal(new Set(first.candidates.map((item) => item.characterId)).size, 10);
});

test('one candidate can be regenerated without replacing the other slots', () => {
  let state = createBatchPreviewState({ seed: 'regen-test', count: 5 });
  const untouched = state.candidates[1];
  const originalId = state.candidates[0].characterId;
  state = toggleBatchCandidate(state, originalId, true);
  const next = regenerateBatchCandidate(state, originalId);
  assert.notEqual(next.candidates[0].characterId, originalId);
  assert.deepEqual(next.selectedIds, []);
  assert.deepEqual(next.candidates[1], untouched);
  assert.equal(next.revision, 1);
});

test('wardrobe changes preserve identity and increment package version', () => {
  const state = createBatchPreviewState({ seed: 'wardrobe-test', count: 1 });
  const original = state.candidates[0];
  const targetOutfit = APPEARANCE.outfits.find((item) => item.id !== original.wardrobe.outfitId)?.id;
  assert.ok(targetOutfit, 'a distinct approved outfit should exist');
  const result = changeBatchCandidateOutfit(state, original.characterId, targetOutfit);
  assert.equal(result.ok, true);
  assert.deepEqual(result.state.candidates[0].identity.avatar.faceRig, original.identity.avatar.faceRig);
  assert.equal(result.state.candidates[0].characterId, original.characterId);
  assert.equal(result.state.candidates[0].wardrobe.outfitId, targetOutfit);
  assert.equal(result.state.candidates[0].identity.avatar.outfit, targetOutfit);
  assert.equal(result.state.candidates[0].version, original.version + 1);
});

test('only selected validated characters are saved to the separate library', () => {
  const storage = memoryStorage();
  let state = createBatchPreviewState({ seed: 'save-test', count: 5 });
  state = toggleBatchCandidate(state, state.candidates[0].characterId, true);
  state = toggleBatchCandidate(state, state.candidates[3].characterId, true);
  assert.equal(selectedBatchCandidates(state).length, 2);
  const saved = saveCharacterBatch(state, storage);
  assert.deepEqual(saved, { ok: true, saved: 2, total: 2 });
  assert.equal(loadCharacterLibrary(storage).length, 2);
  assert.ok(storage.getItem(CHARACTER_BATCH_STORE_KEY));
});

test('saving without a selection and unsupported batch sizes are rejected', () => {
  const storage = memoryStorage();
  const state = createBatchPreviewState({ seed: 'empty-save', count: 1 });
  assert.equal(saveCharacterBatch(state, storage).ok, false);
  assert.throws(() => createBatchPreviewState({ seed: 'bad-size', count: 7 }), /batch size/i);
});
