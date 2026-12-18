// TGG World Character Studio panel — built separately so identity tools remain
// available even if the WebGL game bundle is slow to initialize.
import { FACE_CONTROLS, EXPRESSIONS, WARDROBE_CATEGORIES, WARDROBE_ITEMS } from './character-data.js';
import { savePlayerAvatar } from './player-avatar.js';

const STYLE = `
.tgg-cs-trigger{min-width:44px;min-height:44px;font-weight:800;letter-spacing:.06em}
.tgg-cs-panel{position:fixed;z-index:8;top:calc(78px + env(safe-area-inset-top,0px));right:12px;width:min(390px,calc(100vw - 24px));max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px));overflow:auto;padding:16px;border:1px solid rgba(199,255,0,.28);border-top:2px solid #c7ff00;border-radius:16px;background:rgba(8,12,17,.96);backdrop-filter:blur(18px);box-shadow:0 24px 70px rgba(0,0,0,.58);color:#f2f5f7;display:none}
.tgg-cs-panel.open{display:block}
.tgg-cs-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.tgg-cs-title{margin:0;color:#c7ff00;font-size:12px;letter-spacing:.16em;text-transform:uppercase}
.tgg-cs-close,.tgg-cs-action,.tgg-cs-expression{min-height:42px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:#141b23;color:#f2f5f7;padding:9px 12px;font:inherit;cursor:pointer}
.tgg-cs-close{min-width:44px;font-size:18px}
.tgg-cs-section{margin:14px 0 0;padding-top:12px;border-top:1px solid rgba(255,255,255,.1)}
.tgg-cs-section h3{margin:0 0 9px;color:#aeb8c5;font-size:10px;letter-spacing:.14em;text-transform:uppercase}
.tgg-cs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.tgg-cs-expression{font-size:12px;text-transform:capitalize}
.tgg-cs-expression:active,.tgg-cs-action:active{border-color:#c7ff00}
.tgg-cs-field{display:grid;grid-template-columns:minmax(0,1fr) 42px;gap:4px 10px;align-items:center;margin:9px 0}
.tgg-cs-field label{font-size:12px;color:#d4dbe3}
.tgg-cs-field output{text-align:right;font-size:11px;color:#c7ff00;font-variant-numeric:tabular-nums}
.tgg-cs-field input{grid-column:1/-1;width:100%;accent-color:#c7ff00}
.tgg-cs-select,.tgg-cs-name{width:100%;min-height:44px;padding:9px 11px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:#111821;color:#f2f5f7;font:inherit;font-size:13px}
.tgg-cs-wardrobe{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.tgg-cs-save{display:grid;grid-template-columns:1fr auto;gap:8px}
.tgg-cs-action{border-color:rgba(199,255,0,.35);color:#c7ff00;font-size:12px;font-weight:700}
.tgg-cs-look{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.tgg-cs-look-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
.tgg-cs-look-actions{display:flex;gap:6px;flex-shrink:0}
.tgg-cs-look-actions button{min-height:36px;padding:6px 9px;font-size:11px}
.tgg-cs-status{min-height:18px;margin:10px 0 0;color:#aeb8c5;font-size:11px;line-height:1.4}
@media(max-width:520px){.tgg-cs-panel{top:auto;right:8px;bottom:calc(10px + env(safe-area-inset-bottom,0px));width:calc(100vw - 16px);max-height:72dvh}.tgg-cs-wardrobe{grid-template-columns:1fr 1fr}}
`;

let mounted = false;
let runtime = null;
let statusNode = null;
let faceInputs = new Map();
let wardrobeInputs = new Map();
let savedLooksNode = null;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setStatus(message, error = false) {
  if (!statusNode) return;
  statusNode.textContent = message;
  statusNode.style.color = error ? '#ff8a8a' : '#aeb8c5';
}

function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

