import { gamePrompt, gameConfirm } from '../../ui/game-dialog.js';
/**
 * TGG AVATAR STUDIO — the unified, local-first creation workspace.
 *
 * One shell, seven connected departments sharing one character contract:
 * Portrait Studio, Character Creator (handing off to the full 3D creator),
 * 3D Avatar Workshop, Photo-to-Avatar Assistant, Character Image Lab, Motion &
 * Talking Avatar Studio, and the Identity Library.
 *
 * Everything on this screen runs locally. There is no fetch, no provider, no
 * key and no credits. The optional 3D export uses three's own exporter and the
 * character builder the game already ships.
 */
import { h, openFilePicker } from '../../ui/dom.js';
import {
  APPEARANCE,
  FACE_EXPRESSIONS,
  FACE_RIG_CONTROLS,
  STUDIO_APPEARANCE,
  resolveFaceRig,
  validateAvatarConfig,
} from '../avatar-config.js';
import { openAvatarStudio } from './avatar-studio.js';
import {
  PORTRAIT_BACKGROUNDS,
  PORTRAIT_FRAMINGS,
  PORTRAIT_LIGHTING,
  portraitSvg,
  svgToPngBlob,
} from '../studio/portrait.js';
import { STYLE_PRESETS, applyStylePreset } from '../studio/presets.js';
import {
  addCharacter,
  browserStorage,
  deleteCharacter,
  duplicateCharacter,
  exportCharacter,
  exportLibrary,
  importCharacters,
  loadLibrary,
  mergeCharacters,
  normalizeAvatar,
  renameCharacter,
  restoreCharacterVersion,
  saveLibrary,
  setActiveCharacter,
  updateCharacter,
} from '../studio/identity-store.js';
import {
  adjustImage,
  nearestPaletteEntry,
  removeBackground,
  sampleRegion,
  upscaleImage,
} from '../studio/image-tools.js';
import {
  MOTION_SCENES,
  VISEMES,
  addCue,
  createTimeline,
  moveCue,
  removeCue,
  sampleTimeline,
  sceneTimeline,
  timelineSummary,
} from '../studio/motion.js';
import { EXPORT_PROFILES, downloadUrl, exportAvatarGLB } from '../studio/glb.js';

const DEPARTMENTS = [
  { id: 'portrait', icon: '◐', label: 'Portrait Studio', note: 'Light, frame, export' },
  { id: 'character', icon: '◈', label: 'Character Creator', note: 'Face, body, hair, style' },
  { id: 'workshop', icon: '⬢', label: '3D Workshop', note: 'Rig preview and GLB export' },
  { id: 'photo', icon: '◇', label: 'Photo-to-Avatar', note: 'Manual matching, local only' },
  { id: 'image', icon: '▤', label: 'Image Lab', note: 'Adjust, cut out, resize' },
  { id: 'motion', icon: '▶', label: 'Motion & Talking', note: 'Visemes and capture' },
  { id: 'library', icon: '▣', label: 'Identity Library', note: 'Saved characters' },
];

const STYLE_ID = 'tgg-studio-platform-style';
const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('That image could not be read.'));
    image.src = url;
  });
}

function canvasFor(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d').putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvas;
}

