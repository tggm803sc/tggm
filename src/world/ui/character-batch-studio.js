/**
 * TGG Character Batch Studio — Batch B preview and local library.
 *
 * This is a specification preview: it does not pretend to render a 3D mesh.
 * The module is deliberately isolated from career/player saves.
 */
import {
  CHARACTER_FACTORY_LIMITS,
  createCharacterCandidate,
  generateCharacterBatch,
  changeCharacterWardrobe,
  validateCharacterPackage,
} from '../game/character-factory.js';
import { AVATAR_OUTFITS } from '../game/character-catalog.js';

export const CHARACTER_BATCH_STORE_KEY = 'tgg:character-batch-library:v1';
export const CHARACTER_BATCH_COUNTS = Object.freeze([1, 5, 10, 12]);

export function createBatchPreviewState({ seed = 'tgg-population', count = 10, referenceId = 'green-coat-master' } = {}) {
  if (!CHARACTER_BATCH_COUNTS.includes(Number(count))) {
    throw new RangeError('Choose a batch size of 1, 5, 10 or 12.');
  }
  const stableSeed = String(seed).trim() || 'tgg-population';
  return {
    seed: stableSeed,
    count: Number(count),
    referenceId: String(referenceId || 'green-coat-master'),
    candidates: generateCharacterBatch({ seed: stableSeed, count: Number(count), referenceId }),
    selectedIds: [],
    revision: 0,
  };
}

export function regenerateBatchCandidate(state, characterId) {
  const index = state.candidates.findIndex((item) => item.characterId === characterId);
  if (index < 0) return state;
  const revision = state.revision + 1;
  const current = state.candidates[index];
  const replacement = createCharacterCandidate({
    seed: `${state.seed}:slot:${index + 1}:revision:${revision}`,
    referenceId: state.referenceId,
    role: current.role,
  });
  const candidates = state.candidates.slice();
  candidates[index] = replacement;
  return { ...state, candidates, revision };
}

export function changeBatchCandidateOutfit(state, characterId, outfitId) {
  const index = state.candidates.findIndex((item) => item.characterId === characterId);
  if (index < 0) return { ok: false, state, error: 'unknown_character' };
  const changed = changeCharacterWardrobe(state.candidates[index], outfitId);
  if (!changed.ok) return { ok: false, state, error: changed.error };
  const candidates = state.candidates.slice();
  candidates[index] = changed.character;
  return { ok: true, state: { ...state, candidates } };
}

export function toggleBatchCandidate(state, characterId, checked) {
  if (!state.candidates.some((item) => item.characterId === characterId)) return state;
  const selected = new Set(state.selectedIds);
  if (checked) selected.add(characterId);
  else selected.delete(characterId);
  return { ...state, selectedIds: [...selected] };
}

export function selectedBatchCandidates(state) {
  const selected = new Set(state.selectedIds);
  return state.candidates.filter((item) => selected.has(item.characterId));
}

export function saveCharacterBatch(state, storage = globalThis.localStorage) {
  const selected = selectedBatchCandidates(state);
  if (!selected.length) return { ok: false, error: 'Select at least one character before saving.' };
  const invalid = selected.filter((item) => !validateCharacterPackage(item).ok);
  if (invalid.length) return { ok: false, error: 'One or more selected character specifications failed validation.' };
  const existing = loadCharacterLibrary(storage);
  const byId = new Map(existing.map((item) => [item.characterId, item]));
  selected.forEach((item) => byId.set(item.characterId, item));
  storage.setItem(CHARACTER_BATCH_STORE_KEY, JSON.stringify([...byId.values()]));
  return { ok: true, saved: selected.length, total: byId.size };
}

export function loadCharacterLibrary(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(CHARACTER_BATCH_STORE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => validateCharacterPackage(item).ok);
  } catch {
    return [];
  }
}

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'style') Object.assign(node.style, value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value != null) node.setAttribute(key, String(value));
  });
  children.flat().filter(Boolean).forEach((child) => node.append(child));
  return node;
};

/**
 * Mount an independent batch preview into a supplied host element.
 * onApprove receives validated package specifications; caller owns delivery.
 */