function persistPlayerAppearance() {
  if (!runtime?.character) return false;
  const result = savePlayerAvatar(safeStorage(), runtime.character);
  if (result.status === 'saved') {
    setStatus('Your player appearance is saved on this device.');
    return true;
  }
  setStatus('Appearance updated, but device storage is unavailable.', true);
  return false;
}

function refreshFaceValues() {
  for (const [id, input] of faceInputs) {
    const value = runtime.character.getFaceControl(id);
    input.value = String(value);
    const output = input.parentElement.querySelector('output');
    if (output) output.value = Number(value).toFixed(2);
  }
}

function refreshWardrobeValues() {
  for (const [category, select] of wardrobeInputs) {
    select.value = runtime.character.getWardrobeItem(category) ?? '';
  }
}

function refreshLooks() {
  if (!savedLooksNode || !runtime?.character) return;
  savedLooksNode.replaceChildren();
  const looks = runtime.character.getSavedLooks();
  if (!looks.length) {
    savedLooksNode.append(node('p', 'tgg-cs-status', 'No saved looks yet.'));
    return;
  }
  for (const look of looks) {
    const row = node('div', 'tgg-cs-look');
    row.append(node('span', 'tgg-cs-look-name', look.name || 'Untitled look'));
    const actions = node('div', 'tgg-cs-look-actions');
    const load = node('button', 'tgg-cs-action', 'Load');
    load.type = 'button';
    load.addEventListener('click', () => {
      if (runtime.character.loadLook(look.id)) {
        persistPlayerAppearance();
        refreshFaceValues();
        refreshWardrobeValues();
        refreshLooks();
        setStatus(`Loaded look: ${look.name}`);
      }
    });
    const remove = node('button', 'tgg-cs-close', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Delete saved look ${look.name}`);
    remove.addEventListener('click', () => {
      runtime.character.deleteLook(look.id);
      refreshLooks();
      setStatus(`Deleted look: ${look.name}`);
    });
    actions.append(load, remove);
    row.append(actions);
    savedLooksNode.append(row);
  }
}

function mount() {
  if (mounted || !runtime?.character) return;
  const actions = document.querySelector('.map-actions');
  if (!actions) return;

  const style = node('style');
  style.textContent = STYLE;
  document.head.append(style);

  const trigger = node('button', 'chip-btn tgg-cs-trigger', 'AV');
  trigger.id = 'btnCharacterStudio';
  trigger.type = 'button';
  trigger.title = 'Open Character Studio';
  trigger.setAttribute('aria-label', 'Open Character Studio');
  trigger.setAttribute('aria-expanded', 'false');

  const panel = node('aside', 'tgg-cs-panel');
  panel.id = 'characterStudioPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Character Studio');

  const head = node('div', 'tgg-cs-head');
  head.append(node('h2', 'tgg-cs-title', 'Character Studio'));
  const close = node('button', 'tgg-cs-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close Character Studio');
  head.append(close);
  panel.append(head);

  const expressionSection = node('section', 'tgg-cs-section');
  expressionSection.append(node('h3', '', 'Expressions'));
  const expressionGrid = node('div', 'tgg-cs-grid');
  for (const [id, expression] of Object.entries(EXPRESSIONS)) {
    const button = node('button', 'tgg-cs-expression', expression.name);
    button.type = 'button';
    button.addEventListener('click', () => {
      runtime.character.setExpression(id);
      persistPlayerAppearance();
      refreshFaceValues();
      setStatus(`Expression: ${expression.name}`);
    });
    expressionGrid.append(button);
  }
  expressionSection.append(expressionGrid);
  panel.append(expressionSection);

  const faceSection = node('section', 'tgg-cs-section');
  faceSection.append(node('h3', '', 'Face controls'));
  faceInputs = new Map();
  for (const control of FACE_CONTROLS) {
    const field = node('div', 'tgg-cs-field');
    const label = node('label', '', control.label);
    const input = node('input');
    input.id = `tgg-cs-face-${control.id}`;
    label.htmlFor = input.id;
    input.type = 'range';
    input.min = String(control.min);
    input.max = String(control.max);
    input.step = '0.01';
    input.value = String(runtime.character.getFaceControl(control.id));
    input.setAttribute('aria-label', control.label);
    const output = node('output', '', Number(input.value).toFixed(2));
    input.addEventListener('input', () => {
      runtime.character.setFaceControl(control.id, Number(input.value));
      persistPlayerAppearance();
      output.value = Number(input.value).toFixed(2);
    });
    field.append(label, output, input);
    faceSection.append(field);
    faceInputs.set(control.id, input);
  }
  panel.append(faceSection);

  const wardrobeSection = node('section', 'tgg-cs-section');
  wardrobeSection.append(node('h3', '', 'Wardrobe'));
  const wardrobeGrid = node('div', 'tgg-cs-wardrobe');
  wardrobeInputs = new Map();
  for (const category of WARDROBE_CATEGORIES) {
    const field = node('label', '');
    const label = node('span', '', category.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`));
    label.style.cssText = 'display:block;margin:0 0 5px;color:#aeb8c5;font-size:11px;text-transform:capitalize';
    const select = node('select', 'tgg-cs-select');
    select.setAttribute('aria-label', `Wardrobe ${category}`);
    const options = Object.values(WARDROBE_ITEMS).filter((item) => item.category === category);
    for (const item of options) {
      const option = node('option', '', item.label);
      option.value = item.id;
      option.selected = runtime.character.getWardrobeItem(category) === item.id;
      select.append(option);
    }
    wardrobeInputs.set(category, select);
    select.addEventListener('change', () => {
      if (runtime.character.setWardrobeItem(category, select.value)) {
        persistPlayerAppearance();
        setStatus(`Updated ${category.replace(/[A-Z]/g, ' $&').toLowerCase()}`);
      }
    });
    field.append(label, select);
    wardrobeGrid.append(field);
  }
  wardrobeSection.append(wardrobeGrid);
  panel.append(wardrobeSection);

  const saveSection = node('section', 'tgg-cs-section');
  saveSection.append(node('h3', '', 'Saved looks'));
  const saveRow = node('div', 'tgg-cs-save');
  const nameInput = node('input', 'tgg-cs-name');
  nameInput.type = 'text';
  nameInput.maxLength = 32;
  nameInput.placeholder = 'Name this look';
  nameInput.setAttribute('aria-label', 'Saved look name');
  const saveButton = node('button', 'tgg-cs-action', 'Save');
  saveButton.type = 'button';
  saveButton.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) {
      setStatus('Enter a name before saving.', true);
      nameInput.focus();
      return;
    }
    runtime.character.saveLook(name);
    persistPlayerAppearance();
    nameInput.value = '';
    refreshLooks();
    setStatus(`Saved look: ${name}`);
  });
  saveRow.append(nameInput, saveButton);
  saveSection.append(saveRow);
  savedLooksNode = node('div');
  savedLooksNode.style.marginTop = '8px';
  saveSection.append(savedLooksNode);
  panel.append(saveSection);

  statusNode = node('p', 'tgg-cs-status', 'Changes apply to your current character.');
  statusNode.setAttribute('role', 'status');
  statusNode.setAttribute('aria-live', 'polite');
  panel.append(statusNode);

  function setOpen(open) {
    panel.classList.toggle('open', open);
    trigger.setAttribute('aria-expanded', String(open));
    if (open) close.focus();
    else trigger.focus();
  }
  trigger.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
  close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panel.classList.contains('open')) setOpen(false);
  });

  actions.append(trigger);
  document.body.append(panel);
  refreshLooks();
  mounted = true;
}

function attach() {
  runtime = window.__tggCharacterRuntime ?? runtime;
  if (runtime?.character) mount();
}

window.addEventListener('tgg:character-ready', attach);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', attach, { once: true });
} else {
  attach();
}