async function fileToImage(file, maxEdge = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const loaded = await loadImage(url);
    const scale = Math.min(1, maxEdge / Math.max(loaded.naturalWidth || 1, loaded.naturalHeight || 1));
    const width = Math.max(1, Math.round(loaded.naturalWidth * scale));
    const height = Math.max(1, Math.round(loaded.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(loaded, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    return { width, height, data: pixels.data };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.tgg-studio {
  position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column;
  background: radial-gradient(120% 80% at 20% 0%, #16202b 0%, #0a0d12 55%, #05070a 100%);
  color: #eef2f6; font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  overflow: hidden;
}
.tgg-studio * { box-sizing: border-box; }
.tgg-studio-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  padding: 18px 22px 12px; border-bottom: 1px solid rgba(124,246,201,.14); flex-wrap: wrap;
}
.tgg-studio-head h1 { margin: 2px 0 4px; font-size: clamp(20px, 3.4vw, 30px); letter-spacing: -.02em; }
.tgg-studio-kicker { color: #7cf6c9; font-size: 11px; letter-spacing: .22em; text-transform: uppercase; }
.tgg-studio-sub { margin: 0; color: #93a0ad; font-size: 12px; max-width: 62ch; }
.tgg-studio-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.tgg-chip {
  font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: #9fb3c4;
  border: 1px solid rgba(255,255,255,.12); border-radius: 999px; padding: 4px 9px; background: rgba(255,255,255,.03);
}
.tgg-chip.good { color: #7cf6c9; border-color: rgba(124,246,201,.4); }
.tgg-chip.warn { color: #f0a35e; border-color: rgba(240,163,94,.4); }
.tgg-studio-head-actions { display: flex; gap: 8px; align-items: center; }
.tgg-studio-body { flex: 1; display: flex; min-height: 0; }
.tgg-rail {
  width: 236px; min-width: 236px; border-right: 1px solid rgba(255,255,255,.08);
  padding: 12px; display: flex; flex-direction: column; gap: 6px; overflow-y: auto;
}
.tgg-rail button {
  display: flex; gap: 10px; align-items: center; width: 100%; min-height: 52px; padding: 9px 11px;
  border: 1px solid transparent; border-radius: 12px; background: transparent; color: #b9c4cf;
  text-align: left; cursor: pointer; font: inherit;
}
.tgg-rail button:hover { background: rgba(255,255,255,.05); color: #fff; }
.tgg-rail button.active { background: linear-gradient(135deg, rgba(124,246,201,.18), rgba(77,232,168,.06)); border-color: rgba(124,246,201,.45); color: #fff; }
.tgg-rail .icon { font-size: 17px; color: #7cf6c9; width: 20px; text-align: center; }
.tgg-rail .label { font-size: 13px; font-weight: 600; display: block; }
.tgg-rail .note { font-size: 10px; color: #7f8d9b; display: block; margin-top: 2px; }
.tgg-rail .rail-foot { margin-top: auto; font-size: 10px; color: #71808f; line-height: 1.5; padding: 10px 4px; }
.tgg-stage { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 18px; min-width: 0; }
.tgg-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: 18px; align-items: start; }
.tgg-panel { background: rgba(255,255,255,.035); border: 1px solid rgba(255,255,255,.08); border-radius: 16px; padding: 14px; min-width: 0; }
.tgg-panel h2 { margin: 0 0 4px; font-size: 17px; }
.tgg-panel h3 { margin: 14px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .1em; color: #9fb0bf; }
.tgg-panel p { margin: 6px 0; color: #93a0ad; font-size: 12px; line-height: 1.5; }
.tgg-preview { display: grid; place-items: center; min-width: 0; }
.tgg-preview svg { width: 100%; max-width: 460px; height: auto; border-radius: 16px; display: block; }
.tgg-preview img, .tgg-preview canvas { max-width: 100%; height: auto; border-radius: 12px; display: block; }
.tgg-btn {
  min-height: 44px; padding: 9px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14);
  background: rgba(255,255,255,.04); color: #eef2f6; font: inherit; font-size: 12px; font-weight: 600;
  cursor: pointer; touch-action: manipulation;
}
.tgg-btn:hover { border-color: rgba(124,246,201,.4); }
.tgg-btn.primary { background: linear-gradient(135deg,#7cf6c9,#4de8a8); color: #06070a; border-color: #7cf6c9; }
.tgg-btn.danger { color: #ff9a9a; border-color: rgba(255,120,120,.35); }
.tgg-btn:disabled { opacity: .45; cursor: not-allowed; }
.tgg-btn.small { min-height: 34px; padding: 5px 9px; font-size: 11px; }
.tgg-row { display: flex; flex-wrap: wrap; gap: 6px; }
.tgg-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.tgg-opt {
  min-height: 38px; padding: 6px 10px; border-radius: 9px; border: 1px solid rgba(255,255,255,.12);
  background: rgba(255,255,255,.03); color: #c7d2dc; font: inherit; font-size: 11px; cursor: pointer;
}
.tgg-opt.active { border-color: #7cf6c9; background: rgba(124,246,201,.14); color: #fff; }
.tgg-field { display: block; margin: 10px 0; }
.tgg-field span { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: #9fb0bf; margin-bottom: 5px; }
.tgg-field input[type="text"], .tgg-field input[type="number"], .tgg-field input[type="range"], .tgg-field select {
  width: 100%; min-height: 40px; padding: 8px 10px; border-radius: 9px; border: 1px solid rgba(255,255,255,.14);
  background: #10151c; color: #eef2f6; font: inherit; font-size: 13px;
}
.tgg-field input[type="range"] { padding: 0; accent-color: #7cf6c9; }
.tgg-range-row { display: grid; grid-template-columns: 1fr 46px; gap: 8px; align-items: center; }
.tgg-value { font-size: 11px; color: #7cf6c9; text-align: right; font-variant-numeric: tabular-nums; }
.tgg-note { border-left: 2px solid rgba(240,163,94,.6); padding: 8px 10px; background: rgba(240,163,94,.06); border-radius: 0 8px 8px 0; font-size: 11px; color: #d9c3ac; line-height: 1.5; }
.tgg-pill { display: inline-block; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14); font-size: 10px; color: #9fb0bf; }
.tgg-list { display: flex; flex-direction: column; gap: 8px; }
.tgg-cue { display: grid; grid-template-columns: 74px 1fr 36px; gap: 6px; align-items: center; }
.tgg-cue input, .tgg-cue select { min-height: 36px; background: #10151c; color: #eef2f6; border-radius: 8px; border: 1px solid rgba(255,255,255,.14); padding: 4px 7px; font: inherit; font-size: 12px; width: 100%; }
.tgg-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
.tgg-card { border: 1px solid rgba(255,255,255,.1); border-radius: 14px; background: rgba(255,255,255,.03); padding: 10px; min-width: 0; }
.tgg-card svg { width: 100%; height: auto; border-radius: 10px; display: block; }
.tgg-card h3 { margin: 8px 0 2px; font-size: 14px; }
.tgg-card .meta { font-size: 10px; color: #8291a0; }
.tgg-card .tgg-actions { margin-top: 8px; }
.tgg-status { font-size: 11px; color: #9fb0bf; min-height: 16px; }
.tgg-status.good { color: #7cf6c9; }
.tgg-status.warn { color: #f0a35e; }
.tgg-status.bad { color: #ff9a9a; }
.tgg-studio-foot {
  display: flex; justify-content: space-between; gap: 12px; align-items: center; flex-wrap: wrap;
  padding: 10px 22px; border-top: 1px solid rgba(255,255,255,.08); background: rgba(5,7,10,.7);
}
.tgg-tabs { display: none; }
@media (max-width: 900px) {
  .tgg-studio-body { flex-direction: column; }
  .tgg-rail {
    width: 100%; min-width: 0; border-right: 0; border-bottom: 1px solid rgba(255,255,255,.08);
    flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 8px 10px; gap: 6px;
  }
  .tgg-rail button { min-width: 132px; width: auto; flex: 0 0 auto; }
  .tgg-rail .rail-foot { display: none; }
  .tgg-grid { grid-template-columns: minmax(0, 1fr); }
  .tgg-stage { padding: 12px; }
  .tgg-studio-head { padding: 14px; }
  .tgg-studio-foot { padding: 10px 14px; }
}
@media (max-width: 520px) {
  .tgg-rail button { min-width: 118px; }
  .tgg-panel { padding: 11px; }
}
`;
  document.head.appendChild(style);
}

/**
 * Open the studio.
 *
 * `avatar` is the appearance to edit (usually the career's current look),
 * `onApply(avatar)` is called when the player explicitly applies a character to
 * the Living City profile; without it the studio is still fully usable and the
 * apply buttons are disabled.
 */
export function openAvatarStudioPlatform({ avatar, save = null, onApply = null, onClose = null } = {}) {
  injectStyles();
  const storage = browserStorage();
  let library = loadLibrary(storage);
  const startAvatar = avatar || library.characters.find((entry) => entry.id === library.activeId)?.avatar;
  let draft = normalizeAvatar(startAvatar || {}, startAvatar?.name);
  // Only continue an existing record when the incoming look is the one that
  // record already holds; otherwise saving must create a new character rather
  // than silently renaming somebody else's.
  const activeRecord = library.characters.find((entry) => entry.id === library.activeId) || null;
  let activeId =
    activeRecord && startAvatar && activeRecord.name === draft.name ? activeRecord.id : null;
  let department = 'portrait';
  let portrait = { background: 'studio', lighting: 'key', framing: 'medium', expression: draft.faceExpression };
  let photo = { image: null, sample: null, filename: '', consented: false };
  let lab = { original: null, image: null, filename: '', adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tolerance: 42 }, lastCut: null };
  let timeline = sceneTimeline('intro');
  let playhead = 0;
  let playing = false;
  let playStarted = 0;
  let playFrame = 0;
  let motionStatus = '';
  let workshopStatus = '';
  let exporting = false;
  let toast = { text: '', tone: '' };
  let motionHook = null;

  const body = h('div', { class: 'tgg-studio-body' });
  const rail = h('nav', { class: 'tgg-rail', 'aria-label': 'Avatar studio departments' });
  const stage = h('main', { class: 'tgg-stage', id: 'tgg-studio-stage' });
  body.append(rail, stage);

  const statusLine = h('p', { class: 'tgg-status', id: 'tgg-studio-status', 'aria-live': 'polite' });
  const nameInput = h('input', {
    type: 'text',
    value: draft.name,
    maxlength: 24,
    'aria-label': 'Character name',
    oninput: (event) => {
      draft = { ...draft, name: event.target.value };
    },
  });

  const overlay = h(
    'div',
    { class: 'tgg-studio', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'TGG Avatar Studio' },
    h(
      'header',
      { class: 'tgg-studio-head' },
      h(
        'div',
        {},
        h('span', { class: 'tgg-studio-kicker', text: 'TGG AVATAR STUDIO' }),
        h('h1', { text: 'One creator. One identity library. Multiple outputs.' }),
        h('p', {
          class: 'tgg-studio-sub',
          text: 'Faces, portraits, 3D characters, photos, images and motion in one local workspace. The core tools run in this browser with no account, key or credit.',
        }),
        h(
          'div',
          { class: 'tgg-studio-chips' },
          h('span', { class: 'tgg-chip good', text: 'Free core' }),
          h('span', { class: 'tgg-chip good', text: 'No API keys' }),
          h('span', { class: 'tgg-chip', text: 'Local-only media' }),
          h('span', { class: 'tgg-chip', id: 'tgg-library-count' }),
        ),
      ),
      h(
        'div',
        { class: 'tgg-studio-head-actions' },
        h(
          'label',
          { class: 'tgg-field', style: { margin: 0, minWidth: '180px' } },
          h('span', { text: 'Character name' }),
          nameInput,
        ),
        h('button', { class: 'tgg-btn', type: 'button', text: 'Close', onclick: () => close() }),
      ),
    ),
    body,
    h(
      'footer',
      { class: 'tgg-studio-foot' },
      h('div', {}, statusLine, h('span', { class: 'tgg-status', id: 'tgg-draft-name', text: '' })),
      h(
        'div',
        { class: 'tgg-row' },
        h('button', { class: 'tgg-btn', type: 'button', text: 'Save to library', onclick: () => saveDraft() }),
        h('button', {
          class: 'tgg-btn primary',
          type: 'button',
          id: 'tgg-apply-career',
          text: 'Apply to career',
          disabled: typeof onApply !== 'function',
          onclick: () => applyActive(),
        }),
      ),
    ),
  );

  function setStatus(text, tone = '') {
    toast = { text, tone };
    statusLine.textContent = text;
    statusLine.className = `tgg-status ${tone}`;
  }

  function persist() {
    const saved = saveLibrary(storage, library);
    library = saved.library;
    if (!saved.ok) setStatus(saved.error, 'warn');
    updateCount();
    return saved.ok;
  }

  function updateCount() {
    const count = overlay.querySelector('#tgg-library-count');
    if (count) count.textContent = `${library.characters.length} saved ${library.characters.length === 1 ? 'character' : 'characters'}`;
    const draftName = overlay.querySelector('#tgg-draft-name');
    if (draftName) draftName.textContent = `Editing: ${draft.name || 'Untitled'}`;
  }

  function characterName() {
    const name = String(nameInput.value || draft.name || '').trim();
    if (name.length < 2) return null;
    return name.slice(0, 24);
  }

  function saveDraft() {
    const name = characterName();
    if (!name) {
      setStatus('A character needs a name of at least two characters.', 'warn');
      return null;
    }
    const result = activeId
      ? updateCharacter(library, activeId, { ...draft, name }, { name })
      : addCharacter(library, { ...draft, name }, { name });
    if (!result.ok) {
      setStatus(result.errors?.[0] || 'That character could not be saved.', 'warn');
      return null;
    }
    library = result.library;
    activeId = result.character?.id || activeId;
    draft = { ...draft, name };
    persist();
    setStatus(`Saved "${name}" to the local identity library.`, 'good');
    render();
    return result.character;
  }

  function applyActive() {
    if (typeof onApply !== 'function') {
      setStatus('Open Avatar Studio from a career to apply a character.', 'warn');
      return;
    }
    const name = characterName();
    if (!name) {
      setStatus('Name the character before applying it.', 'warn');
      return;
    }
    const applied = onApply({ ...draft, name });
    if (applied === false) {
      setStatus('The career refused that appearance.', 'bad');
      return;
    }
    setStatus(`Applied "${name}" to the Living City profile. Career progress was not touched.`, 'good');
  }

  function openCreator() {
    openAvatarStudio({
      avatar: draft,
      onSave: (next) => {
        draft = normalizeAvatar(next, next?.name || draft.name);
        portrait.expression = draft.faceExpression;
        nameInput.value = draft.name;
        setStatus('Appearance updated from the 3D creator.', 'good');
        render();
      },
    });
  }

  function optionRow(entries, active, onPick, key) {
    return h(
      'div',
      { class: 'tgg-row' },
      entries.map((entry) =>
        h('button', {
          class: `tgg-opt ${entry.id === active ? 'active' : ''}`,
          type: 'button',
          text: entry.label,
          'data-key': key,
          onclick: () => onPick(entry.id),
        }),
      ),
    );
  }

  function set(patch) {
    draft = { ...draft, ...patch };
    render();
  }

  function portraitMarkup(options = {}) {
    return portraitSvg(draft, {
      background: portrait.background,
      lighting: portrait.lighting,
      framing: portrait.framing,
      expression: options.expression || portrait.expression || draft.faceExpression,
      viseme: options.viseme || null,
      name: draft.name,
    });
  }

  function previewPanel(extra = null) {
    const host = h('div', { class: 'tgg-preview' });
    host.innerHTML = portraitMarkup();
    return h('div', { class: 'tgg-panel' }, host, extra);
  }

  /* ------------------------------------------------------------ portrait --- */

  function portraitDepartment() {
    const host = h('div', { class: 'tgg-preview' });
    host.innerHTML = portraitMarkup();
    const controls = h(
      'div',
      { class: 'tgg-panel' },
      h('h2', { text: 'Portrait Studio' }),
      h('p', { text: 'Compose a headshot from the saved character. The drawing uses the same parameters as the 3D body; it is a render, not a generated photo.' }),
      h('h3', { text: 'Background' }),
      optionRow(PORTRAIT_BACKGROUNDS, portrait.background, (id) => {
        portrait = { ...portrait, background: id };
        render();
      }, 'background'),
      h('h3', { text: 'Lighting' }),
      optionRow(PORTRAIT_LIGHTING, portrait.lighting, (id) => {
        portrait = { ...portrait, lighting: id };
        render();
      }, 'lighting'),
      h('h3', { text: 'Framing' }),
      optionRow(PORTRAIT_FRAMINGS, portrait.framing, (id) => {
        portrait = { ...portrait, framing: id };
        render();
      }, 'framing'),
      h('h3', { text: 'Expression' }),
      optionRow(FACE_EXPRESSIONS, portrait.expression || draft.faceExpression, (id) => {
        draft = { ...draft, faceExpression: id };
        portrait = { ...portrait, expression: id };
        render();
      }, 'expression'),
      h('h3', { text: 'Export' }),
      h('p', { text: 'PNG, 1200 × 1440. Transparent background is available above.' }),
      h(
        'div',
        { class: 'tgg-actions' },
        h('button', {
          class: 'tgg-btn primary',
          type: 'button',
          text: 'Export PNG',
          onclick: async (event) => {
            const button = event.currentTarget;
            button.disabled = true;
            try {
              const blob = await svgToPngBlob(portraitMarkup(), { width: 1200, height: 1440 });
              download(blob, `${(draft.name || 'tgg-character').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-portrait.png`);
              setStatus('Portrait exported as PNG.', 'good');
            } catch (error) {
              setStatus(error.message, 'bad');
            } finally {
              button.disabled = false;
            }
          },
        }),
        h('button', { class: 'tgg-btn', type: 'button', text: 'Save to library', onclick: () => saveDraft() }),
        h('button', { class: 'tgg-btn', type: 'button', text: 'Open 3D creator', onclick: () => openCreator() }),
      ),
      h('div', { class: 'tgg-note', text: 'An ordinary filter is not AI generation, and this panel does not call one. The portrait is vector geometry drawn from your saved appearance.' }),
    );
    return h('div', { class: 'tgg-grid' }, h('div', { class: 'tgg-panel' }, host), controls);
  }

  /* ----------------------------------------------------------- character --- */

  function characterDepartment() {
    const sliders = h('div', {});
    const rig = resolveFaceRig(draft);
    const rigGroups = [
      ['Face structure', ['jawWidth', 'cheek', 'foreheadWidth', 'foreheadHeight', 'chinWidth', 'chinHeight']],
      ['Eyes and brows', ['eyeSpacing', 'eyeSize', 'eyeAngle']],
      ['Nose', ['noseLength', 'noseWidth', 'noseBridgeWidth', 'noseTipWidth', 'noseTipHeight', 'nostrilWidth']],
      ['Mouth', ['mouthWidth', 'lipThickness', 'upperLipHeight', 'lowerLipHeight', 'smileWidth']],
      ['Ears and hairline', ['earSize', 'earAngle', 'earProtrusion', 'hairline']],
    ];
    rigGroups.forEach(([label, keys]) => {
      sliders.appendChild(h('h3', { text: label }));
      keys.forEach((key) => {
        const control = FACE_RIG_CONTROLS[key];
        const value = rig[key];
        const out = h('span', { class: 'tgg-value', text: value.toFixed(2) });
        sliders.appendChild(
          h(
            'label',
            { class: 'tgg-field' },
            h('span', { text: control.label }),
            h(
              'div',
              { class: 'tgg-range-row' },
              h('input', {
                type: 'range',
                min: control.min,
                max: control.max,
                step: control.step,
                value,
                oninput: (event) => {
                  const next = Number(event.target.value);
                  out.textContent = next.toFixed(2);
                  draft = { ...draft, faceRig: { ...resolveFaceRig(draft), [key]: next } };
                  const host = stage.querySelector('.tgg-preview');
                  if (host) host.innerHTML = portraitMarkup();
                },
              }),
              out,
            ),
          ),
        );
      });
    });

    const host = h('div', { class: 'tgg-preview' });
    host.innerHTML = portraitMarkup();
    return h(
      'div',
      { class: 'tgg-grid' },
      h(
        'div',
        { class: 'tgg-panel' },
        host,
        h('div', { class: 'tgg-actions' },
          h('button', { class: 'tgg-btn', type: 'button', text: 'Open full 3D creator', onclick: () => openCreator() }),
          h('button', { class: 'tgg-btn primary', type: 'button', text: 'Save to library', onclick: () => saveDraft() }),
        ),
        h('div', { class: 'tgg-note', text: `The full creator exposes all ${Object.keys(FACE_RIG_CONTROLS).length} continuous face controls plus the licensed identities on a live 3D preview. Sliders here update the portrait immediately and are saved with the character.` }),
      ),
      h(
        'div',
        { class: 'tgg-panel' },
        h('h2', { text: 'Character Creator' }),
        h('p', { text: 'Style presets are curated parameter sets. They change shape, finish and wardrobe — they are not a different renderer.' }),
        h('h3', { text: 'Style preset' }),
        optionRow(STYLE_PRESETS, '', (id) => {
          const result = applyStylePreset(draft, id);
          if (!result.ok) {
            setStatus(result.errors?.[0] || 'That preset could not be applied.', 'warn');
            return;
          }
          draft = result.avatar;
          portrait.expression = draft.faceExpression;
          setStatus(`${result.preset.label} preset applied.`, 'good');
          render();
        }, 'preset'),
        h('h3', { text: 'Face shape' }),
        optionRow(STUDIO_APPEARANCE.face, draft.face, (id) => set({ face: id }), 'face'),
        h('h3', { text: 'Eyes' }),
        optionRow(STUDIO_APPEARANCE.eyes, draft.eyes, (id) => set({ eyes: id }), 'eyes'),
        h('h3', { text: 'Brows' }),
        optionRow(STUDIO_APPEARANCE.brow, draft.brow, (id) => set({ brow: id }), 'brow'),
        h('h3', { text: 'Skin finish' }),
        optionRow(STUDIO_APPEARANCE.skinFinish, draft.skinFinish, (id) => set({ skinFinish: id }), 'finish'),
        h('h3', { text: 'Skin tone' }),
        optionRow(APPEARANCE.skinTones, draft.skin, (id) => set({ skin: id }), 'skin'),
        h('h3', { text: 'Hair' }),
        optionRow(APPEARANCE.hairStyles, draft.hair, (id) => set({ hair: id }), 'hair'),
        h('h3', { text: 'Hair colour' }),
        optionRow(APPEARANCE.hairColors, draft.hairColor, (id) => set({ hairColor: id }), 'hairColor'),
        h('h3', { text: 'Outfit' }),
        optionRow(APPEARANCE.outfits, draft.outfit, (id) => set({ outfit: id }), 'outfit'),
        h('h3', { text: 'Accessory' }),
        optionRow(APPEARANCE.accessories, draft.accessory, (id) => set({ accessory: id }), 'accessory'),
        h('h3', { text: 'Body' }),
        optionRow(APPEARANCE.bodyTypes, draft.bodyType, (id) => set({ bodyType: id }), 'body'),
        h('h3', {
          text: `${Object.keys(FACE_RIG_CONTROLS).length} face controls`,
        }),
        sliders,
        h('div', { class: 'tgg-note', text: 'Licensed identities (Casual Man, Quaternius) use authored faces with no face rig. Choose the Studio 2026 body in the full creator to use these controls on the 3D model.' }),
      ),
    );
  }

  /* ------------------------------------------------------------ workshop --- */

  function workshopDepartment() {
    const profile = h('select', {}, EXPORT_PROFILES.map((entry) => h('option', { value: entry.id, text: entry.label })));
    const log = h('pre', {
      class: 'tgg-status',
      style: { whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace, monospace', minHeight: '64px' },
      text: workshopStatus || 'No export yet. The exporter builds the same procedural character the street renders.',
    });
    const verify = h('p', { class: 'tgg-status', text: '' });
    return h(
      'div',
      { class: 'tgg-grid' },
      previewPanel(h('p', { text: 'The 3D Workshop exports the procedural Studio 2026 body. Licensed GLB bodies remain game assets and are not redistributed by the studio.' })),
      h(
        'div',
        { class: 'tgg-panel' },
        h('h2', { text: '3D Avatar Workshop' }),
        h('p', { text: 'Rig preview, quality profiles and GLB export. The exporter writes the character you built; it does not download a model.' }),
        h(
          'label',
          { class: 'tgg-field' },
          h('span', { text: 'Quality profile' }),
          profile,
        ),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', {
            class: 'tgg-btn primary',
            type: 'button',
            id: 'tgg-export-glb',
            text: exporting ? 'Exporting…' : 'Export GLB',
            disabled: exporting,
            onclick: async (event) => {
              const button = event.currentTarget;
              exporting = true;
              button.disabled = true;
              button.textContent = 'Exporting…';
              setStatus('Building the character and writing GLB…');
              try {
                const result = await exportAvatarGLB(draft, { profile: profile.value, name: draft.name });
                if (!result.ok) {
                  workshopStatus = result.error || result.errors?.join('\n') || 'Export failed.';
                  setStatus(workshopStatus, 'bad');
                  log.textContent = workshopStatus;
                  verify.textContent = '';
                  return;
                }
                const bytes = result.buffer.byteLength;
                workshopStatus = `Wrote ${result.filename} · ${(bytes / 1024).toFixed(0)} KB · ${result.meshes} mesh${result.meshes === 1 ? '' : 'es'} · ${result.triangles.toLocaleString('en-US')} tris`;
                log.textContent = workshopStatus;
                verify.textContent = `Re-read as GLB ${result.version}, scene ${result.scenes > 0 ? 'present' : 'missing'}, ${result.materials} material${result.materials === 1 ? '' : 's'}, ${result.animations} animation${result.animations === 1 ? '' : 's'}.`;
                const url = downloadUrl(result.buffer);
                const link = h('a', { href: url, download: result.filename });
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 2000);
                setStatus(`GLB exported and re-opened successfully (${(bytes / 1024).toFixed(0)} KB).`, 'good');
              } catch (error) {
                workshopStatus = error.message;
                log.textContent = workshopStatus;
                setStatus(workshopStatus, 'bad');
              } finally {
                exporting = false;
                if (button.isConnected) {
                  button.disabled = false;
                  button.textContent = 'Export GLB';
                }
              }
            },
          }),
          h('button', { class: 'tgg-btn', type: 'button', text: 'Open 3D creator', onclick: () => openCreator() }),
          h('button', { class: 'tgg-btn', type: 'button', text: 'Save to library', onclick: () => saveDraft() }),
        ),
        log,
        verify,
        h('h3', { text: 'Scope' }),
        h('p', { text: 'Implemented: procedural body export with PBR materials, generated skin and hair maps, and a verified GLB container. Prototype-only: an authored humanoid base mesh with authored facial blendshapes and LODs; the project ships licensed Quaternius and CC0 bodies but does not relicense them as studio exports.' }),
        h('p', { text: 'FBX, OBJ and VRM are not implemented. The export path is one function, so an open-source exporter can be added without changing the creator.' }),
      ),
    );
  }

  /* --------------------------------------------------------------- photo --- */

  function photoDepartment() {
    const preview = h('div', { class: 'tgg-preview' });
    const canvas = h('canvas', { style: { maxWidth: '100%', borderRadius: '12px', cursor: 'crosshair' } });
    const sampleOut = h('p', { class: 'tgg-status', text: photo.sample ? `Sampled ${photo.sample.hex}` : 'No colour sampled yet.' });
    if (photo.image) {
      canvas.width = photo.image.width;
      canvas.height = photo.image.height;
      canvas.getContext('2d').putImageData(new ImageData(photo.image.data, photo.image.width, photo.image.height), 0, 0);
      preview.appendChild(canvas);
    } else {
      preview.appendChild(h('p', { class: 'tgg-status', text: 'Import a photo to use as a private reference.' }));
    }
    const consent = h('input', {
      type: 'checkbox',
      checked: photo.consented,
      onchange: (event) => {
        photo.consented = event.target.checked;
      },
    });
    const pickPhoto = () =>
      openFilePicker({
        accept: IMAGE_TYPES,
        onFiles: async ([file]) => {
          if (!photo.consented) {
            setStatus('Confirm you have the right to use this photo before importing it.', 'warn');
            return;
          }
          try {
            photo.image = await fileToImage(file);
            photo.filename = file.name;
            photo.sample = null;
            setStatus('Photo loaded locally. It is not uploaded anywhere.', 'good');
            render();
          } catch (error) {
            setStatus(error.message, 'bad');
          }
        },
      });

    canvas.addEventListener?.('click', (event) => {
      if (!photo.image) return;
      const rect = canvas.getBoundingClientRect();
      const x = Math.round(((event.clientX - rect.left) / rect.width) * photo.image.width);
      const y = Math.round(((event.clientY - rect.top) / rect.height) * photo.image.height);
      photo.sample = sampleRegion(photo.image, x, y, 6);
      sampleOut.textContent = `Sampled ${photo.sample.hex} at ${x}, ${y}.`;
      const skin = nearestPaletteEntry(photo.sample.hex, APPEARANCE.skinTones);
      const hair = nearestPaletteEntry(photo.sample.hex, APPEARANCE.hairColors);
      setStatus(`Closest palette tones — skin: ${skin?.label || 'n/a'}, hair: ${hair?.label || 'n/a'}.`, 'good');
      render();
    });

    const skinMatch = photo.sample ? nearestPaletteEntry(photo.sample.hex, APPEARANCE.skinTones) : null;
    const hairMatch = photo.sample ? nearestPaletteEntry(photo.sample.hex, APPEARANCE.hairColors) : null;
    return h(
      'div',
      { class: 'tgg-grid' },
      h('div', { class: 'tgg-panel' }, preview, sampleOut),
      h(
        'div',
        { class: 'tgg-panel' },
        h('h2', { text: 'Photo-to-Avatar Assistant' }),
        h('p', { text: 'Match a portrait by hand: sample the photo, then move the matching controls. No landmark model, segmentation or cloud inference is included in this build.' }),
        h('label', { class: 'tgg-row', style: { alignItems: 'center', gap: '8px' } }, consent, h('span', { text: 'I have the right to use this photo, and I understand it stays in this browser tab.' })),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', { class: 'tgg-btn primary', type: 'button', text: photo.image ? 'Replace photo' : 'Import photo', onclick: pickPhoto }),
          h('button', {
            class: 'tgg-btn danger',
            type: 'button',
            text: 'Delete photo',
            disabled: !photo.image,
            onclick: () => {
              photo = { image: null, sample: null, filename: '', consented: photo.consented };
              setStatus('Photo deleted from memory.', 'good');
              render();
            },
          }),
        ),
        h('p', { text: photo.image ? `${photo.filename} · ${photo.image.width} × ${photo.image.height}` : 'No photo in memory.' }),
        h('h3', { text: 'Guided match' }),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: skinMatch ? `Use ${skinMatch.label} skin` : 'Use skin tone',
            disabled: !skinMatch,
            onclick: () => {
              set({ skin: skinMatch.id });
              setStatus(`Skin tone set to ${skinMatch.label}.`, 'good');
            },
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: hairMatch ? `Use ${hairMatch.label} hair` : 'Use hair colour',
            disabled: !hairMatch,
            onclick: () => {
              set({ hairColor: hairMatch.id });
              setStatus(`Hair colour set to ${hairMatch.label}.`, 'good');
            },
          }),
          h('button', { class: 'tgg-btn', type: 'button', text: 'Open 3D creator', onclick: () => openCreator() }),
        ),
        h('h3', { text: 'Face shape hint' }),
        h('p', { text: 'Compare the jaw, forehead and chin in the photo with the shape buttons in the Character Creator. The tool does not guess from the image.' }),
        h('div', { class: 'tgg-note', text: 'A local open-source landmark model is not bundled. If one is added later it must be license-checked, downloaded only with explicit consent, and run on this device.' }),
      ),
    );
  }

  /* ----------------------------------------------------------- image lab --- */

  function imageLabDepartment() {
    const preview = h('div', { class: 'tgg-preview' });
    const canvas = lab.image ? canvasFor(lab.image) : null;
    if (canvas) preview.appendChild(canvas);
    else preview.appendChild(h('p', { class: 'tgg-status', text: 'Import an image to adjust it offline.' }));
    const values = lab.adjustments;
    const painted = () => {
      if (!lab.original || !canvas) return;
      let next = adjustImage(lab.original, values);
      if (lab.lastCut) next = removeBackground(next, { tolerance: values.tolerance }).image;
      lab.image = next;
      canvas.width = next.width;
      canvas.height = next.height;
      canvas.getContext('2d').putImageData(new ImageData(next.data, next.width, next.height), 0, 0);
    };
    const slider = (key, label, min, max) =>
      h(
        'label',
        { class: 'tgg-field' },
        h('span', { text: `${label} · ${values[key]}` }),
        h('input', {
          type: 'range',
          min,
          max,
          step: 1,
          value: values[key],
          oninput: (event) => {
            values[key] = Number(event.target.value);
            event.target.parentElement.querySelector('span').textContent = `${label} · ${values[key]}`;
            painted();
          },
        }),
      );

    return h(
      'div',
      { class: 'tgg-grid' },
      h('div', { class: 'tgg-panel' }, preview, h('p', { class: 'tgg-status', text: lab.image ? `${lab.filename || 'image'} · ${lab.image.width} × ${lab.image.height}` : '' })),
      h(
        'div',
        { class: 'tgg-panel' },
        h('h2', { text: 'Character Image Lab' }),
        h('p', { text: 'Non-AI adjustments, backdrop removal and resampling. These operations change the pixels you imported; they do not generate new content.' }),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', {
            class: 'tgg-btn primary',
            type: 'button',
            text: lab.image ? 'Replace image' : 'Import image',
            onclick: () =>
              openFilePicker({
                accept: IMAGE_TYPES,
                onFiles: async ([file]) => {
                  try {
                    const image = await fileToImage(file);
                    lab = { original: image, image, filename: file.name, adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tolerance: 42 }, lastCut: null };
                    setStatus('Image loaded locally.', 'good');
                    render();
                  } catch (error) {
                    setStatus(error.message, 'bad');
                  }
                },
              }),
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: 'Remove background',
            disabled: !lab.image,
            onclick: () => {
              if (!lab.original) return;
              const cut = removeBackground(adjustImage(lab.original, values), { tolerance: values.tolerance });
              lab.lastCut = cut;
              lab.image = cut.image;
              setStatus(`Removed ${cut.percent}% of the image (backdrop ${cut.background}).`, 'good');
              render();
            },
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: 'Upscale 2×',
            disabled: !lab.image,
            onclick: () => {
              if (!lab.image) return;
              lab.image = upscaleImage(lab.image, 2);
              lab.original = lab.image;
              lab.lastCut = null;
              setStatus(`Resampled to ${lab.image.width} × ${lab.image.height}. Interpolation only — no invented detail.`, 'good');
              render();
            },
          }),
        ),
        slider('brightness', 'Brightness', -100, 100),
        slider('contrast', 'Contrast', -100, 100),
        slider('saturation', 'Saturation', -100, 100),
        slider('warmth', 'Warmth', -100, 100),
        slider('tolerance', 'Backdrop tolerance', 4, 120),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', {
            class: 'tgg-btn primary',
            type: 'button',
            text: 'Download PNG',
            disabled: !lab.image,
            onclick: () => {
              const canvas = canvasFor(lab.image);
              canvas.toBlob((blob) => {
                if (!blob) {
                  setStatus('PNG encoding failed.', 'bad');
                  return;
                }
                download(blob, `${(lab.filename || 'tgg-image').replace(/\.[^.]+$/, '')}-lab.png`);
                setStatus('Image exported as PNG.', 'good');
              }, 'image/png');
            },
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: 'Reset',
            disabled: !lab.original,
            onclick: () => {
              lab.image = lab.original;
              lab.lastCut = null;
              lab.adjustments = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tolerance: 42 };
              setStatus('Adjustments reset.', 'good');
              render();
            },
          }),
          h('button', {
            class: 'tgg-btn danger',
            type: 'button',
            text: 'Delete image',
            disabled: !lab.image,
            onclick: () => {
              lab = { original: null, image: null, filename: '', adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tolerance: 42 }, lastCut: null };
              setStatus('Image deleted from memory.', 'good');
              render();
            },
          }),
        ),
        h('div', { class: 'tgg-note', text: 'Backdrop removal is a border-colour flood fill. It works on flat backgrounds; hair, glass and busy scenes need a real segmentation model, which is optional, local-only and not bundled.' }),
      ),
    );
  }

  /* -------------------------------------------------------------- motion --- */

  function motionDepartment() {
    const host = h('div', { class: 'tgg-preview', id: 'tgg-motion-preview' });
    host.innerHTML = portraitMarkup({ expression: timeline.expression, viseme: sampleTimeline(timeline, playhead) });
    const summary = timelineSummary(timeline);
    const cueRows = h('div', { class: 'tgg-list' });
    timeline.cues.forEach((cue, index) => {
      cueRows.appendChild(
        h(
          'div',
          { class: 'tgg-cue' },
          h('input', {
            type: 'number',
            min: 0,
            max: timeline.duration,
            step: 0.05,
            value: cue.at,
            'aria-label': `Cue ${index + 1} time`,
            onchange: (event) => {
              const moved = moveCue(timeline, index, Number(event.target.value));
              if (moved.ok) {
                timeline = moved.timeline;
                render();
              }
            },
          }),
          h(
            'select',
            {
              'aria-label': `Cue ${index + 1} viseme`,
              onchange: (event) => {
                const next = VISEMES.find((entry) => entry.id === event.target.value);
                if (!next) return;
                timeline = createTimeline({ ...timeline, cues: timeline.cues.map((c, i) => (i === index ? { ...c, viseme: next.id } : c)) });
                render();
              },
            },
            VISEMES.map((entry) => h('option', { value: entry.id, text: `${entry.id} — ${entry.label}`, selected: entry.id === cue.viseme })),
          ),
          h('button', {
            class: 'tgg-btn small danger',
            type: 'button',
            text: '✕',
            'aria-label': `Remove cue ${index + 1}`,
            onclick: () => {
              const removed = removeCue(timeline, index);
              if (removed.ok) {
                timeline = removed.timeline;
                render();
              }
            },
          }),
        ),
      );
    });

    motionHook = {
      tick(dt) {
        if (!playing) return;
        playhead += dt;
        if (playhead > timeline.duration) {
          playhead = 0;
        }
        const preview = stage.querySelector('#tgg-motion-preview');
        if (preview) preview.innerHTML = portraitMarkup({ expression: timeline.expression, viseme: sampleTimeline(timeline, playhead) });
        const readout = stage.querySelector('#tgg-motion-time');
        if (readout) readout.textContent = `${playhead.toFixed(2)}s / ${timeline.duration.toFixed(2)}s`;
      },
    };

    function addAtPlayhead() {
      const next = addCue(timeline, { at: playhead, viseme: 'AA' });
      if (next.ok) {
        timeline = next.timeline;
        setStatus(`Cue added at ${playhead.toFixed(2)}s.`, 'good');
        render();
      } else {
        setStatus(next.errors[0], 'warn');
      }
    }

    return h(
      'div',
      { class: 'tgg-grid' },
      h(
        'div',
        { class: 'tgg-panel' },
        host,
        h('p', { class: 'tgg-status', id: 'tgg-motion-time', text: `${playhead.toFixed(2)}s / ${timeline.duration.toFixed(2)}s` }),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', {
            class: 'tgg-btn primary',
            type: 'button',
            text: playing ? 'Pause' : 'Play preview',
            onclick: () => {
              playing = !playing;
              render();
            },
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: 'Stop',
            onclick: () => {
              playing = false;
              playhead = 0;
              render();
            },
          }),
          h('button', {
            class: 'tgg-btn',
            type: 'button',
            text: 'Capture video',
            disabled: typeof MediaRecorder === 'undefined',
            onclick: () => captureMotion(),
          }),
        ),
        h('p', { class: 'tgg-status', text: motionStatus }),
        h('div', { class: 'tgg-note', text: 'Visemes are placed by hand. Audio analysis, automatic phoneme recognition and voice cloning are not implemented, and the studio does not claim them.' }),
      ),
      h(
        'div',
        { class: 'tgg-panel' },
        h('h2', { text: 'Motion & Talking Avatar' }),
        h('p', { text: `${summary.cues} cues · ${summary.duration}s · ${summary.valid ? 'valid' : 'check the timeline'}` }),
        h(
          'label',
          { class: 'tgg-field' },
          h('span', { text: 'Scene preset' }),
          h(
            'select',
            {
              onchange: (event) => {
                timeline = sceneTimeline(event.target.value);
                playhead = 0;
                render();
              },
            },
            MOTION_SCENES.map((scene) => h('option', { value: scene.id, text: scene.label })),
          ),
        ),
        h(
          'div',
          { class: 'tgg-row' },
          h(
            'label',
            { class: 'tgg-field', style: { flex: '1 1 120px' } },
            h('span', { text: 'Duration (seconds)' }),
            h('input', {
              type: 'number',
              min: 0.5,
              max: 120,
              step: 0.5,
              value: timeline.duration,
              onchange: (event) => {
                timeline = createTimeline({ ...timeline, duration: Number(event.target.value) });
                render();
              },
            }),
          ),
          h(
            'label',
            { class: 'tgg-field', style: { flex: '1 1 140px' } },
            h('span', { text: 'Expression' }),
            h(
              'select',
              {
                onchange: (event) => {
                  timeline = createTimeline({ ...timeline, expression: event.target.value });
                  render();
                },
              },
              FACE_EXPRESSIONS.map((entry) => h('option', { value: entry.id, text: entry.label, selected: entry.id === timeline.expression })),
            ),
          ),
        ),
        h(
          'div',
          { class: 'tgg-actions' },
          h('button', { class: 'tgg-btn', type: 'button', text: `Add cue at ${playhead.toFixed(2)}s`, onclick: addAtPlayhead }),
          h('button', { class: 'tgg-btn', type: 'button', text: 'Export still frame', onclick: () => exportMotionStill() }),
        ),
        h('h3', { text: 'Cues' }),
        timeline.cues.length ? cueRows : h('p', { class: 'tgg-status', text: 'No cues yet. Add one at the playhead.' }),
        h('div', { class: 'tgg-note', text: 'The 3D creator has its own talk and expression preview. This timeline is the manual lip-sync plan; the capture records the portrait preview exactly as it plays.' }),
      ),
    );
  }

  async function exportMotionStill() {
    try {
      const svg = portraitMarkup({ expression: timeline.expression, viseme: sampleTimeline(timeline, playhead) });
      const blob = await svgToPngBlob(svg, { width: 1200, height: 1440 });
      download(blob, `${(draft.name || 'tgg-character').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-frame.png`);
      setStatus('Still frame exported.', 'good');
    } catch (error) {
      setStatus(error.message, 'bad');
    }
  }

  /**
   * Record the portrait preview to WebM.
   *
   * This is a real capture of the frames the studio draws, not an AI video
   * model. MediaRecorder and canvas capture are required; where they are absent
   * the button is disabled rather than pretending a file was produced.
   */
  async function captureMotion() {
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      setStatus('This browser cannot capture video.', 'warn');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 540;
    canvas.height = 648;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setStatus('This browser has no 2D canvas.', 'warn');
      return;
    }
    const mime = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
    let recorder;
    try {
      const stream = canvas.captureStream(12);
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch (error) {
      setStatus(`Video capture is unavailable: ${error.message}`, 'warn');
      return;
    }
    const chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data?.size) chunks.push(event.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });
    const duration = Math.min(8, Math.max(1, timeline.duration));
    const fps = 12;
    motionStatus = 'Recording preview…';
    setStatus('Recording the portrait preview…');
    recorder.start();
    for (let frame = 0; frame < Math.ceil(duration * fps); frame += 1) {
      const t = frame / fps;
      const svg = portraitMarkup({ expression: timeline.expression, viseme: sampleTimeline(timeline, t) });
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const image = await loadImage(url);
        ctx.fillStyle = '#0a0d12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      } catch {
        /* A dropped frame is better than aborting the recording. */
      } finally {
        URL.revokeObjectURL(url);
      }
      await sleep(1000 / fps);
    }
    recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type: mime || 'video/webm' });
    const extension = (mime || '').includes('mp4') ? 'mp4' : 'webm';
    motionStatus = `Recorded ${(blob.size / 1024).toFixed(0)} KB of ${extension} from ${Math.ceil(duration * fps)} frames.`;
    if (blob.size) {
      download(blob, `${(draft.name || 'tgg-character').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-talking.${extension}`);
      setStatus('Talking-avatar preview captured.', 'good');
    } else {
      setStatus('The browser produced no video data.', 'warn');
    }
    render();
  }

  /* ------------------------------------------------------------- library --- */

  function libraryDepartment() {
    const cards = h('div', { class: 'tgg-cards' });
    if (!library.characters.length) {
      cards.appendChild(h('p', { class: 'tgg-status', text: 'No saved characters yet. Build a look, name it, then save it here.' }));
    }
    library.characters.forEach((character) => {
      const thumb = h('div', {});
      thumb.innerHTML = portraitSvg(character.avatar, { background: 'charcoal', lighting: 'key', framing: 'close', name: character.name });
      cards.appendChild(
        h(
          'article',
          { class: 'tgg-card' },
          thumb,
          h('h3', { text: character.name }),
          h('p', { class: 'meta', text: `${character.versions.length} version${character.versions.length === 1 ? '' : 's'} · ${character.tags.length ? character.tags.join(', ') : 'no tags'}` }),
          h(
            'div',
            { class: 'tgg-actions' },
            h('button', {
              class: 'tgg-btn small primary',
              type: 'button',
              text: 'Edit',
              onclick: () => {
                draft = normalizeAvatar(character.avatar, character.name);
                activeId = character.id;
                portrait.expression = draft.faceExpression;
                nameInput.value = draft.name;
                department = 'portrait';
                setStatus(`Editing "${character.name}".`, 'good');
                render();
              },
            }),
            h('button', {
              class: 'tgg-btn small',
              type: 'button',
              text: 'Apply',
              disabled: typeof onApply !== 'function',
              onclick: () => {
                const result = onApply(normalizeAvatar(character.avatar, character.name));
                setStatus(result === false ? 'The career refused that appearance.' : `Applied "${character.name}" to the career.`, result === false ? 'bad' : 'good');
              },
            }),
            h('button', {
              class: 'tgg-btn small',
              type: 'button',
              text: 'Duplicate',
              onclick: () => {
                const next = duplicateCharacter(library, character.id);
                if (!next.ok) {
                  setStatus(next.errors[0], 'warn');
                  return;
                }
                library = next.library;
                persist();
                setStatus(`Duplicated as "${next.character.name}".`, 'good');
                render();
              },
            }),
            h('button', {
              class: 'tgg-btn small',
              type: 'button',
              text: 'Rename',
              onclick: async () => {
                const name = await gamePrompt('Rename character', character.name);
                if (!name) return;
                const next = renameCharacter(library, character.id, name);
                if (!next.ok) {
                  setStatus(next.errors[0], 'warn');
                  return;
                }
                library = next.library;
                persist();
                setStatus('Character renamed.', 'good');
                render();
              },
            }),
            h('button', {
              class: 'tgg-btn small',
              type: 'button',
              text: 'Export',
              onclick: () => {
                download(new Blob([exportCharacter(character)], { type: 'application/json' }), `${character.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.tggcharacter.json`);
                setStatus('Character exported as JSON.', 'good');
              },
            }),
            h('button', {
              class: 'tgg-btn small',
              type: 'button',
              text: 'Revert',
              disabled: character.versions.length < 2,
              onclick: () => {
                const next = restoreCharacterVersion(library, character.id, character.versions.length - 2);
                if (!next.ok) {
                  setStatus(next.errors[0], 'warn');
                  return;
                }
                library = next.library;
                persist();
                setStatus('Previous version restored.', 'good');
                render();
              },
            }),
            h('button', {
              class: 'tgg-btn small danger',
              type: 'button',
              text: 'Delete',
              onclick: async () => {
                if (!await gameConfirm(`Delete "${character.name}" from this browser?`)) return;
                const next = deleteCharacter(library, character.id);
                if (!next.ok) {
                  setStatus(next.errors[0], 'warn');
                  return;
                }
                library = next.library;
                if (activeId === character.id) activeId = null;
                persist();
                setStatus('Character deleted.', 'good');
                render();
              },
            }),
          ),
        ),
      );
    });

    return h(
      'div',
      { class: 'tgg-panel' },
      h('h2', { text: 'Identity Library' }),
      h('p', { text: `${library.characters.length} character${library.characters.length === 1 ? '' : 's'} in this browser. Records hold the same appearance contract as a career save, so a character moves between portrait, 3D and game without a conversion step.` }),
      h(
        'div',
        { class: 'tgg-actions' },
        h('button', { class: 'tgg-btn primary', type: 'button', text: 'Save current draft', onclick: () => saveDraft() }),
        h('button', { class: 'tgg-btn', type: 'button', text: 'New from draft', onclick: () => { activeId = null; setStatus('Draft detached — saving now creates a new character.', 'good'); } }),
        h('button', {
          class: 'tgg-btn',
          type: 'button',
          text: 'Import JSON',
          onclick: () =>
            openFilePicker({
              accept: '.json,application/json',
              onFiles: async ([file]) => {
                try {
                  const text = await file.text();
                  const result = importCharacters(text);
                  if (!result.ok) {
                    setStatus(result.errors?.[0] || 'That file could not be imported.', 'bad');
                    return;
                  }
                  const merged = mergeCharacters(library, result.characters);
                  library = merged.library;
                  persist();
                  setStatus(`Imported ${merged.added.length} character${merged.added.length === 1 ? '' : 's'}${result.errors.length ? ` (${result.errors.length} skipped)` : ''}.`, 'good');
                  render();
                } catch (error) {
                  setStatus(error.message, 'bad');
                }
              },
            }),
        }),
        h('button', {
          class: 'tgg-btn',
          type: 'button',
          text: 'Export library',
          disabled: !library.characters.length,
          onclick: () => {
            download(new Blob([exportLibrary(library)], { type: 'application/json' }), 'tgg-avatar-library.json');
            setStatus('Library exported.', 'good');
          },
        }),
      ),
      h('h3', { text: 'Saved characters' }),
      cards,
      h('div', { class: 'tgg-note', text: 'The library is stored in this browser only. Export a character to move it to another device; nothing is uploaded.' }),
    );
  }

  /* --------------------------------------------------------------- shell --- */

  function renderRail() {
    rail.innerHTML = '';
    DEPARTMENTS.forEach((entry) => {
      rail.appendChild(
        h(
          'button',
          {
            class: `tgg-dept ${entry.id === department ? 'active' : ''}`,
            type: 'button',
            'data-department': entry.id,
            'aria-current': entry.id === department ? 'page' : null,
            onclick: () => {
              department = entry.id;
              playing = false;
              render();
            },
          },
          h('span', { class: 'icon', text: entry.icon }),
          h('span', {}, h('span', { class: 'label', text: entry.label }), h('span', { class: 'note', text: entry.note })),
        ),
      );
    });
    rail.appendChild(
      h(
        'div',
        { class: 'rail-foot' },
        h('p', { text: 'Local-first: the core tools run without a network provider. Optional local models are separate, never required, and never downloaded silently.' }),
      ),
    );
  }

  function render() {
    renderRail();
    stage.innerHTML = '';
    const focus = document.activeElement;
    if (department === 'portrait') stage.appendChild(portraitDepartment());
    else if (department === 'character') stage.appendChild(characterDepartment());
    else if (department === 'workshop') stage.appendChild(workshopDepartment());
    else if (department === 'photo') stage.appendChild(photoDepartment());
    else if (department === 'image') stage.appendChild(imageLabDepartment());
    else if (department === 'motion') stage.appendChild(motionDepartment());
    else stage.appendChild(libraryDepartment());
    updateCount();
    if (focus && focus !== document.body && focus.isConnected) {
      /* Keep focus in the panel when a slider re-rendered the department. */
      focus.focus?.();
    }
  }

  function close() {
    playing = false;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  document.body.appendChild(overlay);
  document.addEventListener('keydown', onKey);
  render();
  setStatus('Ready. Nothing leaves this browser.', 'good');

  // The motion preview needs a clock; one loop drives every department.
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (department === 'motion' && motionHook) motionHook.tick(dt);
    playFrame = requestAnimationFrame(loop);
  }
  playFrame = requestAnimationFrame(loop);
  overlay.addEventListener('tgg:close', close);
  overlay._tggCleanup = () => cancelAnimationFrame(playFrame);
  const originalRemove = overlay.remove.bind(overlay);
  overlay.remove = () => {
    cancelAnimationFrame(playFrame);
    originalRemove();
  };
  return { close, overlay };
}