export function mountCharacterBatchStudio(host, { onApprove = () => {} } = {}) {
  if (!host) throw new TypeError('A host element is required.');
  let state = createBatchPreviewState();
  const root = el('section', { className: 'tgg-character-batch', style: { color: 'inherit', display: 'grid', gap: '12px' } });
  const controls = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } });
  const seedInput = el('input', { value: state.seed, 'aria-label': 'Generation seed', style: { minWidth: '150px', padding: '9px' } });
  const countSelect = el('select', { 'aria-label': 'Batch size', style: { padding: '9px' } },
    CHARACTER_BATCH_COUNTS.map((count) => el('option', { value: count, text: String(count), selected: count === state.count ? 'selected' : null })),
  );
  const generateButton = el('button', { type: 'button', text: 'Generate batch' });
  const saveButton = el('button', { type: 'button', text: 'Save selected' });
  const libraryButton = el('button', { type: 'button', text: 'View saved library' });
  const status = el('p', { role: 'status', text: 'Specifications only — 3D mesh generation is a later pipeline stage.' });
  const grid = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: '10px' } });
  controls.append(seedInput, countSelect, generateButton, saveButton, libraryButton);
  root.append(controls, status, grid);
  host.append(root);

  const render = () => {
    grid.replaceChildren();
    state.candidates.forEach((candidate, index) => {
      const selected = state.selectedIds.includes(candidate.characterId);
      const avatar = candidate.identity.avatar;
      const card = el('article', { style: { border: '1px solid #64748b66', borderRadius: '12px', padding: '12px', display: 'grid', gap: '8px', minWidth: '0' } });
      const check = el('input', { type: 'checkbox', 'aria-label': `Select ${candidate.displayName}` });
      check.checked = selected;
      check.addEventListener('change', () => { state = toggleBatchCandidate(state, candidate.characterId, check.checked); });
      const heading = el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
        el('strong', { text: candidate.displayName }),
        check,
      );
      const details = el('p', { text: `${avatar.face} face · ${avatar.skin} skin · ${avatar.hair} hair · ${avatar.bodyType} build` });
      const outfit = el('select', { 'aria-label': `Outfit for ${candidate.displayName}` },
        AVATAR_OUTFITS.map((item) => el('option', { value: item.id, text: item.label, selected: item.id === candidate.wardrobe.outfitId ? 'selected' : null })),
      );
      outfit.addEventListener('change', () => {
        const result = changeBatchCandidateOutfit(state, candidate.characterId, outfit.value);
        if (result.ok) { state = result.state; status.textContent = `Updated clothing for ${candidate.displayName}; identity preserved.`; render(); }
        else status.textContent = 'That outfit could not be applied.';
      });
      const regenerate = el('button', { type: 'button', text: 'Regenerate this person' });
      regenerate.addEventListener('click', () => { state = regenerateBatchCandidate(state, candidate.characterId); render(); });
      const valid = validateCharacterPackage(candidate).ok;
      card.append(heading, details, el('p', { text: `Outfit: ${candidate.wardrobe.outfitLabel}` }), outfit,
        el('small', { text: `ID ${candidate.characterId} · ${valid ? 'specification valid' : 'needs review'}` }), regenerate);
      grid.append(card);
    });
  };

  generateButton.addEventListener('click', () => {
    try {
      state = createBatchPreviewState({ seed: seedInput.value, count: Number(countSelect.value) });
      render();
      status.textContent = `Generated ${state.candidates.length} reproducible character specifications. These are not rendered 3D models yet.`;
    } catch (error) { status.textContent = error.message; }
  });
  saveButton.addEventListener('click', () => {
    try {
      const result = saveCharacterBatch(state);
      status.textContent = result.ok ? `Saved ${result.saved} selected characters. Library total: ${result.total}.` : result.error;
    } catch (error) { status.textContent = `Could not save: ${error.message}`; }
  });
  libraryButton.addEventListener('click', () => {
    const saved = loadCharacterLibrary();
    status.textContent = `Saved character library: ${saved.length} valid specifications.`;
  });
  const approveButton = el('button', { type: 'button', text: 'Send selected for review' });
  approveButton.addEventListener('click', () => {
    const selected = selectedBatchCandidates(state);
    const valid = selected.filter((item) => validateCharacterPackage(item).ok);
    if (!valid.length) { status.textContent = 'Select at least one valid character.'; return; }
    onApprove(valid);
    status.textContent = `Sent ${valid.length} character specifications to the supplied review handler. No World Assets delivery is implied.`;
  });
  controls.append(approveButton);
  render();
  return { element: root, getState: () => state, destroy: () => root.remove() };
}
