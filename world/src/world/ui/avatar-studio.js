/**
 * Studio 2026 avatar creator — enhanced edition.
 *
 * A live preview of the exact figure the street, venues and the van render.
 * Character Identity 2.0 exposes the real asset library: Casual Man, the
 * licensed Quaternius male and female bodies, and the editable Studio 2026
 * procedural body. The licensed heads are authored and fixed; Studio 2026 is
 * the identity with continuous face-shape controls and a pivot-based expression
 * rig. Every choice writes the same parameter save, so old saves still load.
 *
 * Enhanced with:
 * - A looks dock: six named presets and three saved-look slots over the
 *   stage, backed by `src/world/avatar/appearance.js` and
 *   `src/world/avatar/wardrobe.js`. Looks are appearance only — no cash, no
 *   reputation, no career state — so a slot can never rewrite a save.
 * - Category tabs (Face, Body, Hair, Clothing, Preview)
 * - Undo/redo history (50 steps)
 * - Randomize appearance
 * - Screenshot capture (high-res PNG)
 * - Mobile touch controls (pinch zoom, drag rotate)
 * - Lighting presets (studio, dramatic, soft, neon)
 * - Animation preview (idle, walk, talk, perform)
 * - Face rig sliders with real-time updates
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SCENE_PMREM_SIGMA } from '../../core/environment-lighting.js';
import { h } from '../../ui/dom.js';
import {
  APPEARANCE,
  FACE_EXPRESSIONS,
  FACE_RIG_CONTROLS,
  STUDIO_APPEARANCE,
  STUDIO_DEFAULTS,
  defaultAvatarConfig,
  resolveFaceExpression,
  resolveFaceRig,
  resolveStudioLook,
  validateAvatarConfig,
} from '../avatar-config.js';
import { AVATAR_OUTFITS, avatarOutfitById } from '../game/character-catalog.js';
import { buildStudioCharacter, updateStudioFace } from '../game/character-2026.js';
import { PLAYER_IDENTITY_OPTIONS, loadIdentityFigure, loadPlayableFigure, resolvePlayableIdentity, resolvePlayerIdentity, selectPlayableAvatar } from '../game/identity-library.js';
import { LOOK_PRESET_NAMES, applyPreset, normaliseAppearance } from '../avatar/appearance.js';
import { DRIP_CATALOG, DRIP_LABELS, normalizeDrip } from '../avatar/drip.js';
import { BARBER_HAIR, enhancedHairId } from '../avatar/grooming.js';
import {
  activeSlot,
  captureAppearance,
  clearLook,
  loadLook,
  normaliseWardrobe,
  saveLook,
  setActiveSlot,
} from '../avatar/wardrobe.js';
import { applyIdentity, buildSidebarSections, identitySection } from './studio-sidebar.js';
import { openWorldBuilder } from './world-builder.js';
import { animateAvatar } from '../game/meshes.js';
import { exportHumanGLB, loadHumanGLB, releaseHumanPreview } from '../avatar/human-glb.js';
import { mountCharacterBatchStudio } from './character-batch-studio.js';
import { mountHumanPhotoTools } from './human-photo-tools.js';
import { applyHumanPhotoPreview } from '../avatar/human-photo-materials.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const PREVIEW_CLIPS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'talk', label: 'Talk' },
  { id: 'perform', label: 'Perform' },
];

// Category tabs configuration
const CATEGORY_TABS = [
  { id: 'face', label: 'Face', icon: '👤' },
  { id: 'body', label: 'Body', icon: '💪' },
  { id: 'hair', label: 'Hair', icon: '💇' },
  { id: 'clothing', label: 'Style', icon: '👕' },
  { id: 'preview', label: 'Preview', icon: '📷' },
];

// Face sub-categories
const FACE_SUBCATEGORIES = [
  { id: 'structure', label: 'Structure', controls: ['face', 'jawWidth', 'cheek', 'foreheadWidth', 'foreheadHeight', 'chinWidth', 'chinHeight'] },
  { id: 'eyes', label: 'Eyes', controls: ['eyes', 'eyeSpacing', 'eyeSize', 'eyeAngle', 'brow', 'browRidge'] },
  { id: 'nose', label: 'Nose', controls: ['noseLength', 'noseWidth', 'noseBridgeWidth', 'noseTipWidth', 'noseTipHeight', 'nostrilWidth'] },
  { id: 'mouth', label: 'Mouth', controls: ['mouthWidth', 'lipThickness', 'upperLipHeight', 'lowerLipHeight', 'smileWidth'] },
  { id: 'ears', label: 'Ears', controls: ['earSize', 'earAngle', 'earProtrusion'] },
  { id: 'details', label: 'Details', controls: ['facialHair', 'skinFinish', 'hairline'] },
  { id: 'expression', label: 'Expression', controls: ['faceExpression'] },
];

// Body sub-categories
const BODY_SUBCATEGORIES = [
  { id: 'type', label: 'Build', controls: ['bodyType', 'heightScale', 'buildScale'] },
];

// Hair sub-categories
const HAIR_SUBCATEGORIES = [
  { id: 'style', label: 'Style', controls: ['hair'] },
  { id: 'color', label: 'Color', controls: ['hairColor'] },
  { id: 'facial', label: 'Facial Hair', controls: ['facialHair'] },
];

// Clothing sub-categories
const CLOTHING_SUBCATEGORIES = [
  { id: 'outfit', label: 'Outfit', controls: ['outfit'] },
  { id: 'accessory', label: 'Accessory', controls: ['accessory'] },
];

// Lighting presets
const LIGHTING_PRESETS = {
  studio: {
    key: { intensity: 3.1, color: '#fff0dd', pos: [1.6, 3.4, 2.6] },
    rim: { intensity: 1.9, color: '#7cf6c9', pos: [-2.4, 2.1, -1.4] },
    fill: { intensity: 7, color: '#9fc0ff', pos: [-1.6, 1.2, 2.2], decay: 2 },
    hemi: { sky: '#c9d8ee', ground: '#241a14', intensity: 1.6 },
  },
  dramatic: {
    key: { intensity: 4.0, color: '#fff5e8', pos: [3, 5, 2] },
    rim: { intensity: 2.5, color: '#ffddaa', pos: [-3, 3, -2] },
    fill: { intensity: 3, color: '#445588', pos: [-2, 1, 3], decay: 2 },
    hemi: { sky: '#334466', ground: '#111822', intensity: 1.0 },
  },
  soft: {
    key: { intensity: 2.0, color: '#fffff0', pos: [1.5, 3, 2.5] },
    rim: { intensity: 1.0, color: '#fff8f0', pos: [-1.5, 2, -2] },
    fill: { intensity: 5, color: '#e8f0ff', pos: [-1.5, 1.5, 2], decay: 2 },
    hemi: { sky: '#e8efff', ground: '#222833', intensity: 2.0 },
  },
  neon: {
    key: { intensity: 2.5, color: '#ff88ff', pos: [2, 4, 2] },
    rim: { intensity: 2.0, color: '#00ffff', pos: [-2, 3, -1] },
    fill: { intensity: 6, color: '#ffaa00', pos: [0, 2, 3], decay: 2 },
    hemi: { sky: '#221133', ground: '#110022', intensity: 1.2 },
  },
};

function optionButtons(row, entries, activeId, onPick, classPrefix = 'w-option') {
  row.innerHTML = '';
  entries.forEach((entry) => {
    row.appendChild(
      h('button', {
        type: 'button',
        class: `${classPrefix} ${entry.id === activeId ? 'active' : ''}`,
        'data-id': entry.id,
        text: entry.label,
        onclick: () => onPick(entry.id),
      }),
    );
  });
}

function createSlider(label, min, max, step, value, onInput, ariaLabel) {
  const valueDisplay = h('span', { class: 'w-studio-value', text: `${Math.round(value * 100)}%` });
  const input = h('input', {
    class: 'w-range',
    type: 'range',
    min: String(min),
    max: String(max),
    step: String(step),
    value: String(value),
    'aria-label': ariaLabel || label,
    oninput: (event) => {
      const newValue = Number(event.target.value);
      valueDisplay.textContent = `${Math.round(newValue * 100)}%`;
      onInput(newValue);
    },
  });
  return h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: label }), input, valueDisplay);
}

export function openAvatarStudio({ avatar, wardrobe = null, playableOnly = false, wardrobeOnly = false, onSave, onWardrobe = null, onClose = () => {}, barberPreview = null } = {}) {
  const preview = { ...defaultAvatarConfig(), ...(avatar || {}) };
  const mirrorOnly = wardrobeOnly && playableOnly && !!barberPreview;
  const mirrorStyles = mirrorOnly ? new Map(barberPreview.styles.map(row=>[row.id,row.label])) : null;
  let mirrorSelection = 0, mirrorIntent = null, mirrorFrame = null;
  const mirrorProgress=mirrorOnly?h('p',{class:'w-fineprint',role:'status',text:'Choose two distinct posted styles.'}):null;
  // Expose the cut on the temporary figure without changing the saved hat.
  if(mirrorOnly)preview.drip={...normalizeDrip(preview.drip),hat:'none'};
  const mobileStudio=!!window.matchMedia?.('(pointer: coarse)').matches;
  const lightWardrobe = wardrobeOnly && mobileStudio;
  // Three saved looks ride on the same save as the avatar. They are appearance
  // only: no cash, no reputation, no career state goes into a look slot.
  let wardrobeState = normaliseWardrobe(wardrobe);
  let character = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let turntable = null;
  let resizeObserver = null;
  let disposed = false;
  let closePopulationBatch = () => {};
  let rebuildTimer = null;
  let clip = 'idle';
  let drag = null;
  let spin = mirrorOnly ? 0 : 0.25;
  let lights = null;
  let portrait = mirrorOnly;
  let identityFigure = null;
  let sculptBackup = null, importedFigure = null, exchangeBusy = false, exchangeRun=0;
  let portraitReturn = false;
  let photoTools = null, photoFace = null, photoArtwork = null, photoMaterials = null;
  let performancePanel = null, performanceOpen = false, performanceRun = 0, applyPerformanceFrame = null;
  let generatedActor = null, generatedLabel = null, humanPose = null, humanMouth = null;
  const performanceReduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let playableHistory = null;
  let figureToken = 0;
  let currentCategory = 'face';
  let currentFaceSub = 'structure';
  let currentBodySub = 'type';
  let currentHairSub = 'style';
  let currentClothingSub = 'outfit';
  let lightingPreset = 'studio';

  // Undo/redo history
  const history = [];
  let historyIndex = -1;
  const maxHistory = 50;

  function saveToHistory() {
    // Remove any future history
    history.splice(historyIndex + 1);
    history.push(JSON.parse(JSON.stringify(preview)));
    historyIndex = history.length - 1;
    // Limit history size
    if (history.length > maxHistory) {
      history.shift();
      historyIndex--;
    }
    updateHistoryButtons();
  }

  function undo() {
    if (!importedFigure && historyIndex > 0) {
      historyIndex--;
      Object.assign(preview, JSON.parse(JSON.stringify(history[historyIndex])));
      rebuildFigure();
      renderAllControls();
      updateHistoryButtons();
    }
  }

  function redo() {
    if (!importedFigure && historyIndex < history.length - 1) {
      historyIndex++;
      Object.assign(preview, JSON.parse(JSON.stringify(history[historyIndex])));
      rebuildFigure();
      renderAllControls();
      updateHistoryButtons();
    }
  }

  function updateHistoryButtons() {
    const undoBtn = document.getElementById('studio-undo');
    const redoBtn = document.getElementById('studio-redo');
    if (undoBtn) undoBtn.disabled = historyIndex <= 0;
    if (redoBtn) redoBtn.disabled = historyIndex >= history.length - 1;
  }

  function randomize() {
    if(importedFigure)return;
    const pick = (list) => list[Math.floor(Math.random() * list.length)].id;
    preview.bodyType = pick(APPEARANCE.bodyTypes);
    preview.skin = pick(APPEARANCE.skinTones);
    preview.hair = pick(APPEARANCE.hairStyles);
    preview.hairColor = pick(APPEARANCE.hairColors);
    preview.outfit = pick(APPEARANCE.outfits);
    preview.accessory = pick(APPEARANCE.accessories);
    preview.face = pick(STUDIO_APPEARANCE.face);
    preview.eyes = pick(STUDIO_APPEARANCE.eyes);
    preview.brow = pick(STUDIO_APPEARANCE.brow);
    preview.facialHair = pick(STUDIO_APPEARANCE.facialHair);
    preview.skinFinish = pick(STUDIO_APPEARANCE.skinFinish);
    // Randomize face rig
    Object.keys(FACE_RIG_CONTROLS).forEach(key => {
      const control = FACE_RIG_CONTROLS[key];
      preview.faceRig = preview.faceRig || {};
      preview.faceRig[key] = control.min + Math.random() * (control.max - control.min);
    });
    preview.heightScale = 0.88 + Math.random() * 0.24;
    preview.buildScale = 0.85 + Math.random() * 0.3;
    rebuildFigure();
    renderAllControls();
    saveToHistory();
  }

  preview.bodySource = preview.bodySource === 'procedural' ? 'procedural' : 'licensed';
  preview.identityId = resolvePlayerIdentity(preview).id;
  preview.faceRig = resolveFaceRig(preview);
  preview.faceExpression = resolveFaceExpression(preview);
  const identityEntry = () => playableOnly && !sculptBackup ? resolvePlayableIdentity() : resolvePlayerIdentity(preview);

  const canvasHost = h('div', { class: 'w-studio-stage' });
  const status = h('p', { class: 'w-studio-status', text: 'Sculpting figure…' });
  const errorLine = h('p', { class: 'w-error hidden', role: 'status', text: '' });

  const nameInput = h('input', {
    class: 'w-input',
    type: 'text',
    maxlength: '24',
    value: preview.name || '',
    'aria-label': 'Character name',
    oninput: (event) => {
      preview.name = event.target.value;
    },
  });

  const sourceRow = h('div', { class: 'w-option-row' });
  const sourceNote = h('p', { class: 'w-fineprint', text: '' });
  const outfitRow = h('div', { class: 'w-studio-outfits' });
  const bodyRow = h('div', { class: 'w-option-row' });
  const faceRow = h('div', { class: 'w-option-row' });
  const eyeRow = h('div', { class: 'w-option-row' });
  const browRow = h('div', { class: 'w-option-row' });
  const skinRow = h('div', { class: 'w-option-row' });
  const finishRow = h('div', { class: 'w-option-row' });
  const hairRow = h('div', { class: 'w-option-row' });
  const hairColorRow = h('div', { class: 'w-option-row' });
  const beardRow = h('div', { class: 'w-option-row' });
  const expressionRow = h('div', { class: 'w-option-row' });
  const faceRigRows = h('div', { class: 'w-studio-face-rig' });
  const clipRow = h('div', { class: 'w-studio-clips' });
  const looksDock = h('div', { class: 'w-studio-looks' });
  const colorwaySelect = h(
    'select',
    {
      class: 'w-select',
      'aria-label': 'Colourway',
      onchange: (event) => {
        preview.outfit = event.target.value;
        rebuildFigure();
        saveToHistory();
      },
    },
    APPEARANCE.outfits.map((outfit) =>
      h('option', { value: outfit.id, selected: preview.outfit === outfit.id }, outfit.label),
    ),
  );

  const heightValue = h('span', { class: 'w-studio-value', text: `${Math.round(preview.heightScale * 100)}%` });
  const buildValue = h('span', { class: 'w-studio-value', text: `${Math.round(preview.buildScale * 100)}%` });

  const scheduleRebuild = () => {
    if (rebuildTimer) clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => {
      rebuildTimer = null;
      rebuildFigure();
      saveToHistory();
    }, 120);
  };

  const heightRange = h('input', {
    class: 'w-range',
    type: 'range',
    min: '0.88',
    max: '1.12',
    step: '0.01',
    value: String(preview.heightScale),
    'aria-label': 'Height',
    oninput: (event) => {
      preview.heightScale = Number(event.target.value);
      heightValue.textContent = `${Math.round(preview.heightScale * 100)}%`;
      scheduleRebuild();
    },
  });
  const buildRange = h('input', {
    class: 'w-range',
    type: 'range',
    min: '0.85',
    max: '1.15',
    step: '0.01',
    value: String(preview.buildScale),
    'aria-label': 'Build',
    oninput: (event) => {
      preview.buildScale = Number(event.target.value);
      buildValue.textContent = `${Math.round(preview.buildScale * 100)}%`;
      scheduleRebuild();
    },
  });

  // Category tabs
  const categoryTabs = h('nav', { class: 'w-studio-categories', role: 'tablist' },
    CATEGORY_TABS.map((cat, i) =>
      h('button', {
        type: 'button',
        class: `w-studio-category ${cat.id === currentCategory ? 'active' : ''}`,
        role: 'tab',
        'aria-selected': cat.id === currentCategory,
        'data-category': cat.id,
        onclick: () => setCategory(cat.id),
      }, h('span', { class: 'w-studio-category-icon', text: cat.icon }), h('span', { text: cat.label }))
    )
  );

  // Subcategory tabs container
  const subcategoryTabs = h('nav', { class: 'w-studio-subcategories', role: 'tablist' });

  // Controls container
  const controlsContainer = h('div', { class: 'w-studio-controls-scroll' });

  const exchangeStatus = h('p',{class:'w-fineprint w-human-exchange-status',role:'status'});
  const glbInput = h('input',{type:'file',accept:'.glb',hidden:true,'aria-label':'Local avatar GLB',
    onchange:event=>{
      const file=event.target.files?.[0];
      event.target.value='';
      if(file)void importAvatar(file);
    }});
  const sculptButton = h('button',{type:'button',class:'w-btn',text:'Human Sculpt',onclick:()=>toggleSculpt()});
  const exportButton = h('button',{type:'button',class:'w-btn',text:'Export avatar GLB',onclick:()=>void exportAvatar()});
  const importButton = h('button',{type:'button',class:'w-btn',text:'Import avatar GLB',onclick:()=>glbInput.click()});
  const photoPrivacyNote=h('p',{class:'w-fineprint',hidden:true,text:'Clear both photo previews before exporting. Photo textures are not included in saves or GLB files.'});
  const photoHost=h('div',{id:'studio-human-photos',hidden:true});
  const exchangePanel=h('div',{class:'w-human-exchange',hidden:wardrobeOnly},sculptButton,exportButton,importButton,glbInput,exchangeStatus,photoPrivacyNote,photoHost);
  const performanceHost=h('div',{id:'studio-human-performance',class:'w-human-performance-host',hidden:true});
  const performanceButton=h('button',{type:'button',class:'w-btn',text:'Population & performance',
    'aria-expanded':'false','aria-controls':'studio-human-performance',onclick:()=>void toggleHumanPerformance()});
  const performanceStatus=h('p',{class:'w-fineprint',role:'status'});
  const performanceSection=h('div',{class:'w-human-performance-entry',hidden:true},
    performanceButton,performanceStatus,performanceHost);

  const overlay = h(
    'div',
    { class: 'w-avatar-studio' + (wardrobeOnly ? ' is-live-wardrobe' : '') + (mirrorOnly ? ' is-portrait' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': mirrorOnly ? 'Mirror Check' : wardrobeOnly ? 'Wardrobe / Outfits' : 'Avatar creator' },
    h(
      'div',
      { class: 'w-studio-shell' },
      h(
        'header',
        { class: 'w-studio-head' },
        h(
          'div',
          {},
          h('span', { class: 'w-kicker', text: wardrobeOnly ? 'TGG / STYLE' : 'CHARACTER STUDIO 2026' }),
          h('h2', { text: mirrorOnly ? 'Mirror Check' : wardrobeOnly ? 'Wardrobe / Outfits' : 'Build the person Meridian sees' }),
          h('p', {
            class: 'w-fineprint',
            text: mirrorOnly ? 'Compare two posted styles on your live 3D character. Preview only; nothing is purchased or worn.' : wardrobeOnly ? 'Mix pieces on your live 3D character. Rotate to see the fit from every angle.' : 'Three licensed bodies plus the editable Studio 2026 body. Licensed faces are fixed; Studio 2026 has a real face rig and saved shape controls.',
          }),
        ),
        h(
          'div',
          { class: 'w-studio-head-actions' },
          // The Builder is a department of this platform, not another app: it
          // opens with the look being edited and hands material choices back.
          h('button', {
            class: 'w-btn',
            type: 'button',
            id: 'studio-builder',
            hidden: wardrobeOnly,
            text: '3D Builder',
            onclick: () =>
              openWorldBuilder({
                appearance: preview,
                onUseMaterial: (next) => {
                  preview.material = next;
                },
              }),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            id: 'studio-population',
            hidden: wardrobeOnly,
            text: '👥 Population Batch',
            onclick: () => openPopulationBatch(),
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            id: 'studio-front',
            text: 'Front view',
            onclick: () => {
              if (turntable) turntable.rotation.y = 0;
              spin = 0;
            },
          }),
          h('button', {
            class: 'w-btn',
            type: 'button',
            id: 'studio-portrait',
            text: mirrorOnly ? 'Full body' : 'Face detail',
            onclick: (event) => {
              portrait = !portrait;
              event.currentTarget.textContent = portrait ? 'Full body' : 'Face detail';
              spin = portrait ? 0 : 0.25;
              // The looks dock sits over the stage; on a close-up it covered the
              // lower half of the face, which is the whole point of this view.
              overlay.classList.toggle('is-portrait', portrait);
              if (character) rebuildCamera();
            },
          }),
          h('button', {
            class: 'w-icon-btn',
            type: 'button',
            text: '✕',
            'aria-label': wardrobeOnly ? 'Close wardrobe' : 'Close avatar creator',
            onclick: () => close(),
          }),
        ),
      ),
      h(
        'div',
        { class: 'w-studio-body' },
        h('div', { class: 'w-studio-preview' }, canvasHost, status, wardrobeOnly ? null : looksDock),
        h(
          'div',
          { class: 'w-studio-sidebar' },
          // The identity switch must stay mounted: Face, Body and Hair only
          // unlock on the Studio 2026 body, and the sidebar builder throws if
          // any section (identity included) is missing.
          ...(wardrobeOnly ? [errorLine, controlsContainer, ...(mirrorOnly ? [mirrorProgress] : [looksDock])] : buildSidebarSections(h, {
            name: h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
            identity: h('section',{},identitySection(h, { sourceRow, sourceNote }),exchangePanel,performanceSection),
            categories: categoryTabs,
            subcategories: subcategoryTabs,
            controls: controlsContainer,
            actions: h('div', { class: 'w-studio-actions-row' },
              h('button', { class: 'w-btn', type: 'button', id: 'studio-undo', disabled: true, text: '↶ Undo', onclick: () => undo() }),
              h('button', { class: 'w-btn', type: 'button', id: 'studio-redo', disabled: true, text: '↷ Redo', onclick: () => redo() }),
              h('button', { class: 'w-btn', type: 'button', id: 'studio-randomize', text: '🎲 Randomize', onclick: () => randomize() }),
            ),
            lighting: h('div', { class: 'w-studio-lighting-row' },
              h('span', { class: 'w-label', text: 'Lighting' }),
              h('div', { class: 'w-option-row' },
                Object.entries(LIGHTING_PRESETS).map(([id, preset]) =>
                  h('button', {
                    type: 'button',
                    class: `w-option ${id === lightingPreset ? 'active' : ''}`,
                    'data-lighting': id,
                    text: preset.label || id.charAt(0).toUpperCase() + id.slice(1),
                    onclick: () => setLightingPreset(id),
                  })
                )
              ),
            ),
            errors: errorLine,
          })),
        ),
      ),
      h(
        'footer',
        { class: 'w-studio-foot' },
        h('p', {
          class: 'w-fineprint',
          text: mirrorOnly ? 'Preview only. Your saved hairstyle and outfit stay unchanged.' : wardrobeOnly ? 'Your outfit stays with your career when you reload and Continue.' : 'Saved with your career. Cash, reputation, bookings, missions and relationships are untouched. Existing saves keep their career and resolve to Casual Man unless you choose another identity or the Studio 2026 body.',
        }),
        h(
          'div',
          { class: 'w-studio-actions' },
          h('button', { class: 'w-btn', type: 'button', text: mirrorOnly ? 'Close preview' : 'Cancel', onclick: () => close() }),
          mirrorOnly ? null : h('button', { class: 'w-btn primary', type: 'button', id: 'studio-save', text: wardrobeOnly ? 'Wear & save' : 'Save look', onclick: () => save() }),
        ),
      ),
    ),
  );

  document.body.appendChild(overlay);
  document.body.classList.add('w-studio-open');

  // ------------------------------------------------------------- renderer ---

  try {
    renderer = new THREE.WebGLRenderer({ antialias: !mobileStudio, alpha: true });
    renderer.setPixelRatio(Math.min(mobileStudio ? 1.25 : 2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !mobileStudio;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvasHost.appendChild(renderer.domElement);
  } catch (error) {
    console.warn('[studio] WebGL unavailable', error);
    status.textContent = mirrorOnly ? 'This device cannot render the 3D preview.' : 'This device cannot render the 3D preview. The look still saves.';
  }

  if (renderer) {
    scene = new THREE.Scene();
    // A neutral room probe gives the PBR skin and cloth something to reflect.
    // Three directional lights alone leave every surface reading as flat clay.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, SCENE_PMREM_SIGMA).texture;
    scene.environmentIntensity = 0.3;
    room.dispose?.();
    pmrem.dispose();
    camera = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
    // Closer framing: the figure is the subject, not a thumbnail in a room.
    camera.position.set(0, 1.12, 3.55);
    camera.lookAt(0, 1.0, 0);

    // Lighting setup
    const hemi = new THREE.HemisphereLight(LIGHTING_PRESETS.studio.hemi.sky, LIGHTING_PRESETS.studio.hemi.ground, LIGHTING_PRESETS.studio.hemi.intensity);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(LIGHTING_PRESETS.studio.key.color, LIGHTING_PRESETS.studio.key.intensity);
    key.position.set(...LIGHTING_PRESETS.studio.key.pos);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0008;
    scene.add(key);
    const rim = new THREE.DirectionalLight(LIGHTING_PRESETS.studio.rim.color, LIGHTING_PRESETS.studio.rim.intensity);
    rim.position.set(...LIGHTING_PRESETS.studio.rim.pos);
    scene.add(rim);
    const fill = new THREE.PointLight(LIGHTING_PRESETS.studio.fill.color, LIGHTING_PRESETS.studio.fill.intensity, LIGHTING_PRESETS.studio.fill.decay || 6, 2);
    fill.position.set(...LIGHTING_PRESETS.studio.fill.pos);
    scene.add(fill);

    // Store light references for preset switching
    lights = { hemi, key, rim, fill };

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 64),
      new THREE.MeshStandardMaterial({ color: '#0b0e14', roughness: 0.88, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.49, 64),
      new THREE.MeshBasicMaterial({ color: 0x7cf6c9, transparent: true, opacity: 0.3 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);

    turntable = new THREE.Group();
    scene.add(turntable);

    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvasHost);
    resize();

    // Mouse/touch interaction
    let initialPinchDistance = 0;

    renderer.domElement.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') return; // Touch handled separately
      drag = { x: event.clientX, yaw: turntable.rotation.y };
      renderer.domElement.setPointerCapture?.(event.pointerId);
    });
    renderer.domElement.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerType === 'touch') return;
      turntable.rotation.y = drag.yaw + (event.clientX - drag.x) * 0.01;
      spin = 0;
    });
    renderer.domElement.addEventListener('pointerup', () => {
      drag = null;
      spin = 0.25;
    });

    // Touch events for mobile
    renderer.domElement.addEventListener('touchstart', (event) => {
      if (event.touches.length === 1) {
        drag = { x: event.touches[0].clientX, yaw: turntable.rotation.y };
        spin = 0;
      } else if (event.touches.length === 2) {
        initialPinchDistance = Math.hypot(
          event.touches[0].clientX - event.touches[1].clientX,
          event.touches[0].clientY - event.touches[1].clientY
        );
      }
    }, { passive: false });

    renderer.domElement.addEventListener('touchmove', (event) => {
      event.preventDefault();
      if (event.touches.length === 1 && drag) {
        turntable.rotation.y = drag.yaw + (event.touches[0].clientX - drag.x) * 0.01;
      } else if (event.touches.length === 2) {
        const currentDistance = Math.hypot(
          event.touches[0].clientX - event.touches[1].clientX,
          event.touches[0].clientY - event.touches[1].clientY
        );
        const delta = currentDistance - initialPinchDistance;
        // Zoom by adjusting camera distance
        camera.position.z = clamp(camera.position.z - delta * 0.01, 1.5, 8);
        initialPinchDistance = currentDistance;
      }
    }, { passive: false });

    renderer.domElement.addEventListener('touchend', () => {
      drag = null;
      spin = 0.25;
    });

    overlay.addEventListener('tgg-avatar-orbit',event=>{
      const { x=0,zoom=0 }=event.detail||{};
      spin=0;
      turntable.rotation.y+=clamp(x,-.3,.3);
      camera.position.z=clamp(camera.position.z+clamp(zoom,-.18,.18),portrait ? .68 : 1.65,portrait ? 3.0 : 7.8);
    });
    renderer.domElement.addEventListener('wheel',event=>{
      if(!event.cancelable)return;
      event.preventDefault();
      camera.position.z=clamp(camera.position.z+clamp(event.deltaY*.002,-.23,.23),portrait ? .68 : 1.65,portrait ? 3.0 : 7.8);
    },{passive:false});
    renderer.setAnimationLoop(tick);
  }

  let last = performance.now();
  let clock = 0;

  function resize() {
    if (!renderer) return;
    const width = Math.max(1, canvasHost.clientWidth);
    const height = Math.max(1, canvasHost.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The close-up keeps its own field of view: a resize must not undo the
    // framing that makes the face readable.
    camera.fov = portrait ? 24 : height > width ? 38 : 30;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    if (disposed) return;
    if (mobileStudio && now - last < 30) return;
    const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    clock += delta;
    if (turntable && !drag) turntable.rotation.y += delta * spin;
    if (importedFigure) {
      // External assets are static local previews; no source scripts or animation are run.
    } else if (identityFigure) {
      const role = clip === 'walk' ? 'walk' : clip === 'talk' ? 'talk' : clip === 'perform' ? 'perform' : 'idle';
      if (role !== identityFigure.role) identityFigure.setRole(role, { fade: 0.2 });
      identityFigure.mixer.update(delta);
    } else if (character) {
      animateAvatar(character, {
        speed: clip === 'walk' ? 1.5 : 0,
        time: clock,
        talking: clip === 'talk',
        performing: clip === 'perform',
      });
      const expression=(generatedActor||preview).faceExpression;
      updateStudioFace(character,{time:clock,expression,talking:clip==='talk'});
      if(humanPose||humanMouth?.level)applyPerformanceFrame?.(character,{
        pose:humanPose,mouth:humanMouth,time:clock,delta,expression,
        reducedMotion:!!performanceReduceMotion?.matches,
      });
    }
    renderer.render(scene, camera);
    // A selection counts only once its matching loaded figure has actually drawn.
    if (mirrorOnly && mirrorFrame && mirrorFrame.selection===mirrorSelection && identityFigure && (!mirrorFrame.selected||mirrorFrame.drawn) && renderer.info.render.triangles>0) {
      const frame=mirrorFrame; mirrorFrame=null;
      overlay.dataset.mirrorRendered=frame.style;
      overlay.dataset.mirrorFrame=String(frame.selection);
      const progress=barberPreview.onRendered?.(frame);
      if(progress)mirrorProgress.textContent=progress.complete?'Mirror Check complete. Preview favorite saved. Your hairstyle is unchanged.':progress.count+' of 2 styles compared.';
    }
  }

  // --------------------------------------------------------------- figure ---

  function rebuildCamera() {
    if (importedFigure) {
      camera.position.set(0,1.13,4.65);camera.lookAt(0,.87,0);
      camera.fov=34;camera.updateProjectionMatrix();return;
    }
    if (!character) return;
    const licensed = !!identityFigure;
    const identity = identityEntry();
    const height = licensed
      ? identity.height * Math.min(1.15, Math.max(0.85, Number(preview.heightScale) || 1))
      : character.userData.rig.height;
    if (portrait) {
      // Frame the head, not the room. The old 1.08 m portrait distance kept a
      // third of the panel on the floor, which hid the detail the view exists
      // for. Portrait lights sit closer and lower so the face has a cheekbone
      // and a jaw rather than flat frontal light.
      const rig = character.userData.rig;
      const headH = height * 0.142;
      const focusY = licensed ? height * 0.92 : rig.headGroup.position.y + headH * 0.04;
      // 0.95 m at 24° puts the whole head in frame with a little neck: the old
      // 0.66 m filled the stage with the crown and cropped the face.
      camera.position.set(0, focusY + headH * 0.02, licensed ? 1.02 : 0.95);
      camera.lookAt(0, focusY - headH * 0.02, 0);
      camera.fov = licensed ? 26 : 24;
      if (lights && !licensed) {
        lights.key.position.set(0.95, 2.0, 1.7);
        lights.key.intensity = 2.6;
        lights.fill.position.set(-0.9, 1.6, 1.3);
        lights.fill.intensity = 6;
        lights.rim.position.set(-0.8, 1.8, -1.6);
        // A teal rim on dark hair read as mint; portraits use a warm edge.
        lights.rim.color.set('#ffe6d2');
        lights.rim.intensity = 0.9;
        if (scene) scene.environmentIntensity = 0.22;
      }
    } else {
      camera.position.set(0, Math.max(1.05, height * 0.64), licensed ? 4.6 : 4.25);
      camera.lookAt(0, height * 0.5, 0);
      camera.fov = 30;
      if (lights && !licensed) {
        setLightingPreset(lightingPreset);
        if (scene) scene.environmentIntensity = 0.3;
      }
    }
    camera.updateProjectionMatrix();
  }

  function clearFigure() {
    photoMaterials?.dispose();
    photoMaterials=null;
    const token = ++figureToken;
    if (identityFigure) {
      turntable.remove(identityFigure.lod);
      identityFigure.dispose?.();
      identityFigure = null;
      character = null;
    }
    if (character) {
      turntable.remove(character);
      character.traverse((node) => {
        if (node.isMesh) node.geometry?.dispose?.();
      });
      character = null;
    }
    return token;
  }

  function refreshPhotoMaterials() {
    photoMaterials?.dispose();
    photoMaterials = photoTools && character && !importedFigure && !generatedActor ?
      applyHumanPhotoPreview(character,{face:photoFace,artwork:photoArtwork}) : null;
    photoHost.dataset.faceApplied=String(photoMaterials?.faceApplied===true);
    photoHost.dataset.artworkApplied=String(photoMaterials?.artworkApplied===true);
  }

  function clearPhotoTools() {
    const panel=photoTools;
    photoTools=null;
    photoMaterials?.dispose();
    photoMaterials=null;
    photoFace=null;
    photoArtwork=null;
    panel?.dispose();
    photoHost.hidden=true;
    overlay.classList.remove('is-human-photo');
    photoHost.dataset.faceApplied='false';
    photoHost.dataset.artworkApplied='false';
  }

  function syncPhotoTools(enabled) {
    if(!enabled){clearPhotoTools();return;}
    if(photoTools)return;
    photoHost.hidden=false;
    overlay.classList.add('is-human-photo');
    photoTools=mountHumanPhotoTools(photoHost,{
      onFace(face){
        if(!photoTools||disposed)return;
        photoFace=face;
        refreshPhotoMaterials();
        updateExchange();
      },
      onArtwork(artwork){
        if(!photoTools||disposed)return;
        photoArtwork=artwork;
        rebuildFigure();
        updateExchange();
      },
    });
  }

  function photoOutfit() {
    // Model this dressing-room choice in a separate copy. Never save an
    // automatically selected outfit, source photo, skin sample or texture.
    const garment=photoArtwork?.garment;
    if(!garment || garment==='sneakers')return preview;
    const choices={hoodie:'chester-hoodie',tee:'808-tee',jacket:'original'};
    const castOutfit=garment==='jacket' ?
      (String(preview.castOutfit).startsWith('female')?'female-punk':'male-suit') : preview.castOutfit;
    return {...preview,castOutfit,drip:{...preview.drip,top:choices[garment],inkFit:'covered'}};
  }

  function addProceduralFigure() {
    character = buildStudioCharacter(generatedActor||photoOutfit(), { detail: mobileStudio ? 'mobile' : 'hero', physicalSkin:true });
    character.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.frustumCulled = false;
      }
    });
    turntable.add(character);
    refreshPhotoMaterials();
    rebuildCamera();
    const outfit = avatarOutfitById(preview.castOutfit) || AVATAR_OUTFITS[0];
    status.textContent = generatedActor ? generatedLabel+' · temporary actor' :
      `${identityEntry().label} · ${outfit.label} · ${outfit.wear} · face rig`;
  }

  async function rebuildFigure() {
    if (!renderer || importedFigure) return;
    const token = clearFigure();
    const mirrorRequest = mirrorOnly ? {selection:mirrorSelection,style:normalizeDrip(preview.drip).hair,selected:mirrorIntent===mirrorSelection} : null;
    errorLine.classList.add('hidden');
    const identity = identityEntry();
    if (identity.kind === 'procedural') {
      addProceduralFigure();
      return;
    }
    status.textContent = `Loading ${identity.label}…`;
    try {
      const figure = playableOnly
        ? await loadPlayableFigure({ avatar: preview, mobile: !!window.matchMedia?.('(pointer: coarse)').matches, role: clip })
        : await loadIdentityFigure(identity, { role: clip, avatar: preview });
      if (disposed || token !== figureToken) {
        figure.dispose?.();
        return;
      }
      identityFigure = figure;
      character = identityFigure.lod;
      const clampScale = (value) => Math.min(1.15, Math.max(0.85, Number(value) || 1));
      character.scale.set(clampScale(preview.buildScale), clampScale(preview.heightScale), clampScale(preview.buildScale));
      character.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.frustumCulled = false;
        }
      });
      turntable.add(character);
      if (mirrorRequest && mirrorRequest.selection===mirrorSelection) {
        mirrorFrame=mirrorRequest;
        if(mirrorRequest.selected){
          const hair=character.getObjectByName('player-drip-hair');
          if(hair?.userData.groomingStyle==='avatar-groom-hair-'+enhancedHairId(mirrorRequest.style)){
            const savedAfter=hair.onAfterRender;
            hair.onAfterRender=function(...args){savedAfter?.apply(this,args);if(args[2]===camera)mirrorRequest.drawn=true;};
          }
        }
      }
      rebuildCamera();
      status.textContent = wardrobeOnly ? `${identity.label} · ${identity.license}` :
        `${identity.label} · ${identity.license} · ${identity.rig}${identity.faceRig ? ' · face rig' : ' · fixed face'}`;
    } catch (error) {
      if (disposed || token !== figureToken) return;
      // A preview/network failure is not a player's decision to replace
      // their saved identity. Keep the selected controls and save data intact.
      if (!playableOnly) addProceduralFigure();
      status.textContent = playableOnly ? 'Approved 3D model unavailable' : 'Studio 2026 preview fallback';
      errorLine.textContent = `${identity.label} could not load for this preview. Your selected identity and outfit are unchanged.`;
      errorLine.classList.remove('hidden');
      console.warn('[studio] identity preview unavailable', error);
    }
  }

  function setRowEnabled(row, enabled) {
    if (!row) return;
    row.querySelectorAll('button, select, input').forEach((el) => {
      el.disabled = !enabled;
    });
    row.classList.toggle('is-locked', !enabled);
  }

  function syncControlState() {
    const identity = identityEntry();
    const procedural = identity.kind === 'procedural';
    const licensed = !procedural;
    // Face controls only for procedural
    [faceRow, eyeRow, browRow, skinRow, finishRow, hairRow, hairColorRow, beardRow, expressionRow, faceRigRows].forEach((row) => {
      setRowEnabled(row, procedural);
    });
    setRowEnabled(bodyRow, procedural);
    setRowEnabled(outfitRow, procedural || identity.kind === 'authored');
    colorwaySelect.disabled = identity.kind === 'authored';
    colorwaySelect.value = preview.outfit;
    faceRigRows.querySelectorAll('input').forEach((input) => {
      input.disabled = licensed;
    });
    faceRigRows.classList.toggle('is-locked', licensed);
    sourceNote.textContent = procedural
      ? 'Studio 2026: continuous face shape, expression presets and the procedural fallback. Jaw, lids, gaze and brows are real pivots.'
      : identity.kind === 'casual'
        ? 'Casual Man: fully rigged, fixed face. Colourway changes the jacket and jeans, not their cut.'
        : `${identity.label} · ${identity.license} · fixed authored face (${identity.faceRig ? 'face rig' : 'no facial bones'}). Choose an outfit below or switch to Studio 2026 for expression controls.`;
  }

  function renderSource() {
    const active = identityEntry();
    optionButtons(
      sourceRow,
      PLAYER_IDENTITY_OPTIONS.filter(entry => !playableOnly || entry.id === active.id).map((entry) => ({
        id: entry.id,
        label: entry.kind === 'procedural' ? `${entry.label} · face rig` : `${entry.label} · ${entry.license}`,
      })),
      active.id,
      (id) => {
        if (id === active.id) return;
        const next = PLAYER_IDENTITY_OPTIONS.find((entry) => entry.id === id);
        if (!next) return;
        const switched = applyIdentity(preview, id, PLAYER_IDENTITY_OPTIONS);
        preview.identityId = switched.identityId;
        preview.bodySource = switched.bodySource;
        const resolved = identityEntry();
        if (resolved.outfits?.length) preview.castOutfit = resolved.defaultOutfit;
        renderSource();
        renderOutfits();
        rebuildFigure();
        saveToHistory();
      },
    );
    syncControlState();
  }

  // --------------------------------------------------------------- controls --

  function setCategory(categoryId) {
    currentCategory = categoryId;
    // Update category tabs
    categoryTabs.querySelectorAll('.w-studio-category').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.category === categoryId);
      btn.setAttribute('aria-selected', btn.dataset.category === categoryId);
    });
    // Render subcategories and controls
    renderSubcategories();
    renderControls();
  }

  function renderSubcategories() {
    let subcats = [];
    switch (currentCategory) {
      case 'face': subcats = FACE_SUBCATEGORIES; break;
      case 'body': subcats = BODY_SUBCATEGORIES; break;
      case 'hair': subcats = HAIR_SUBCATEGORIES; break;
      case 'clothing': subcats = CLOTHING_SUBCATEGORIES; break;
      case 'preview': subcats = []; break;
    }
    subcategoryTabs.innerHTML = '';
    if (subcats.length === 0) {
      subcategoryTabs.style.display = 'none';
      return;
    }
    subcategoryTabs.style.display = 'flex';
    subcats.forEach((sub, i) => {
      const isActive = (currentCategory === 'face' && currentFaceSub === sub.id) ||
                       (currentCategory === 'body' && currentBodySub === sub.id) ||
                       (currentCategory === 'hair' && currentHairSub === sub.id) ||
                       (currentCategory === 'clothing' && currentClothingSub === sub.id);
      subcategoryTabs.appendChild(
        h('button', {
          type: 'button',
          class: `w-studio-subcategory ${isActive ? 'active' : ''}`,
          role: 'tab',
          'data-subcategory': sub.id,
          text: sub.label,
          onclick: () => setSubcategory(sub.id),
        })
      );
    });
  }

  function setSubcategory(subId) {
    switch (currentCategory) {
      case 'face': currentFaceSub = subId; break;
      case 'body': currentBodySub = subId; break;
      case 'hair': currentHairSub = subId; break;
      case 'clothing': currentClothingSub = subId; break;
    }
    renderSubcategories();
    renderControls();
  }

  function renderControls() {
    controlsContainer.innerHTML = '';
    const identity = identityEntry();
    const procedural = identity.kind === 'procedural';

    switch (currentCategory) {
      case 'face':
        if (!procedural) {
          controlsContainer.appendChild(h('p', { class: 'w-fineprint', text: 'Face controls are only available for the Studio 2026 procedural body. Switch identity to access them.' }));
          return;
        }
        renderFaceControls();
        break;
      case 'body':
        if (!procedural) {
          controlsContainer.appendChild(h('p', { class: 'w-fineprint', text: 'Body controls are only available for the Studio 2026 procedural body. Switch identity to access them.' }));
          return;
        }
        renderBodyControls();
        break;
      case 'hair':
        if (!procedural) {
          controlsContainer.appendChild(h('p', { class: 'w-fineprint', text: 'Hair controls are only available for the Studio 2026 procedural body. Switch identity to access them.' }));
          return;
        }
        renderHairControls();
        break;
      case 'clothing':
        renderClothingControls();
        break;
      case 'preview':
        renderPreviewControls();
        break;
    }
  }

  /**
   * Redraw every surface that reads `preview`. Undo, redo, randomise and the
   * looks dock all need it: the figure is rebuilt by the caller, and without
   * this the sliders and option buttons keep showing the value the figure no
   * longer has. It was referenced but never defined, so undo, redo and
   * randomise each threw a ReferenceError after rebuilding the model.
   */
  function renderAllControls() {
    updateExchange();
    if (wardrobeOnly) {
      renderDripControls();
      if (!mirrorOnly) renderLooks();
      return;
    }
    nameInput.value=preview.name;
    heightRange.value = String(preview.heightScale);
    buildRange.value = String(preview.buildScale);
    heightValue.textContent = `${Math.round(preview.heightScale * 100)}%`;
    buildValue.textContent = `${Math.round(preview.buildScale * 100)}%`;
    renderSource();
    renderOutfits();
    renderBody();
    renderFace();
    renderClips();
    renderControls();
    renderLooks();
    syncControlState();
  }

  function renderDripControls() {
    const selected = normalizeDrip(preview.drip);
    controlsContainer.replaceChildren(...Object.entries(DRIP_CATALOG).filter(([slot])=>!mirrorOnly||slot==='hair').map(([slot, allItems]) => { const items=mirrorOnly?allItems.filter(item=>mirrorStyles.has(item.id)):allItems; return
      h('fieldset', { class: 'w-drip-slot' },
        h('legend', { text: DRIP_LABELS[slot] }),
        ...items.map(item => h('button', {
          type: 'button', class: 'w-drip-choice', 'aria-pressed': String(selected[slot] === item.id),
          'data-drip-id': item.id, 'data-drip-slot': slot,
          onclick: () => {
            if (!mirrorOnly && selected[slot] === item.id) return;
            preview.drip = { ...selected, [slot]: item.id };
            if(mirrorOnly){mirrorIntent=++mirrorSelection;mirrorFrame=null;delete overlay.dataset.mirrorRendered;void rebuildFigure();}
            else scheduleRebuild();
            renderDripControls();
            controlsContainer.querySelector(`[data-drip-slot="${slot}"][data-drip-id="${item.id}"]`)?.focus({ preventScroll: true });
            saveToHistory();
          },
        },
        item.color ? h('span', { class: 'w-drip-swatch', style: 'background:' + item.color, 'aria-hidden': 'true' }) : null,
        h('span', { text: mirrorOnly ? mirrorStyles.get(item.id) : item.label }))),
      ); }));
  }

  function renderFaceControls() {
    const subcat = FACE_SUBCATEGORIES.find(s => s.id === currentFaceSub);
    if (!subcat) return;

    const look = resolveStudioLook(preview);

    subcat.controls.forEach(key => {
      if (key === 'face') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Face Shape' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.face.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.face === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.face = entry.id; renderFaceControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'eyes') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Eye Color' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.eyes.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.eyes === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.eyes = entry.id; renderFaceControls(); rebuildFigure(); saveToHistory(); },
                  style: { borderLeft: `4px solid ${entry.color}` }
                })
              )
            )
          )
        );
      } else if (key === 'brow') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Brow Shape' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.brow.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.brow === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.brow = entry.id; renderFaceControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'facialHair') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Facial Hair' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.facialHair.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.facialHair === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.facialHair = entry.id; renderFaceControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'skinFinish') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Skin Finish' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.skinFinish.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.skinFinish === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.skinFinish = entry.id; renderFaceControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'faceExpression') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Expression' }),
            h('div', { class: 'w-option-row' },
              FACE_EXPRESSIONS.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${preview.faceExpression === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.faceExpression = entry.id; renderFaceControls(); if (character) updateStudioFace(character, { time: clock, expression: entry.id }); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'hairline') {
        const control = FACE_RIG_CONTROLS[key];
        controlsContainer.appendChild(createSlider(
          control.label, control.min, control.max, control.step,
          preview.faceRig[key] || control.default,
          (val) => { preview.faceRig = { ...resolveFaceRig(preview), [key]: val }; scheduleRebuild(); },
          control.label
        ));
      } else {
        // Face rig slider
        const control = FACE_RIG_CONTROLS[key];
        if (control) {
          controlsContainer.appendChild(createSlider(
            control.label, control.min, control.max, control.step,
            preview.faceRig[key] || control.default,
            (val) => { preview.faceRig = { ...resolveFaceRig(preview), [key]: val }; scheduleRebuild(); },
            control.label
          ));
        }
      }
    });
  }

  function renderBodyControls() {
    const subcat = BODY_SUBCATEGORIES.find(s => s.id === currentBodySub);
    if (!subcat) return;

    subcat.controls.forEach(key => {
      if (key === 'bodyType') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Body Type' }),
            h('div', { class: 'w-option-row' },
              APPEARANCE.bodyTypes.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${preview.bodyType === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => {
                    preview.bodyType = entry.id;
                    const body = APPEARANCE.bodyTypes.find(b => b.id === entry.id);
                    const outfit = avatarOutfitById(preview.castOutfit) || AVATAR_OUTFITS[0];
                    preview.buildScale = Number(clamp(body.build, 0.85, 1.15).toFixed(2));
                    preview.heightScale = Number(clamp((body.height / outfit.height) * 1.02, 0.88, 1.12).toFixed(2));
                    buildRange.value = String(preview.buildScale);
                    heightRange.value = String(preview.heightScale);
                    buildValue.textContent = `${Math.round(preview.buildScale * 100)}%`;
                    heightValue.textContent = `${Math.round(preview.heightScale * 100)}%`;
                    renderBodyControls();
                    rebuildFigure();
                    saveToHistory();
                  }
                })
              )
            )
          )
        );
      } else if (key === 'heightScale') {
        controlsContainer.appendChild(createSlider(
          'Height', 0.88, 1.12, 0.01,
          preview.heightScale,
          (val) => { preview.heightScale = val; heightRange.value = String(val); heightValue.textContent = `${Math.round(val * 100)}%`; scheduleRebuild(); },
          'Height'
        ));
      } else if (key === 'buildScale') {
        controlsContainer.appendChild(createSlider(
          'Build', 0.85, 1.15, 0.01,
          preview.buildScale,
          (val) => { preview.buildScale = val; buildRange.value = String(val); buildValue.textContent = `${Math.round(val * 100)}%`; scheduleRebuild(); },
          'Build'
        ));
      }
    });
  }

  function renderHairControls() {
    const subcat = HAIR_SUBCATEGORIES.find(s => s.id === currentHairSub);
    if (!subcat) return;

    subcat.controls.forEach(key => {
      if (key === 'hair') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Hair Style' }),
            h('div', { class: 'w-option-row w-hair-grid' },
              [...APPEARANCE.hairStyles,...BARBER_HAIR.filter(e=>e.id!=='original'&&!APPEARANCE.hairStyles.some(a=>a.id===e.id))].map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${(normalizeDrip(preview.drip).hair==='original'?preview.hair:normalizeDrip(preview.drip).hair) === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => {
                    const standard=APPEARANCE.hairStyles.some(e=>e.id===entry.id);
                    if(standard)preview.hair=entry.id;
                    preview.drip={...normalizeDrip(preview.drip),hair:standard?'original':entry.id};
                    renderControls();rebuildFigure();saveToHistory();
                  }
                })
              )
            )
          )
        );
      } else if (key === 'hairColor') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Hair Color' }),
            h('div', { class: 'w-option-row w-color-grid' },
              APPEARANCE.hairColors.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option w-color-swatch ${preview.hairColor === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  style: { background: entry.color, border: preview.hairColor === entry.id ? '2px solid #7cf6c9' : 'none' },
                  onclick: () => { preview.hairColor = entry.id; renderHairControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      } else if (key === 'facialHair') {
        const look = resolveStudioLook(preview);
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Facial Hair' }),
            h('div', { class: 'w-option-row' },
              STUDIO_APPEARANCE.facialHair.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${look.facialHair === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.facialHair = entry.id; renderHairControls(); rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      }
    });
  }

  function renderClothingControls() {
    const subcat = CLOTHING_SUBCATEGORIES.find(s => s.id === currentClothingSub);
    if (!subcat) return;

    subcat.controls.forEach(key => {
      if (key === 'outfit') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Outfit' }),
            colorwaySelect,
            h('div', { class: 'w-studio-outfits' }, outfitRow)
          )
        );
      } else if (key === 'accessory') {
        controlsContainer.appendChild(
          h('div', { class: 'w-studio-control-group' },
            h('span', { class: 'w-label', text: 'Accessory' }),
            h('div', { class: 'w-option-row' },
              APPEARANCE.accessories.map(entry =>
                h('button', {
                  type: 'button',
                  class: `w-option ${preview.accessory === entry.id ? 'active' : ''}`,
                  'data-id': entry.id,
                  text: entry.label,
                  onclick: () => { preview.accessory = entry.id; rebuildFigure(); saveToHistory(); }
                })
              )
            )
          )
        );
      }
    });
    renderOutfits();
  }

  function renderPreviewControls() {
    controlsContainer.innerHTML = '';
    controlsContainer.appendChild(
      h('div', { class: 'w-studio-control-group' },
        h('span', { class: 'w-label', text: 'Camera Views' }),
        h('div', { class: 'w-option-row' },
          [
            { id: 'front', label: 'Front', icon: '⬜' },
            { id: 'three-quarter', label: '3/4', icon: '◐' },
            { id: 'side', label: 'Side', icon: '⏹' },
            { id: 'back', label: 'Back', icon: '⬛' },
          ].map(view =>
            h('button', {
              type: 'button',
              class: 'w-option w-view-btn',
              'data-view': view.id,
              text: view.icon,
              title: view.label,
              onclick: () => setView(view.id),
            })
          )
        )
      )
    );
    controlsContainer.appendChild(
      h('div', { class: 'w-studio-control-group' },
        h('span', { class: 'w-label', text: 'Animation Preview' }),
        h('div', { class: 'w-option-row' },
          PREVIEW_CLIPS.map(entry =>
            h('button', {
              type: 'button',
              class: `w-option ${clip === entry.id ? 'active' : ''}`,
              'data-clip': entry.id,
              text: entry.label,
              onclick: () => { clip = entry.id; renderPreviewControls(); },
            })
          )
        )
      )
    );
    controlsContainer.appendChild(
      h('div', { class: 'w-studio-control-group' },
        h('span', { class: 'w-label', text: 'Screenshot' }),
        h('button', {
          class: 'w-btn primary',
          type: 'button',
          text: '📸 Capture Portrait (1200×1600)',
          onclick: () => captureScreenshot(),
        })
      )
    );
    controlsContainer.appendChild(
      h('div', { class: 'w-studio-control-group' },
        h('span', { class: 'w-label', text: 'Zoom & Rotation' }),
        h('div', { class: 'w-two-col' },
          h('div', { class: 'w-field' },
            h('span', { class: 'w-label', text: 'Zoom' }),
            h('input', {
              class: 'w-range', type: 'range', min: '1.5', max: '8', step: '0.1',
              value: String(camera ? camera.position.z : 4.25),
              oninput: (event) => { if (camera) camera.position.z = Number(event.target.value); }
            })
          ),
          h('div', { class: 'w-field' },
            h('span', { class: 'w-label', text: 'Rotation' }),
            h('input', {
              class: 'w-range', type: 'range', min: '0', max: '6.28', step: '0.01',
              value: String(turntable ? turntable.rotation.y : 0),
              oninput: (event) => { if (turntable) { turntable.rotation.y = Number(event.target.value); spin = 0; } }
            })
          )
        )
      )
    );
  }

  function setView(view) {
    if (!turntable) return;
    const views = {
      front: 0,
      'three-quarter': -Math.PI / 4,
      side: Math.PI / 2,
      back: Math.PI,
    };
    turntable.rotation.y = views[view] || 0;
    spin = 0;
    // Update preview controls buttons
    controlsContainer.querySelectorAll('.w-view-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
  }

  function setLightingPreset(presetId) {
    lightingPreset = presetId;
    const preset = LIGHTING_PRESETS[presetId] || LIGHTING_PRESETS.studio;
    if (!lights) return;

    lights.key.intensity = preset.key.intensity;
    lights.key.color.set(preset.key.color);
    lights.key.position.set(...preset.key.pos);

    lights.rim.intensity = preset.rim.intensity;
    lights.rim.color.set(preset.rim.color);
    lights.rim.position.set(...preset.rim.pos);

    lights.fill.intensity = preset.fill.intensity;
    lights.fill.color.set(preset.fill.color);
    lights.fill.position.set(...preset.fill.pos);
    if (preset.fill.decay) lights.fill.decay = preset.fill.decay;

    lights.hemi.color.set(preset.hemi.sky);
    lights.hemi.groundColor.set(preset.hemi.ground);
    lights.hemi.intensity = preset.hemi.intensity;

    // Update UI
    document.querySelectorAll('[data-lighting]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lighting === presetId);
    });
  }

  function captureScreenshot() {
    if (!renderer) return;
    const originalSize = { width: renderer.domElement.width, height: renderer.domElement.height };
    const captureWidth = 1200;
    const captureHeight = 1600;
    renderer.setSize(captureWidth, captureHeight, false);
    camera.aspect = captureWidth / captureHeight;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const dataURL = renderer.domElement.toDataURL('image/png');
    // Restore
    renderer.setSize(originalSize.width, originalSize.height, false);
    camera.aspect = originalSize.width / originalSize.height;
    camera.updateProjectionMatrix();
    // Download
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = `tgg-avatar-${Date.now()}.png`;
    link.click();
    // Toast
    showToast('Portrait captured!');
  }

  function showToast(message) {
    let toast = document.querySelector('.w-studio-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'w-studio-toast';
      toast.style.cssText = `
        position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
        padding: 12px 24px; border-radius: 8px;
        background: rgba(6,7,10,.95); border: 1px solid #7cf6c9;
        color: #7cf6c9; font-size: 13px; font-weight: 500;
        z-index: 10001; opacity: 0; transition: opacity .3s ease;
      `;
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = '1';
    setTimeout(() => { toast.style.opacity = '0'; }, 2000);
  }

  function renderOutfits() {
    const identity = identityEntry();
    const options = identity.kind === 'procedural'
      ? AVATAR_OUTFITS
      : identity.kind === 'authored'
        ? identity.outfits.map((entry) => ({ id: entry.id, label: entry.label }))
        : [];
    if (options.length && !options.some((entry) => entry.id === preview.castOutfit)) {
      preview.castOutfit = options[0].id;
    }
    optionButtons(
      outfitRow,
      options,
      preview.castOutfit,
      (id) => {
        preview.castOutfit = id;
        renderOutfits();
        rebuildFigure();
        saveToHistory();
      },
      'w-studio-outfit',
    );
    syncControlState();
  }

  function renderBody() {
    optionButtons(bodyRow, APPEARANCE.bodyTypes, preview.bodyType, (id) => {
      preview.bodyType = id;
      const body = APPEARANCE.bodyTypes.find((entry) => entry.id === id);
      const outfit = avatarOutfitById(preview.castOutfit) || AVATAR_OUTFITS[0];
      preview.buildScale = Number(clamp(body.build, 0.85, 1.15).toFixed(2));
      preview.heightScale = Number(clamp((body.height / outfit.height) * 1.02, 0.88, 1.12).toFixed(2));
      buildRange.value = String(preview.buildScale);
      heightRange.value = String(preview.heightScale);
      buildValue.textContent = `${Math.round(preview.buildScale * 100)}%`;
      heightValue.textContent = `${Math.round(preview.heightScale * 100)}%`;
      renderBody();
      rebuildFigure();
      saveToHistory();
    });
    syncControlState();
  }

  function renderFace() {
    const look = resolveStudioLook(preview);
    optionButtons(faceRow, STUDIO_APPEARANCE.face, look.face, (id) => {
      preview.face = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(eyeRow, STUDIO_APPEARANCE.eyes, look.eyes, (id) => {
      preview.eyes = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(browRow, STUDIO_APPEARANCE.brow, look.brow, (id) => {
      preview.brow = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(skinRow, APPEARANCE.skinTones, preview.skin, (id) => {
      preview.skin = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(finishRow, STUDIO_APPEARANCE.skinFinish, look.skinFinish, (id) => {
      preview.skinFinish = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(hairRow, APPEARANCE.hairStyles, preview.hair, (id) => {
      preview.hair = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(hairColorRow, APPEARANCE.hairColors, preview.hairColor, (id) => {
      preview.hairColor = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(beardRow, STUDIO_APPEARANCE.facialHair, look.facialHair, (id) => {
      preview.facialHair = id;
      renderFace();
      rebuildFigure();
      saveToHistory();
    });
    optionButtons(expressionRow, FACE_EXPRESSIONS, preview.faceExpression, (id) => {
      preview.faceExpression = id;
      if (character) updateStudioFace(character, { time: clock, expression: id });
      renderFace();
      saveToHistory();
    });
    renderFaceRig();
    syncControlState();
  }

  function renderFaceRig() {
    const rig = resolveFaceRig(preview);
    faceRigRows.innerHTML = '';
    Object.entries(FACE_RIG_CONTROLS).forEach(([key, control]) => {
      const value = h('span', { class: 'w-studio-value', text: `${Math.round(rig[key] * 100)}%` });
      const input = h('input', {
        class: 'w-range',
        type: 'range',
        min: String(control.min),
        max: String(control.max),
        step: String(control.step),
        value: String(rig[key]),
        'aria-label': control.label,
        oninput: (event) => {
          preview.faceRig = { ...resolveFaceRig(preview), [key]: Number(event.target.value) };
          value.textContent = `${Math.round(Number(event.target.value) * 100)}%`;
          scheduleRebuild();
        },
      });
      faceRigRows.appendChild(
        h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: control.label }), input, value),
      );
    });
  }

  function renderClips() {
    optionButtons(clipRow, PREVIEW_CLIPS, clip, (id) => {
      clip = id;
      renderClips();
    }, 'w-studio-clip');
  }

  /**
   * The looks dock: named presets and three saved-look slots, pinned over the
   * preview so a player can jump between whole appearances without walking the
   * tabs. It writes the same `preview` object every other control writes, so
   * undo covers it and the save path is unchanged.
   */
  function applyLookPatch(patch) {
    if (wardrobeOnly) {
      if (patch?.outfit) preview.outfit = patch.outfit;
      preview.drip = normalizeDrip(patch?.drip);
      rebuildFigure();
      renderAllControls();
      saveToHistory();
      return;
    }
    // normaliseAppearance is the schema's guard: it clamps, fills and drops
    // anything it does not own. The identity fields are not appearance, so
    // they are carried across by hand instead of being reset by the patch.
    const keep = {
      name: preview.name,
      identityId: preview.identityId,
      bodySource: preview.bodySource,
      castOutfit: preview.castOutfit,
      faceExpression: preview.faceExpression,
    };
    Object.assign(preview, normaliseAppearance({ ...preview, ...patch }), keep);
    if (patch?.drip) preview.drip = normalizeDrip(patch.drip);
    preview.faceRig = resolveFaceRig(preview);
    rebuildFigure();
    renderAllControls();
    saveToHistory();
  }

  function loadSlot(slotId) {
    const look = loadLook(wardrobeState, slotId);
    if (!look) return;
    if (!writeLookSlots(setActiveSlot(wardrobeState, slotId))) return;
    applyLookPatch(look.appearance);
    renderLooks();
  }

  function storeSlot(slotId) {
    const label = wardrobeState.slots.find((slot) => slot.id === slotId)?.label || 'Look';
    if (!writeLookSlots(saveLook(wardrobeState, slotId, captureAppearance(preview), { label }))) return;
    renderLooks();
    status.textContent = `${label} saved.`;
  }

  function clearSlot(slotId) {
    if (!writeLookSlots(clearLook(wardrobeState, slotId))) return;
    renderLooks();
  }

  function writeLookSlots(next) {
    const result = onWardrobe?.(next);
    if (result?.ok === false) {
      errorLine.textContent = result.message || 'The saved looks could not be written.';
      errorLine.classList.remove('hidden');
      return false;
    }
    wardrobeState = next;
    return true;
  }

  function renderLooks() {
    // `activeSlot()` answers a slot, not an id: saving with the object itself
    // sent `[object Object]` to saveLook, which correctly ignored it.
    const active = activeSlot(wardrobeState);
    looksDock.innerHTML = '';
    looksDock.appendChild(
      h(
        'div',
        { class: 'w-studio-looks-head' },
        h('span', { class: 'w-kicker', text: 'LOOKS' }),
        h('span', { class: 'w-fineprint', text: 'Presets and saved looks' }),
      ),
    );
    const presets = h('div', { class: 'w-studio-look-row' });
    if (!wardrobeOnly) LOOK_PRESET_NAMES.forEach((name) => {
      presets.appendChild(
        h('button', {
          type: 'button',
          class: 'w-studio-look-chip',
          text: name,
          onclick: () => applyLookPatch(applyPreset(name)),
        }),
      );
    });
    if (!wardrobeOnly) looksDock.appendChild(presets);

    const slots = h('div', { class: 'w-studio-look-row' });
    wardrobeState.slots.forEach((slot) => {
      const filled = !slot.empty;
      const slotButton = h(
        'button',
        {
          type: 'button',
          class: `w-studio-look-slot ${slot.id === active.id ? 'active' : ''} ${filled ? 'filled' : ''}`,
          'aria-label': filled ? `Load ${slot.label}` : `Save the current look in ${slot.label}`,
          onclick: () => (filled ? loadSlot(slot.id) : storeSlot(slot.id)),
        },
        h('span', { class: 'w-studio-look-slot-name', text: slot.label }),
        h('span', { class: 'w-studio-look-slot-state', text: filled ? 'load' : 'empty' }),
      );
      slots.appendChild(
        h(
          'div',
          { class: 'w-studio-look-slot-wrap' },
          slotButton,
          filled
            ? h('button', {
                type: 'button',
                class: 'w-icon-btn w-studio-look-clear',
                text: '✕',
                'aria-label': `Clear ${slot.label}`,
                onclick: () => clearSlot(slot.id),
              })
            : null,
        ),
      );
    });
    looksDock.appendChild(slots);
    looksDock.appendChild(
      h('button', {
        type: 'button',
        class: 'w-btn w-studio-look-save',
        text: `Save current look into ${active.label}`,
        onclick: () => storeSlot(active.id),
      }),
    );
  }

  function updateExchange() {
    if (wardrobeOnly)return;
    const sculpt=identityEntry().kind==='procedural';
    performanceSection.hidden=!renderer||!sculpt||!!importedFigure;
    if(performanceSection.hidden&&performanceOpen)closeHumanPerformance();
    sculptButton.textContent=importedFigure ? 'Return to my avatar' : sculptBackup ? 'Back to playable look' : 'Human Sculpt';
    sculptButton.setAttribute('aria-pressed',String(sculpt||!!importedFigure));
    importButton.disabled=exchangeBusy;
    const photoActive=Boolean(photoFace||photoArtwork);
    exportButton.disabled=exchangeBusy||!sculpt||!!importedFigure||photoActive||!!generatedActor;
    photoPrivacyNote.hidden=!photoActive;
    exportButton.title=photoActive?'Clear local photo and artwork previews before exporting the sculpt.':'';
    syncPhotoTools(sculpt&&!importedFigure&&!!renderer);
    photoHost.inert=!!generatedActor;
    const footer=overlay.querySelector('#studio-save');
    footer.disabled=!!importedFigure||!!sculptBackup||!!generatedActor;
    for (const element of [controlsContainer,nameInput,sourceRow,categoryTabs,subcategoryTabs,overlay.querySelector('.w-studio-actions-row')]) {
      if(element)element.inert=!!importedFigure||!!generatedActor;
    }
    looksDock.inert=!!importedFigure||!!sculptBackup||!!generatedActor;
    const population=overlay.querySelector('#studio-population');
    if(population)population.disabled=!!importedFigure||!!sculptBackup||!!generatedActor;
  }

  function closeHumanPerformance({restore=false}={}) {
    const needsRestore=!!generatedActor;
    ++performanceRun;performanceOpen=false;
    overlay.classList.remove('has-human-performance');
    performancePanel?.dispose();performancePanel=null;
    generatedActor=null;generatedLabel=null;humanPose=null;humanMouth=null;applyPerformanceFrame=null;
    performanceHost.hidden=true;performanceHost.replaceChildren();
    performanceButton.setAttribute('aria-expanded','false');
    performanceStatus.textContent='';
    if(restore&&needsRestore&&!disposed&&!importedFigure)void rebuildFigure();
  }

  async function toggleHumanPerformance() {
    if(performanceOpen){closeHumanPerformance({restore:true});updateExchange();return;}
    if(wardrobeOnly||!renderer||identityEntry().kind!=='procedural'||importedFigure||exchangeBusy)return;
    const run=++performanceRun;
    performanceOpen=true;performanceHost.hidden=false;
    overlay.classList.add('has-human-performance');
    performanceButton.setAttribute('aria-expanded','true');
    performanceStatus.textContent='Opening local performance preview…';
    try{
      const module=await import('../human-studio/panel.js');
      if(disposed||run!==performanceRun)return;
      applyPerformanceFrame=module.applyHumanPerformanceFrame;
      performancePanel=module.mountHumanPerformance(performanceHost,{mobile:mobileStudio,
        onPose(value){humanPose=value;},
        onMouth(value){humanMouth=value;},
        onAvatar(avatar,row){
          generatedActor={...avatar,name:preview.name};generatedLabel=row.label;
          performanceStatus.textContent='Temporary actor only. Close Population & performance to return to your sculpt.';
          updateExchange();void rebuildFigure();
        },
      });
      performanceStatus.textContent='';
    }catch{
      if(run!==performanceRun)return;
      closeHumanPerformance();
      performanceStatus.textContent='Could not open the local performance preview.';
    }
    updateExchange();
  }

  function discardImport() {
    if(!importedFigure)return;
    turntable.remove(importedFigure);
    releaseHumanPreview(importedFigure);
    importedFigure=null;
    portrait=portraitReturn;
    overlay.classList.toggle('is-portrait',portrait);
  }

  function enableSculpt() {
    if(playableOnly&&!sculptBackup){
      sculptBackup=structuredClone(preview);
      playableHistory={entries:history.slice(),index:historyIndex};
      history.splice(0);historyIndex=-1;
    }
    preview.identityId='studio-2026';
    preview.bodySource='procedural';
    preview.faceRig=resolveFaceRig(preview);
  }

  function toggleSculpt() {
    if(exchangeBusy)return;
    if(performanceOpen)closeHumanPerformance({restore:true});
    if(importedFigure){
      discardImport();
      exchangeStatus.textContent='Back to your avatar. No career data changed.';
    } else if(sculptBackup){
      Object.assign(preview,sculptBackup);
      sculptBackup=null;
      history.splice(0,history.length,...playableHistory.entries);
      historyIndex=playableHistory.index;
      playableHistory=null;
      exchangeStatus.textContent='Playable look restored.';
      renderAllControls();rebuildFigure();updateHistoryButtons();
      return;
    } else {
      enableSculpt();
      exchangeStatus.textContent=playableOnly ? 'Editable studio preview. Export this sculpt to keep it; the live player keeps the approved rig.' :
        'Edit face, body and hair, or export your sculpt as a local GLB.';
      setCategory('face');
    }
    renderAllControls();
    rebuildFigure();
    saveToHistory();
  }

  async function importAvatar(file) {
    if(exchangeBusy)return;
    if(performanceOpen)closeHumanPerformance({restore:true});
    const run=++exchangeRun;
    exchangeBusy=true;
    exchangeStatus.textContent='Checking local avatar…';
    updateExchange();
    try {
      const loaded=await loadHumanGLB(file);
      if(disposed||run!==exchangeRun){releaseHumanPreview(loaded.model);return;}
      discardImport();
      if(loaded.look){
        enableSculpt();
        Object.assign(preview,loaded.look);
        setCategory('face');
        renderAllControls();
        rebuildFigure();
        saveToHistory();
        exchangeStatus.textContent='Editable TGG sculpt restored. No career data changed.';
      } else {
        if(!turntable){releaseHumanPreview(loaded.model);throw new Error('3D preview is unavailable on this device.');}
        clearFigure();
        portraitReturn=portrait;
        portrait=false;
        overlay.classList.remove('is-portrait');
        importedFigure=loaded.model;
        turntable.add(importedFigure);
        rebuildCamera();
        status.textContent='Local GLB · static preview';
        exchangeStatus.textContent='External GLB preview only. Not imported into your career.';
        updateExchange();
      }
    } catch(error){
      if(!disposed)exchangeStatus.textContent=error instanceof SyntaxError ? 'The GLB document could not be read.' : error.message || 'Cannot open that GLB.';
    } finally {
      exchangeBusy=false;
      if(!disposed)updateExchange();
    }
  }

  async function exportAvatar() {
    if(exchangeBusy||identityEntry().kind!=='procedural'||importedFigure||photoFace||photoArtwork||generatedActor)return;
    exchangeBusy=true;
    exchangeStatus.textContent='Preparing your portable sculpt…';
    updateExchange();
    try{
      const bytes=await exportHumanGLB(structuredClone(preview));
      if(disposed)return;
      const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
      const link=h('a',{href:url,download:'tgg-avatar.glb'});
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      exchangeStatus.textContent='GLB saved locally. Import it here to edit again.';
    }catch(error){
      if(!disposed)exchangeStatus.textContent=error.message||'This sculpt could not be exported.';
    }finally{
      exchangeBusy=false;
      if(!disposed)updateExchange();
    }
  }

  function save() {
    if(mirrorOnly || importedFigure || sculptBackup || generatedActor)return;
    if (playableOnly) Object.assign(preview, selectPlayableAvatar(preview));
    const identity = identityEntry();
    preview.identityId = identity.id;
    preview.bodySource = identity.kind === 'procedural' ? 'procedural' : 'licensed';
    if (identity.kind === 'authored') preview.castOutfit = identity.assetId;
    preview.faceRig = resolveFaceRig(preview);
    preview.faceExpression = resolveFaceExpression(preview);
    const check = validateAvatarConfig(preview);
    if (!check.ok) {
      errorLine.textContent = check.errors[0];
      errorLine.classList.remove('hidden');
      return;
    }
    const result = onSave?.({ ...preview, name: String(preview.name).trim() });
    if (result?.ok === false) {
      errorLine.textContent = result.message;
      errorLine.classList.remove('hidden');
      return;
    }
    close();
  }

  function close() {
    if (disposed) return;
    disposed = true;
    closePopulationBatch();
    clearPhotoTools();
    closeHumanPerformance();
    discardImport();
    if (rebuildTimer) clearTimeout(rebuildTimer);
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    }
    resizeObserver?.disconnect();
    if (identityFigure) {
      identityFigure.dispose?.();
      identityFigure = null;
      character = null;
    } else if (character) {
      character.traverse((node) => {
        if (node.isMesh) node.geometry?.dispose?.();
      });
    }
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('w-studio-open');
    overlay.remove();
    onClose?.();
  }

  function openPopulationBatch() {
    if(performanceOpen){closeHumanPerformance({restore:true});updateExchange();}
    let batchOverlay = document.querySelector('.w-character-batch-overlay');
    if (batchOverlay) return;
    let batchStudio = null;
    const closeBatch = () => {
      batchStudio?.destroy?.();
      batchStudio = null;
      batchOverlay?.remove();
      batchOverlay = null;
      closePopulationBatch = () => {};
    };
    closePopulationBatch = closeBatch;
    batchOverlay = h('div', {
      class: 'w-character-batch-overlay',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Character population batch studio',
    });
    const panel = h('section', { class: 'w-character-batch-panel' });
    const head = h('header', { class: 'w-character-batch-head' },
      h('div', {},
        h('span', { class: 'w-kicker', text: 'TGG CHARACTER PRODUCTION' }),
        h('h2', { text: 'Population Batch Studio' }),
        h('p', { class: 'w-fineprint', text: 'Generate, compare, outfit and save character specifications independently from your player and career save.' }),
      ),
      h('button', { class: 'w-btn', type: 'button', text: '✕ Close', onclick: closeBatch }),
    );
    const batchHost = h('div', { class: 'w-character-batch-host' });
    panel.append(head, batchHost);
    batchOverlay.append(panel);
    document.body.append(batchOverlay);
    batchStudio = mountCharacterBatchStudio(batchHost, {
      onApprove: (approved) => {
        status.textContent = `Population review queue received ${approved.length} character specifications. No game-world assets were changed.`;
      },
    });
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      if(importedFigure){event.preventDefault();toggleSculpt();return;}
      close();
    }
    if (!mirrorOnly && event.key === 'z' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (event.shiftKey) redo(); else undo();
    }
  }

  document.addEventListener('keydown', onKey);

  // Initial render
  saveToHistory(); // Save initial state
  if (wardrobeOnly) renderAllControls();
  else {
    renderSource();
    renderOutfits();
    renderBody();
    renderFace();
    renderClips();
    renderLooks();
  }
  updateExchange();
  if (renderer) rebuildFigure();

  return { close };
}

// Add category tab styles
const style = document.createElement('style');
style.textContent = `
[hidden].w-human-exchange { display:none; }
.w-human-exchange { display:flex; flex-wrap:wrap; gap:6px; margin:7px 0 5px; }
.w-human-exchange-status { flex-basis:100%; margin:2px 0; }
.w-human-performance-host { margin-top:6px; }
.w-avatar-studio.has-human-performance .w-studio-sidebar {
  min-height:0;
  overflow-y:auto;
  overscroll-behavior-y:contain;
  scroll-padding-block:10px;
}
@media (max-width:860px) {
  .w-avatar-studio.has-human-performance .w-studio-sidebar { overflow:visible; }
}
.w-avatar-studio.is-live-wardrobe .w-studio-shell { background:#0c1120; }
.is-live-wardrobe .w-studio-sidebar { min-height:0; padding:14px; overflow:auto; }
.is-live-wardrobe .w-studio-controls-scroll { flex:none; max-height:none; overflow:visible; padding:0; }
.is-live-wardrobe .w-studio-looks { position:static; flex:none; margin-top:12px; backdrop-filter:none; }
.is-live-wardrobe .w-studio-status { top:8px; bottom:auto; margin:0; pointer-events:none; }
.is-live-wardrobe #studio-builder,.is-live-wardrobe #studio-population { display:none; }
.w-drip-slot { display:flex; flex-wrap:wrap; gap:6px; border:0; padding:8px 0 11px; margin:0 0 8px; border-bottom:1px solid #303849; min-width:0; }
.w-drip-slot legend { font-weight:700; color:#ecdaa4; padding:0; }
.w-drip-choice { cursor:pointer; display:inline-flex; align-items:center; gap:7px; color:#eeedf3; background:#172232; border:1px solid #414d62; border-radius:8px; padding:7px 9px; min-height:44px; font:inherit; font-size:.86rem; max-width:100%; }
.w-drip-choice[aria-pressed="true"] { background:#303124; border-color:#dfc679; }
.w-drip-choice:focus-visible { outline:2px solid #f2d995; outline-offset:1px; }
.w-drip-swatch { display:inline-block; flex:none; width:13px; height:13px; border-radius:50%; box-shadow:0 0 0 1px #d5cbbb; }
@media (max-width: 680px) {
  .w-avatar-studio.is-live-wardrobe .w-studio-body { grid-template-columns:minmax(0,1fr); grid-template-rows:38% minmax(0,1fr); min-height:0; gap:3px; overflow:hidden; }
  .is-live-wardrobe .w-studio-preview { min-height:0; }
  .is-live-wardrobe .w-studio-stage { min-height:0; }
  .is-live-wardrobe .w-studio-head-actions #studio-front { display:none; }
  .is-live-wardrobe .w-studio-foot > .w-fineprint { display:none; }
}
.w-character-batch-overlay {
  position: fixed;
  inset: 0;
  z-index: 10020;
  display: grid;
  place-items: center;
  padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  background: rgba(3, 7, 12, .88);
  backdrop-filter: blur(10px);
}
.w-character-batch-panel {
  width: min(1100px, 100%);
  max-height: min(92dvh, 900px);
  overflow: auto;
  padding: 18px;
  border: 1px solid rgba(124,246,201,.28);
  border-radius: 18px;
  background: #0b1119;
  color: #eef2f6;
  box-shadow: 0 24px 90px rgba(0,0,0,.55);
}
.w-character-batch-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 14px;
}
.w-character-batch-head h2 { margin: 4px 0; }
.w-character-batch-host { min-width: 0; }
@media (max-width: 640px) {
  .w-character-batch-head { flex-direction: column; }
  .w-character-batch-panel { padding: 12px; }
}

.w-studio-categories {
  display: flex;
  gap: 6px;
  padding: 8px 0;
  border-bottom: 1px solid rgba(124,246,201,.2);
  overflow-x: auto;
  flex-wrap: wrap;
}
.w-studio-category {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: 20px;
  background: rgba(255,255,255,.05);
  color: #8d98a6;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: all .15s ease;
  white-space: nowrap;
}
.w-studio-category:hover {
  background: rgba(255,255,255,.1);
  color: #eef2f6;
}
.w-studio-category.active {
  background: linear-gradient(135deg, #7cf6c9, #4de8a8);
  border-color: #7cf6c9;
  color: #06070a;
}
.w-studio-category-icon { font-size: 14px; }

.w-studio-subcategories {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 0;
  border-bottom: 1px solid rgba(124,246,201,.1);
}
.w-studio-subcategory {
  padding: 6px 12px;
  border: none;
  border-radius: 16px;
  background: transparent;
  color: #8d98a6;
  font-size: 10px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: .05em;
  cursor: pointer;
  transition: all .15s ease;
}
.w-studio-subcategory:hover { color: #eef2f6; }
.w-studio-subcategory.active { color: #7cf6c9; }

.w-studio-controls-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;
  max-height: 400px;
}
.w-studio-control-group {
  margin-bottom: 16px;
}
.w-studio-control-group .w-label {
  display: block;
  margin-bottom: 8px;
  font-size: 11px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: #aeb8c5;
}

.w-studio-actions-row {
  display: flex;
  gap: 8px;
  padding: 12px 0;
  border-top: 1px solid rgba(124,246,201,.1);
}
.w-studio-lighting-row {
  padding: 12px 0;
  border-top: 1px solid rgba(124,246,201,.1);
}

.w-studio-outfits {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.w-studio-outfit {
  padding: 10px 14px;
  border: 1px solid rgba(255,255,255,.1);
  border-radius: 10px;
  background: rgba(255,255,255,.03);
  cursor: pointer;
  transition: all .15s ease;
  font-size: 11px;
  font-weight: 500;
}
.w-studio-outfit:hover {
  border-color: rgba(124,246,201,.4);
  background: rgba(124,246,201,.05);
}
.w-studio-outfit.active {
  border-color: #7cf6c9;
  background: rgba(124,246,201,.1);
}

.w-hair-grid, .w-color-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
  gap: 8px;
}
.w-color-swatch {
  aspect-ratio: 1;
  border-radius: 8px;
  border: 2px solid transparent;
  cursor: pointer;
  transition: all .15s ease;
  display: flex;
  align-items: flex-end;
  padding: 4px;
  font-size: 9px;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,.8);
}
.w-color-swatch:hover { transform: scale(1.05); }
.w-color-swatch.active { border-color: #7cf6c9; box-shadow: 0 0 0 2px rgba(124,246,201,.3); }

.w-view-btn { width: 44px; height: 44px; font-size: 18px; }

/* Looks dock: presets and saved looks over the preview stage. */
.w-studio-preview { position: relative; }
.w-avatar-studio.is-portrait .w-studio-looks { display: none; }
.w-avatar-studio.is-portrait .w-studio-preview { min-height: 320px; }
.w-studio-looks {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 12px;
  background: rgba(9,12,18,.82);
  border: 1px solid rgba(124,246,201,.22);
  backdrop-filter: blur(6px);
}
.w-studio-looks-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.w-studio-look-row { display: flex; flex-wrap: wrap; gap: 6px; }
.w-studio-look-slot-wrap { display: flex; align-items: stretch; gap: 2px; }
.w-studio-look-chip {
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(124,246,201,.24);
  background: rgba(124,246,201,.06);
  color: #dfeee7;
  font-size: 11px;
  cursor: pointer;
}
.w-studio-look-chip:hover { border-color: rgba(124,246,201,.55); background: rgba(124,246,201,.14); }
.w-studio-look-slot {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 86px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255,255,255,.14);
  background: rgba(255,255,255,.04);
  color: #e8f2ee;
  font-size: 11px;
  cursor: pointer;
}
.w-studio-look-slot.filled { border-color: rgba(124,246,201,.4); }
.w-studio-look-slot.active { border-color: #7cf6c9; box-shadow: 0 0 0 2px rgba(124,246,201,.22) inset; }
.w-studio-look-slot-state { font-size: 9px; letter-spacing: .08em; text-transform: uppercase; opacity: .6; }
.w-studio-look-clear { width: 22px; height: 22px; align-self: center; font-size: 11px; }
.w-studio-look-save { align-self: flex-start; }

@media (max-width: 768px) {
  .w-studio-sidebar { width: 100%; }
  .w-studio-categories { justify-content: center; }
}
`;
document.head.appendChild(style);
