// Avatar Creator UI for TGG World
// Professional character creation interface with category navigation, sliders, color pickers

import { AvatarCreator } from './avatar-creator.js';
import {
  FACE_SHAPE_PRESETS, SKIN_TONES, EYE_COLORS,
  HAIR_STYLES, HAIR_COLORS, FACIAL_HAIR_STYLES,
  BODY_TYPES, CLOTHING_CATEGORIES, OUTFIT_PRESETS,
  DEFAULT_AVATAR, validateAvatar
} from './avatar-data.js';

export class AvatarCreatorUI {
  constructor(options = {}) {
    this.container = options.container || document.body;
    this.avatarCreator = options.avatarCreator;
    this.onSave = options.onSave || (() => {});
    this.onCancel = options.onCancel || (() => {});
    this.onRandomize = options.onRandomize || (() => {});

    // State
    this.currentCategory = 'face';
    this.isOpen = false;
    this.history = [];

    // Categories configuration
    this.categories = [
      { id: 'face', label: 'Face', icon: '👤', order: 1 },
      { id: 'body', label: 'Body', icon: '💪', order: 2 },
      { id: 'hair', label: 'Hair', icon: '💇', order: 3 },
      { id: 'clothing', label: 'Style', icon: '👕', order: 4 },
      { id: 'preview', label: 'Preview', icon: '📷', order: 5 },
    ];

    // Sub-categories for face
    this.faceSubCategories = [
      { id: 'shape', label: 'Structure', properties: ['shape', 'faceWidth', 'faceHeight', 'jawWidth', 'jawHeight', 'chinWidth', 'chinHeight', 'cheekboneHeight', 'cheekboneWidth', 'foreheadWidth', 'foreheadHeight'] },
      { id: 'skin', label: 'Complexion', properties: ['skinTone', 'freckles', 'moles', 'scars'] },
      { id: 'eyes', label: 'Eyes', properties: ['eyeShape', 'eyeSize', 'eyeSpacing', 'eyeAngle', 'eyeColor', 'eyebrowShape', 'eyebrowThickness', 'eyebrowAngle', 'eyebrowHeight'] },
      { id: 'nose', label: 'Nose', properties: ['noseWidth', 'noseHeight', 'noseBridgeWidth', 'noseTipWidth', 'noseTipHeight', 'nostrilWidth'] },
      { id: 'mouth', label: 'Mouth', properties: ['mouthWidth', 'lipThickness', 'upperLipHeight', 'lowerLipHeight', 'smileWidth'] },
      { id: 'ears', label: 'Ears', properties: ['earSize', 'earAngle', 'earProtrusion'] },
      { id: 'makeup', label: 'Makeup', properties: ['makeupStyle', 'makeupIntensity'] },
    ];

    // Body sub-categories
    this.bodySubCategories = [
      { id: 'type', label: 'Build', properties: ['type', 'height', 'build', 'muscleDefinition', 'bodyFat', 'posture'] },
      { id: 'proportions', label: 'Proportions', properties: ['shoulderWidth', 'chestWidth', 'waistWidth', 'hipWidth', 'armLength', 'legLength'] },
    ];

    // Hair sub-categories
    this.hairSubCategories = [
      { id: 'style', label: 'Style', properties: ['style'] },
      { id: 'color', label: 'Color', properties: ['color'] },
      { id: 'facial', label: 'Facial Hair', properties: ['facialHair', 'facialHairColor'] },
      { id: 'detail', label: 'Detail', properties: ['length', 'volume', 'texture', 'parting', 'fringeLength', 'sideburnLength'] },
    ];

    // Clothing sub-categories
    this.clothingSubCategories = [
      { id: 'tops', label: 'Tops', category: 'tops' },
      { id: 'bottoms', label: 'Bottoms', category: 'bottoms' },
      { id: 'shoes', label: 'Shoes', category: 'shoes' },
      { id: 'outerwear', label: 'Outerwear', category: 'outerwear' },
      { id: 'accessories', label: 'Accessories', category: 'accessories' },
      { id: 'outfits', label: 'Outfits', category: 'outfits' },
    ];

    this.currentFaceSubCategory = 'shape';
    this.currentBodySubCategory = 'type';
    this.currentHairSubCategory = 'style';
    this.currentClothingSubCategory = 'tops';

    this.init();
  }

  init() {
    this.createStyles();
    this.createUI();
    this.bindEvents();
  }

  createStyles() {
    const style = document.createElement('style');
    style.id = 'avatar-creator-styles';
    style.textContent = `
      .avatar-creator-overlay {
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        background: #04060a;
        z-index: 10000;
        display: none;
        flex-direction: column;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #eef2f6;
      }

      .avatar-creator-overlay.open { display: flex; }

      .avatar-creator-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid rgba(199,255,0,.15);
        background: rgba(9,13,18,.9);
        backdrop-filter: blur(10px);
        position: sticky;
        top: 0;
        z-index: 10;
      }

      .avatar-creator-title {
        font-size: 14px;
        font-weight: 600;
        letter-spacing: .1em;
        text-transform: uppercase;
        color: #c7ff00;
      }

      .avatar-creator-subtitle {
        font-size: 11px;
        color: #aeb8c5;
        margin-top: 2px;
      }

      .avatar-creator-header-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .avatar-btn {
        padding: 10px 16px;
        border: 1px solid rgba(255,255,255,.15);
        border-radius: 8px;
        background: rgba(255,255,255,.05);
        color: #eef2f6;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all .15s ease;
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .avatar-btn:hover {
        background: rgba(255,255,255,.1);
        border-color: rgba(199,255,0,.4);
      }

      .avatar-btn.primary {
        background: linear-gradient(135deg, #c7ff00, #a8d800);
        border: none;
        color: #090d13;
      }

      .avatar-btn.primary:hover {
        background: linear-gradient(135deg, #e0ff1a, #c7ff00);
        transform: translateY(-1px);
      }

      .avatar-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }

      .avatar-creator-main {
        display: flex;
        flex: 1;
        overflow: hidden;
      }

      .avatar-creator-sidebar {
        width: 320px;
        max-width: 100%;
        background: rgba(9,13,18,.95);
        border-right: 1px solid rgba(199,255,0,.1);
        display: flex;
        flex-direction: column;
        overflow-y: auto;
      }

      .avatar-category-tabs {
        display: flex;
        flex-wrap: wrap;
        padding: 12px;
        gap: 6px;
        border-bottom: 1px solid rgba(199,255,0,.1);
        background: rgba(199,255,0,.03);
      }

      .avatar-category-tab {
        padding: 8px 14px;
        border: 1px solid transparent;
        border-radius: 20px;
        background: rgba(255,255,255,.05);
        color: #aeb8c5;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition: all .15s ease;
        white-space: nowrap;
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .avatar-category-tab:hover {
        background: rgba(255,255,255,.1);
        color: #eef2f6;
      }

      .avatar-category-tab.active {
        background: linear-gradient(135deg, #c7ff00, #a8d800);
        border-color: #c7ff00;
        color: #090d13;
      }

      .avatar-subcategory-tabs {
        display: flex;
        flex-wrap: wrap;
        padding: 10px 12px;
        gap: 4px;
        border-bottom: 1px solid rgba(199,255,0,.08);
        background: rgba(9,13,18,.8);
      }

      .avatar-subcategory-tab {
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

      .avatar-subcategory-tab:hover { color: #eef2f6; }
      .avatar-subcategory-tab.active { color: #c7ff00; }

      .avatar-controls-panel {
        flex: 1;
        padding: 16px;
        overflow-y: auto;
      }

      .avatar-control-group {
        margin-bottom: 20px;
      }

      .avatar-control-label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        font-size: 11px;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: .08em;
        color: #aeb8c5;
      }

      .avatar-control-value {
        color: #c7ff00;
        font-variant-numeric: tabular-nums;
        font-size: 12px;
      }

      .avatar-slider {
        width: 100%;
        height: 6px;
        -webkit-appearance: none;
        appearance: none;
        background: rgba(255,255,255,.1);
        border-radius: 3px;
        outline: none;
        cursor: pointer;
      }

      .avatar-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 18px; height: 18px;
        border-radius: 50%;
        background: #c7ff00;
        border: 2px solid #090d13;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(199,255,0,.4);
        transition: transform .1s ease;
      }

      .avatar-slider::-webkit-slider-thumb:hover {
        transform: scale(1.15);
      }

      .avatar-slider::-moz-range-thumb {
        width: 18px; height: 18px;
        border-radius: 50%;
        background: #c7ff00;
        border: 2px solid #090d13;
        cursor: pointer;
      }

      .avatar-select {
        width: 100%;
        padding: 10px 12px;
        border: 1px solid rgba(255,255,255,.15);
        border-radius: 8px;
        background: rgba(255,255,255,.05);
        color: #eef2f6;
        font-size: 13px;
        cursor: pointer;
        appearance: none;
      }

      .avatar-select:focus {
        outline: none;
        border-color: #c7ff00;
        box-shadow: 0 0 0 3px rgba(199,255,0,.2);
      }

      .avatar-color-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
        gap: 8px;
      }

      .avatar-color-swatch {
        aspect-ratio: 1;
        border-radius: 8px;
        border: 2px solid transparent;
        cursor: pointer;
        transition: all .15s ease;
        position: relative;
      }

      .avatar-color-swatch:hover {
        transform: scale(1.1);
        z-index: 1;
      }

      .avatar-color-swatch.active {
        border-color: #c7ff00;
        box-shadow: 0 0 0 2px rgba(199,255,0,.3);
      }

      .avatar-color-swatch::after {
        content: '✓';
        position: absolute;
        top: 50%; left: 50%;
        transform: translate(-50%, -50%) scale(0);
        color: #090d13;
        font-weight: bold;
        font-size: 14px;
        transition: transform .15s ease;
      }

      .avatar-color-swatch.active::after { transform: translate(-50%, -50%) scale(1); }
      .avatar-color-swatch.light::after { color: #090d13; }
      .avatar-color-swatch.dark::after { color: #eef2f6; }

      .avatar-item-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
        gap: 10px;
      }

      .avatar-item-card {
        padding: 10px;
        border: 1px solid rgba(255,255,255,.1);
        border-radius: 10px;
        background: rgba(255,255,255,.03);
        cursor: pointer;
        transition: all .15s ease;
        text-align: center;
      }

      .avatar-item-card:hover {
        border-color: rgba(199,255,0,.4);
        background: rgba(199,255,0,.05);
      }

      .avatar-item-card.active {
        border-color: #c7ff00;
        background: rgba(199,255,0,.1);
      }

      .avatar-item-icon {
        font-size: 24px;
        margin-bottom: 6px;
      }

      .avatar-item-name {
        font-size: 11px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .avatar-item-style {
        font-size: 9px;
        color: #6b7a8f;
        text-transform: uppercase;
      }

      .avatar-outfit-card {
        padding: 12px;
        border: 1px solid rgba(255,255,255,.1);
        border-radius: 12px;
        background: rgba(255,255,255,.03);
        cursor: pointer;
        transition: all .15s ease;
        margin-bottom: 10px;
      }

      .avatar-outfit-card:hover {
        border-color: rgba(199,255,0,.4);
        background: rgba(199,255,0,.05);
      }

      .avatar-outfit-card.active {
        border-color: #c7ff00;
        background: rgba(199,255,0,.1);
      }

      .avatar-outfit-name {
        font-size: 13px;
        font-weight: 600;
        margin-bottom: 4px;
      }

      .avatar-outfit-items {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 10px;
        color: #8d98a6;
      }

      .avatar-outfit-tag {
        padding: 2px 8px;
        border-radius: 10px;
        background: rgba(255,255,255,.1);
      }

      .avatar-preview-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        padding: 16px;
        border-top: 1px solid rgba(199,255,0,.1);
      }

      .avatar-preview-btn {
        flex: 1;
        min-width: 120px;
        padding: 12px 16px;
        border: 1px solid rgba(199,255,0,.3);
        border-radius: 10px;
        background: rgba(199,255,0,.1);
        color: #c7ff00;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all .15s ease;
      }

      .avatar-preview-btn:hover {
        background: rgba(199,255,0,.2);
        border-color: #c7ff00;
      }

      .avatar-creator-canvas {
        flex: 1;
        position: relative;
        background: #04060a;
        overflow: hidden;
      }

      .avatar-creator-canvas canvas {
        display: block;
        width: 100% !important;
        height: 100% !important;
      }

      .avatar-canvas-overlay {
        position: absolute;
        top: 0; left: 0; right: 0; bottom: 0;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        padding: 20px;
      }

      .avatar-view-indicator {
        display: flex;
        gap: 8px;
      }

      .avatar-view-btn {
        width: 40px; height: 40px;
        border: 1px solid rgba(255,255,255,.15);
        border-radius: 10px;
        background: rgba(9,13,18,.8);
        color: #aeb8c5;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        transition: all .15s ease;
        backdrop-filter: blur(10px);
      }

      .avatar-view-btn:hover,
      .avatar-view-btn.active {
        background: rgba(199,255,0,.2);
        border-color: #c7ff00;
        color: #c7ff00;
      }

      .avatar-zoom-indicator {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 16px;
        border-radius: 20px;
        background: rgba(9,13,18,.8);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(255,255,255,.1);
      }

      .avatar-zoom-btn {
        width: 32px; height: 32px;
        border: none;
        border-radius: 50%;
        background: rgba(199,255,0,.2);
        color: #c7ff00;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
      }

      .avatar-zoom-btn:hover { background: #c7ff00; color: #090d13; }

      .avatar-zoom-value {
        font-variant-numeric: tabular-nums;
        min-width: 40px;
        text-align: center;
        color: #eef2f6;
      }

      .avatar-lighting-presets {
        display: flex;
        gap: 8px;
        padding: 8px 16px;
        background: rgba(9,13,18,.8);
        backdrop-filter: blur(10px);
        border-radius: 20px;
        border: 1px solid rgba(255,255,255,.1);
      }

      .avatar-lighting-btn {
        padding: 6px 12px;
        border: none;
        border-radius: 16px;
        background: transparent;
        color: #8d98a6;
        font-size: 10px;
        font-weight: 500;
        cursor: pointer;
      }

      .avatar-lighting-btn.active,
      .avatar-lighting-btn:hover { color: #c7ff00; }

      .avatar-animation-presets {
        display: flex;
        gap: 8px;
        padding: 8px 16px;
        background: rgba(9,13,18,.8);
        backdrop-filter: blur(10px);
        border-radius: 20px;
        border: 1px solid rgba(255,255,255,.1);
      }

      .avatar-anim-btn {
        padding: 6px 12px;
        border: none;
        border-radius: 16px;
        background: transparent;
        color: #8d98a6;
        font-size: 10px;
        font-weight: 500;
        cursor: pointer;
      }

      .avatar-anim-btn.active,
      .avatar-anim-btn:hover { color: #c7ff00; }

      .avatar-history-actions {
        display: flex;
        gap: 8px;
        padding: 12px 16px;
        border-top: 1px solid rgba(199,255,0,.1);
      }

      .avatar-history-btn {
        flex: 1;
        padding: 10px;
        border: 1px solid rgba(255,255,255,.1);
        border-radius: 8px;
        background: rgba(255,255,255,.05);
        color: #aeb8c5;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }

      .avatar-history-btn:hover:not(:disabled) {
        border-color: #c7ff00;
        color: #c7ff00;
      }

      .avatar-history-btn:disabled { opacity: 0.3; cursor: not-allowed; }

      .avatar-randomize-btn {
        width: 100%;
        padding: 12px;
        border: 1px dashed rgba(199,255,0,.4);
        border-radius: 10px;
        background: transparent;
        color: #c7ff00;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        margin-top: 16px;
        transition: all .15s ease;
      }

      .avatar-randomize-btn:hover {
        background: rgba(199,255,0,.1);
        border-style: solid;
      }

      .avatar-footer {
        display: flex;
        gap: 12px;
        padding: 16px 20px;
        border-top: 1px solid rgba(199,255,0,.15);
        background: rgba(9,13,18,.9);
        backdrop-filter: blur(10px);
      }

      .avatar-footer .avatar-btn { flex: 1; justify-content: center; }

      /* Mobile responsive */
      @media (max-width: 768px) {
        .avatar-creator-sidebar { width: 100%; position: absolute; top: 0; bottom: 0; z-index: 20; transform: translateX(-100%); transition: transform .3s ease; }
        .avatar-creator-sidebar.open { transform: translateX(0); }
        .avatar-creator-main { flex-direction: column; }
        .avatar-category-tabs { flex-wrap: wrap; }
        .avatar-creator-canvas { min-height: 400px; }
      }

      @media (min-width: 769px) {
        .avatar-sidebar-toggle { display: none !important; }
      }

      .avatar-sidebar-toggle {
        position: fixed;
        bottom: 20px; left: 20px;
        z-index: 100;
        width: 48px; height: 48px;
        border-radius: 50%;
        background: linear-gradient(135deg, #c7ff00, #a8d800);
        border: none;
        color: #090d13;
        font-size: 20px;
        cursor: pointer;
        box-shadow: 0 4px 20px rgba(199,255,0,.3);
      }

      /* Loading state */
      .avatar-loading {
        position: absolute;
        top: 0; left: 0; right: 0; bottom: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 16px;
        background: #04060a;
        z-index: 5;
      }

      .avatar-loading-spinner {
        width: 48px; height: 48px;
        border: 3px solid rgba(199,255,0,.2);
        border-top-color: #c7ff00;
        border-radius: 50%;
        animation: spin 1s linear infinite;
      }

      @keyframes spin { to { transform: rotate(360deg); } }

      .avatar-loading-text { color: #aeb8c5; font-size: 13px; }

      /* Scrollbar */
      .avatar-controls-panel::-webkit-scrollbar,
      .avatar-creator-sidebar::-webkit-scrollbar {
        width: 6px;
      }
      .avatar-controls-panel::-webkit-scrollbar-track,
      .avatar-creator-sidebar::-webkit-scrollbar-track {
        background: transparent;
      }
      .avatar-controls-panel::-webkit-scrollbar-thumb,
      .avatar-creator-sidebar::-webkit-scrollbar-thumb {
        background: rgba(199,255,0,.3);
        border-radius: 3px;
      }
    `;
    document.head.appendChild(style);
  }

  createUI() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'avatar-creator-overlay';
    this.overlay.innerHTML = `
      <div class="avatar-loading" id="avatarLoading">
        <div class="avatar-loading-spinner"></div>
        <div class="avatar-loading-text">Building your character...</div>
      </div>

      <header class="avatar-creator-header">
        <div>
          <div class="avatar-creator-title">Character Studio</div>
          <div class="avatar-creator-subtitle">Create your TGG World identity</div>
        </div>
        <div class="avatar-creator-header-actions">
          <button class="avatar-btn" id="btnUndo" disabled>
            <span>↶</span> Undo
          </button>
          <button class="avatar-btn" id="btnRedo" disabled>
            <span>↷</span> Redo
          </button>
          <button class="avatar-btn" id="btnRandomize">
            <span>🎲</span> Randomize
          </button>
        </div>
      </header>

      <div class="avatar-creator-main">
        <aside class="avatar-creator-sidebar" id="avatarSidebar">
          <nav class="avatar-category-tabs" id="categoryTabs" role="tablist">
            ${this.categories.map(cat => `
              <button class="avatar-category-tab ${cat.id === 'face' ? 'active' : ''}"
                      data-category="${cat.id}" role="tab" aria-selected="${cat.id === 'face'}">
                <span>${cat.icon}</span> ${cat.label}
              </button>
            `).join('')}
          </nav>

          <nav class="avatar-subcategory-tabs" id="subcategoryTabs" role="tablist" style="display: none;"></nav>

          <div class="avatar-controls-panel" id="controlsPanel"></div>

          <div class="avatar-history-actions">
            <button class="avatar-history-btn" id="btnUndo2" disabled>
              <span>↶</span> Undo
            </button>
            <button class="avatar-history-btn" id="btnRedo2" disabled>
              <span>↷</span> Redo
            </button>
          </div>

          <button class="avatar-randomize-btn" id="btnRandomize2">
            <span>🎲</span> Randomize Appearance
          </button>
        </aside>

        <main class="avatar-creator-canvas" id="avatarCanvas">
          <div class="avatar-canvas-overlay">
            <div class="avatar-view-indicator">
              <button class="avatar-view-btn" data-view="front" title="Front View">⬜</button>
              <button class="avatar-view-btn" data-view="three-quarter" title="3/4 View">◐</button>
              <button class="avatar-view-btn" data-view="side" title="Side View">⏹</button>
              <button class="avatar-view-btn" data-view="back" title="Back View">⬛</button>
            </div>

            <div style="display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%;">
              <div class="avatar-lighting-presets" id="lightingPresets">
                <button class="avatar-lighting-btn active" data-preset="studio">Studio</button>
                <button class="avatar-lighting-btn" data-preset="dramatic">Dramatic</button>
                <button class="avatar-lighting-btn" data-preset="soft">Soft</button>
                <button class="avatar-lighting-btn" data-preset="neon">Neon</button>
              </div>

              <div class="avatar-animation-presets" id="animationPresets">
                <button class="avatar-anim-btn active" data-anim="idle">Idle</button>
                <button class="avatar-anim-btn" data-anim="walk">Walk</button>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; width: 100%; max-width: 400px;">
              <div class="avatar-zoom-indicator">
                <button class="avatar-zoom-btn" id="btnZoomOut" aria-label="Zoom out">−</button>
                <span class="avatar-zoom-value" id="zoomValue">100%</span>
                <button class="avatar-zoom-btn" id="btnZoomIn" aria-label="Zoom in">+</button>
              </div>

              <div class="avatar-zoom-indicator">
                <button class="avatar-zoom-btn" id="btnRotateLeft" aria-label="Rotate left">↺</button>
                <span class="avatar-zoom-value" id="rotationValue">0°</span>
                <button class="avatar-zoom-btn" id="btnRotateRight" aria-label="Rotate right">↻</button>
              </div>
            </div>
          </div>
        </main>
      </div>

      <footer class="avatar-footer">
        <button class="avatar-btn" id="btnCancel">Cancel</button>
        <button class="avatar-btn primary" id="btnSave">Save Character</button>
      </footer>

      <button class="avatar-sidebar-toggle" id="sidebarToggle" aria-label="Open customization panel">
        ☰
      </button>
    `;

    this.container.appendChild(this.overlay);

    // Cache elements
    this.elements = {
      overlay: this.overlay,
      sidebar: this.overlay.querySelector('#avatarSidebar'),
      canvas: this.overlay.querySelector('#avatarCanvas'),
      categoryTabs: this.overlay.querySelector('#categoryTabs'),
      subcategoryTabs: this.overlay.querySelector('#subcategoryTabs'),
      controlsPanel: this.overlay.querySelector('#controlsPanel'),
      loading: this.overlay.querySelector('#avatarLoading'),
      btnUndo: this.overlay.querySelector('#btnUndo'),
      btnRedo: this.overlay.querySelector('#btnRedo'),
      btnRandomize: this.overlay.querySelector('#btnRandomize'),
      btnUndo2: this.overlay.querySelector('#btnUndo2'),
      btnRedo2: this.overlay.querySelector('#btnRedo2'),
      btnRandomize2: this.overlay.querySelector('#btnRandomize2'),
      btnCancel: this.overlay.querySelector('#btnCancel'),
      btnSave: this.overlay.querySelector('#btnSave'),
      sidebarToggle: this.overlay.querySelector('#sidebarToggle'),
      zoomValue: this.overlay.querySelector('#zoomValue'),
      rotationValue: this.overlay.querySelector('#rotationValue'),
      btnZoomIn: this.overlay.querySelector('#btnZoomIn'),
      btnZoomOut: this.overlay.querySelector('#btnZoomOut'),
      btnRotateLeft: this.overlay.querySelector('#btnRotateLeft'),
      btnRotateRight: this.overlay.querySelector('#btnRotateRight'),
      lightingPresets: this.overlay.querySelector('#lightingPresets'),
      animationPresets: this.overlay.querySelector('#animationPresets'),
    };

    // Initialize avatar creator if not provided
    if (!this.avatarCreator) {
      this.avatarCreator = new AvatarCreator({
        container: this.elements.canvas,
        width: this.elements.canvas.clientWidth,
        height: this.elements.canvas.clientHeight,
        onReady: (creator) => {
          this.elements.loading.style.display = 'none';
          this.renderCurrentCategoryControls();
        },
        onChange: (data) => {
          this.updateHistoryButtons();
        },
        onError: (error) => {
          console.error('Avatar creator error:', error);
          this.elements.loading.querySelector('.avatar-loading-text').textContent = 'Failed to load character creator';
        },
      });
    }
  }

  bindEvents() {
    // Category tabs
    this.elements.categoryTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.avatar-category-tab');
      if (tab) this.setCategory(tab.dataset.category);
    });

    // Subcategory tabs
    this.elements.subcategoryTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.avatar-subcategory-tab');
      if (tab) this.setSubCategory(tab.dataset.subcategory);
    });

    // View buttons
    this.elements.canvas.addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-view-btn');
      if (btn) this.setView(btn.dataset.view);
    });

    // Lighting presets
    this.elements.lightingPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-lighting-btn');
      if (btn) this.setLightingPreset(btn.dataset.preset);
    });

    // Animation presets
    this.elements.animationPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-anim-btn');
      if (btn) this.previewAnimation(btn.dataset.anim);
    });

    // Zoom/rotation controls
    this.elements.btnZoomIn.addEventListener('click', () => this.adjustZoom(0.1));
    this.elements.btnZoomOut.addEventListener(() => this.adjustZoom(-0.1));
    this.elements.btnRotateLeft.addEventListener('click', () => this.adjustRotation(-0.2));
    this.elements.btnRotateRight.addEventListener('click', () => this.adjustRotation(0.2));

    // History buttons
    this.elements.btnUndo.addEventListener('click', () => this.undo());
    this.elements.btnRedo.addEventListener('click', () => this.redo());
    this.elements.btnUndo2.addEventListener('click', () => this.undo());
    this.elements.btnRedo2.addEventListener('click', () => this.redo());

    // Randomize
    this.elements.btnRandomize.addEventListener('click', () => this.randomize());
    this.elements.btnRandomize2.addEventListener('click', () => this.randomize());

    // Save/Cancel
    this.elements.btnSave.addEventListener('click', () => this.save());
    this.elements.btnCancel.addEventListener('click', () => this.cancel());

    // Sidebar toggle (mobile)
    this.elements.sidebarToggle.addEventListener('click', () => this.toggleSidebar());

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
      if (window.innerWidth <= 768 &&
          this.elements.sidebar.classList.contains('open') &&
          !this.elements.sidebar.contains(e.target) &&
          !this.elements.sidebarToggle.contains(e.target)) {
        this.elements.sidebar.classList.remove('open');
      }
    });
  }

  open(initialData = null) {
    if (initialData && validateAvatar(initialData)) {
      this.avatarCreator.setAvatarData(initialData);
    }
    this.isOpen = true;
    this.overlay.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Ensure canvas is sized correctly
    setTimeout(() => {
      this.avatarCreator.onResize();
    }, 50);
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.remove('open');
    this.elements.sidebar.classList.remove('open');
    document.body.style.overflow = '';
  }

  setCategory(categoryId) {
    this.currentCategory = categoryId;

    // Update tabs
    this.elements.categoryTabs.querySelectorAll('.avatar-category-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.category === categoryId);
      tab.setAttribute('aria-selected', tab.dataset.category === categoryId);
    });

    // Show/hide subcategory tabs
    const subCategories = this.getSubCategories(categoryId);
    if (subCategories.length > 0) {
      this.elements.subcategoryTabs.style.display = 'flex';
      this.elements.subcategoryTabs.innerHTML = subCategories.map((sub, i) => `
        <button class="avatar-subcategory-tab ${i === 0 ? 'active' : ''}"
                data-subcategory="${sub.id}" role="tab">
          ${sub.label}
        </button>
      `).join('');

      this.setSubCategory(subCategories[0].id);
    } else {
      this.elements.subcategoryTabs.style.display = 'none';
      this.renderCurrentCategoryControls();
    }
  }

  getSubCategories(categoryId) {
    switch (categoryId) {
      case 'face': return this.faceSubCategories;
      case 'body': return this.bodySubCategories;
      case 'hair': return this.hairSubCategories;
      case 'clothing': return this.clothingSubCategories;
      case 'preview': return [];
      default: return [];
    }
  }

  setSubCategory(subCategoryId) {
    // Update tabs
    this.elements.subcategoryTabs.querySelectorAll('.avatar-subcategory-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.subcategory === subCategoryId);
    });

    // Store current subcategory
    switch (this.currentCategory) {
      case 'face': this.currentFaceSubCategory = subCategoryId; break;
      case 'body': this.currentBodySubCategory = subCategoryId; break;
      case 'hair': this.currentHairSubCategory = subCategoryId; break;
      case 'clothing': this.currentClothingSubCategory = subCategoryId; break;
    }

    this.renderCurrentCategoryControls();
  }

  getCurrentSubCategory() {
    switch (this.currentCategory) {
      case 'face': return this.currentFaceSubCategory;
      case 'body': return this.currentBodySubCategory;
      case 'hair': return this.currentHairSubCategory;
      case 'clothing': return this.currentClothingSubCategory;
      default: return null;
    }
  }

  renderCurrentCategoryControls() {
    const subCategory = this.getCurrentSubCategory();
    let html = '';

    switch (this.currentCategory) {
      case 'face':
        html = this.renderFaceControls(subCategory);
        break;
      case 'body':
        html = this.renderBodyControls(subCategory);
        break;
      case 'hair':
        html = this.renderHairControls(subCategory);
        break;
      case 'clothing':
        html = this.renderClothingControls(subCategory);
        break;
      case 'preview':
        html = this.renderPreviewControls();
        break;
    }

    this.elements.controlsPanel.innerHTML = html;
    this.bindControlEvents();
  }

  renderFaceControls(subCategory) {
    const face = this.avatarCreator.avatarData.face;

    if (subCategory === 'shape') {
      return `
        <div class="avatar-control-group">
          <label class="avatar-control-label">Face Shape
            <select class="avatar-select" data-property="shape">
              ${FACE_SHAPE_PRESETS.map(p => `<option value="${p.id}" ${face.shape === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
            </select>
          </label>
        </div>
        ${this.renderSliders([
          { key: 'faceWidth', label: 'Face Width', min: 0, max: 1, step: 0.01, value: face.faceWidth },
          { key: 'faceHeight', label: 'Face Height', min: 0, max: 1, step: 0.01, value: face.faceHeight },
          { key: 'jawWidth', label: 'Jaw Width', min: 0, max: 1, step: 0.01, value: face.jawWidth },
          { key: 'jawHeight', label: 'Jaw Height', min: 0, max: 1, step: 0.01, value: face.jawHeight },
          { key: 'chinWidth', label: 'Chin Width', min: 0, max: 1, step: 0.01, value: face.chinWidth },
          { key: 'chinHeight', label: 'Chin Height', min: 0, max: 1, step: 0.01, value: face.chinHeight },
          { key: 'cheekboneHeight', label: 'Cheekbone Height', min: 0, max: 1, step: 0.01, value: face.cheekboneHeight },
          { key: 'cheekboneWidth', label: 'Cheekbone Width', min: 0, max: 1, step: 0.01, value: face.cheekboneWidth },
          { key: 'foreheadWidth', label: 'Forehead Width', min: 0, max: 1, step: 0.01, value: face.foreheadWidth },
          { key: 'foreheadHeight', label: 'Forehead Height', min: 0, max: 1, step: 0.01, value: face.foreheadHeight },
        ])}
      `;
    }

    if (subCategory === 'skin') {
      return `
        <div class="avatar-control-group">
          <div class="avatar-control-label">Skin Tone</div>
          <div class="avatar-color-grid">
            ${SKIN_TONES.map(t => `
              <button class="avatar-color-swatch ${['pale','light','medium-light'].includes(t.id) ? 'light' : 'dark'}"
                      data-property="skinTone" data-value="${t.id}"
                      style="background: ${t.color}"
                      ${face.skinTone === t.id ? 'aria-pressed="true"' : ''}
                      title="${t.label}"></button>
            `).join('')}
          </div>
        </div>
        ${this.renderSliders([
          { key: 'freckles', label: 'Freckles', min: 0, max: 1, step: 0.01, value: face.freckles },
          { key: 'moles', label: 'Moles', min: 0, max: 1, step: 0.01, value: face.moles },
          { key: 'scars', label: 'Scars', min: 0, max: 1, step: 0.01, value: face.scars },
        ])}
      `;
    }

    if (subCategory === 'eyes') {
      return `
        <div class="avatar-control-group">
          <label class="avatar-control-label">Eye Color
            <select class="avatar-select" data-property="eyeColor">
              ${EYE_COLORS.map(c => `<option value="${c.id}" ${face.eyeColor === c.id ? 'selected' : ''} style="background:${c.color};color:white">${c.label}</option>`).join('')}
            </select>
          </label>
        </div>
        ${this.renderSliders([
          { key: 'eyeSize', label: 'Eye Size', min: 0, max: 1, step: 0.01, value: face.eyeSize },
          { key: 'eyeSpacing', label: 'Eye Spacing', min: 0, max: 1, step: 0.01, value: face.eyeSpacing },
          { key: 'eyeAngle', label: 'Eye Angle', min: 0, max: 1, step: 0.01, value: face.eyeAngle },
          { key: 'eyebrowThickness', label: 'Brow Thickness', min: 0, max: 1, step: 0.01, value: face.eyebrowThickness },
          { key: 'eyebrowAngle', label: 'Brow Angle', min: 0, max: 1, step: 0.01, value: face.eyebrowAngle },
          { key: 'eyebrowHeight', label: 'Brow Height', min: 0, max: 1, step: 0.01, value: face.eyebrowHeight },
        ])}
      `;
    }

    if (subCategory === 'nose') {
      return this.renderSliders([
        { key: 'noseWidth', label: 'Nose Width', min: 0, max: 1, step: 0.01, value: face.noseWidth },
        { key: 'noseHeight', label: 'Nose Height', min: 0, max: 1, step: 0.01, value: face.noseHeight },
        { key: 'noseBridgeWidth', label: 'Bridge Width', min: 0, max: 1, step: 0.01, value: face.noseBridgeWidth },
        { key: 'noseTipWidth', label: 'Tip Width', min: 0, max: 1, step: 0.01, value: face.noseTipWidth },
        { key: 'noseTipHeight', label: 'Tip Height', min: 0, max: 1, step: 0.01, value: face.noseTipHeight },
        { key: 'nostrilWidth', label: 'Nostril Width', min: 0, max: 1, step: 0.01, value: face.nostrilWidth },
      ]);
    }

    if (subCategory === 'mouth') {
      return this.renderSliders([
        { key: 'mouthWidth', label: 'Mouth Width', min: 0, max: 1, step: 0.01, value: face.mouthWidth },
        { key: 'lipThickness', label: 'Lip Thickness', min: 0, max: 1, step: 0.01, value: face.lipThickness },
        { key: 'upperLipHeight', label: 'Upper Lip', min: 0, max: 1, step: 0.01, value: face.upperLipHeight },
        { key: 'lowerLipHeight', label: 'Lower Lip', min: 0, max: 1, step: 0.01, value: face.lowerLipHeight },
        { key: 'smileWidth', label: 'Smile Width', min: 0, max: 1, step: 0.01, value: face.smileWidth },
      ]);
    }

    if (subCategory === 'ears') {
      return this.renderSliders([
        { key: 'earSize', label: 'Ear Size', min: 0, max: 1, step: 0.01, value: face.earSize },
        { key: 'earAngle', label: 'Ear Angle', min: 0, max: 1, step: 0.01, value: face.earAngle },
        { key: 'earProtrusion', label: 'Ear Protrusion', min: 0, max: 1, step: 0.01, value: face.earProtrusion },
      ]);
    }

    if (subCategory === 'makeup') {
      return `
        <div class="avatar-control-group">
          <label class="avatar-control-label">Makeup Style
            <select class="avatar-select" data-property="makeupStyle">
              <option value="none" ${face.makeupStyle === 'none' ? 'selected' : ''}>None</option>
              <option value="natural" ${face.makeupStyle === 'natural' ? 'selected' : ''}>Natural</option>
              <option value="bold" ${face.makeupStyle === 'bold' ? 'selected' : ''}>Bold</option>
              <option value="smokey" ${face.makeupStyle === 'smokey' ? 'selected' : ''}>Smokey Eye</option>
              <option value="glam" ${face.makeupStyle === 'glam' ? 'selected' : ''}>Glam</option>
            </select>
          </label>
        </div>
        ${this.renderSliders([
          { key: 'makeupIntensity', label: 'Intensity', min: 0, max: 1, step: 0.01, value: face.makeupIntensity },
        ])}
      `;
    }

    return '';
  }

  renderBodyControls(subCategory) {
    const body = this.avatarCreator.avatarData.body;

    if (subCategory === 'type') {
      return `
        <div class="avatar-control-group">
          <div class="avatar-control-label">Body Type</div>
          <div class="avatar-item-grid">
            ${BODY_TYPES.map(t => `
              <button class="avatar-item-card ${body.type === t.id ? 'active' : ''}"
                      data-property="type" data-value="${t.id}">
                <div class="avatar-item-icon">${this.getBodyTypeIcon(t.id)}</div>
                <div class="avatar-item-name">${t.label}</div>
                <div class="avatar-item-style">${t.baseScale.height > 1 ? 'Tall' : t.baseScale.height < 1 ? 'Short' : 'Average'} · ${t.baseScale.muscle > 0.6 ? 'Muscular' : t.baseScale.muscle < 0.4 ? 'Lean' : 'Balanced'}</div>
              </button>
            `).join('')}
          </div>
        </div>
        ${this.renderSliders([
          { key: 'height', label: 'Height', min: 0, max: 1, step: 0.01, value: body.height },
          { key: 'build', label: 'Build', min: 0, max: 1, step: 0.01, value: body.build },
          { key: 'muscleDefinition', label: 'Muscle Definition', min: 0, max: 1, step: 0.01, value: body.muscleDefinition },
          { key: 'bodyFat', label: 'Body Fat', min: 0, max: 1, step: 0.01, value: body.bodyFat },
        ])}
        <div class="avatar-control-group">
          <label class="avatar-control-label">Posture
            <select class="avatar-select" data-property="posture">
              <option value="neutral" ${body.posture === 'neutral' ? 'selected' : ''}>Neutral</option>
              <option value="confident" ${body.posture === 'confident' ? 'selected' : ''}>Confident</option>
              <option value="relaxed" ${body.posture === 'relaxed' ? 'selected' : ''}>Relaxed</option>
              <option value="athletic" ${body.posture === 'athletic' ? 'selected' : ''}>Athletic</option>
            </select>
          </label>
        </div>
      `;
    }

    if (subCategory === 'proportions') {
      return this.renderSliders([
        { key: 'shoulderWidth', label: 'Shoulder Width', min: 0, max: 1, step: 0.01, value: body.shoulderWidth },
        { key: 'chestWidth', label: 'Chest Width', min: 0, max: 1, step: 0.01, value: body.chestWidth },
        { key: 'waistWidth', label: 'Waist Width', min: 0, max: 1, step: 0.01, value: body.waistWidth },
        { key: 'hipWidth', label: 'Hip Width', min: 0, max: 1, step: 0.01, value: body.hipWidth },
        { key: 'armLength', label: 'Arm Length', min: 0, max: 1, step: 0.01, value: body.armLength },
        { key: 'legLength', label: 'Leg Length', min: 0, max: 1, step: 0.01, value: body.legLength },
      ]);
    }

    return '';
  }

  getBodyTypeIcon(typeId) {
    const icons = {
      'ectomorph': '🏃',
      'mesomorph': '💪',
      'endomorph': '🛡️',
      'hourglass': '⌛',
      'rectangular': '📐',
    };
    return icons[typeId] || '👤';
  }

  renderHairControls(subCategory) {
    const hair = this.avatarCreator.avatarData.hair;

    if (subCategory === 'style') {
      const categories = [...new Set(HAIR_STYLES.map(s => s.category))];
      return categories.map(cat => `
        <div class="avatar-control-group">
          <div class="avatar-control-label">${cat.charAt(0).toUpperCase() + cat.slice(1)}</div>
          <div class="avatar-item-grid">
            ${HAIR_STYLES.filter(s => s.category === cat).map(s => `
              <button class="avatar-item-card ${hair.style === s.id ? 'active' : ''}"
                      data-property="style" data-value="${s.id}">
                <div class="avatar-item-icon">${this.getHairStyleIcon(s.id)}</div>
                <div class="avatar-item-name">${s.label}</div>
                <div class="avatar-item-style">${cat}</div>
              </button>
            `).join('')}
          </div>
        </div>
      `).join('');
    }

    if (subCategory === 'color') {
      return `
        <div class="avatar-control-group">
          <div class="avatar-control-label">Hair Color</div>
          <div class="avatar-color-grid">
            ${HAIR_COLORS.map(c => `
              <button class="avatar-color-swatch ${['platinum','white','silver'].includes(c.id) ? 'light' : 'dark'}"
                      data-property="color" data-value="${c.id}"
                      style="background: ${c.color}"
                      ${hair.color === c.id ? 'aria-pressed="true"' : ''}
                      title="${c.label}"></button>
            `).join('')}
          </div>
        </div>
      `;
    }

    if (subCategory === 'facial') {
      return `
        <div class="avatar-control-group">
          <div class="avatar-control-label">Facial Hair Style</div>
          <div class="avatar-item-grid">
            ${FACIAL_HAIR_STYLES.map(s => `
              <button class="avatar-item-card ${hair.facialHair === s.id ? 'active' : ''}"
                      data-property="facialHair" data-value="${s.id}">
                <div class="avatar-item-icon">${this.getFacialHairIcon(s.id)}</div>
                <div class="avatar-item-name">${s.label}</div>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="avatar-control-group">
          <div class="avatar-control-label">Facial Hair Color</div>
          <div class="avatar-color-grid">
            ${HAIR_COLORS.map(c => `
              <button class="avatar-color-swatch ${['platinum','white','silver'].includes(c.id) ? 'light' : 'dark'}"
                      data-property="facialHairColor" data-value="${c.id}"
                      style="background: ${c.color}"
                      ${hair.facialHairColor === c.id ? 'aria-pressed="true"' : ''}
                      title="${c.label}"></button>
            `).join('')}
          </div>
        </div>
      `;
    }

    if (subCategory === 'detail') {
      return this.renderSliders([
        { key: 'length', label: 'Length', min: 0, max: 1, step: 0.01, value: hair.length },
        { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, value: hair.volume },
        { key: 'texture', label: 'Texture', min: 0, max: 1, step: 0.01, value: hair.texture },
        { key: 'fringeLength', label: 'Fringe Length', min: 0, max: 1, step: 0.01, value: hair.fringeLength },
        { key: 'sideburnLength', label: 'Sideburns', min: 0, max: 1, step: 0.01, value: hair.sideburnLength },
      ]);
    }

    return '';
  }

  getHairStyleIcon(styleId) {
    const icons = {
      'buzz': '⚪', 'crew': '✂️', 'pixie': '✨', 'fade': '📉', 'undercut': '⬜',
      'bob': '👩', 'lob': '👱', 'textured-crop': '🌊', 'side-part': '↘️', 'shag': '🌪️',
      'straight-long': '📏', 'wavy-long': '〰️', 'curly-long': '🌀', 'ponytail': '🧷', 'bun': '🍩',
      'afro': '☁️', 'braids': '📿', 'cornrows': '🌾', 'locs': '🪢', 'twist-out': '🔮', 'frohawk': '🦔',
    };
    return icons[styleId] || '💇';
  }

  getFacialHairIcon(styleId) {
    const icons = {
      'none': '😐', 'stubble': '🟫', 'short-beard': '🧔', 'full-beard': '🧔‍♂️',
      'goatee': '🐐', 'mustache': '👨', 'chin-strap': '🎀', 'designer-stubble': '✨',
    };
    return icons[styleId] || '🧔';
  }

  renderClothingControls(subCategory) {
    const clothing = this.avatarCreator.avatarData.clothing;

    if (subCategory === 'outfits') {
      return `
        <div class="avatar-control-group">
          <div class="avatar-control-label">Outfit Presets</div>
          ${OUTFIT_PRESETS.map(p => `
            <button class="avatar-outfit-card ${clothing.outfitPreset === p.id ? 'active' : ''}"
                    data-preset="${p.id}">
              <div class="avatar-outfit-name">${p.label}</div>
              <div class="avatar-outfit-items">
                ${Object.entries(p.items).filter(([k,v]) => v).map(([k,v]) => `<span class="avatar-outfit-tag">${k}: ${v}</span>`).join('')}
              </div>
            </button>
          `).join('')}
        </div>
      `;
    }

    const category = CLOTHING_CATEGORIES[subCategory];
    if (!category) return '';

    return `
      <div class="avatar-control-group">
        <div class="avatar-control-label">${category.label}
          ${subCategory !== 'accessories' ? `
            <select class="avatar-select" style="width: auto; margin-left: auto; padding: 6px 10px; font-size: 11px;"
                    data-clothing-category="${subCategory}">
              <option value="" ${!clothing[subCategory] ? 'selected' : ''}>None</option>
              ${category.items.map(item => `
                <option value="${item.id}" ${clothing[subCategory] === item.id ? 'selected' : ''}>${item.label}</option>
              `).join('')}
            </select>
          ` : ''}
        </div>
        <div class="avatar-item-grid">
          ${category.items.map(item => `
            <button class="avatar-item-card ${clothing[subCategory] === item.id ? 'active' : ''}"
                    data-clothing-item="${subCategory}" data-value="${item.id}">
              <div class="avatar-item-icon">${this.getClothingIcon(item.id)}</div>
              <div class="avatar-item-name">${item.label}</div>
              <div class="avatar-item-style">${item.style}</div>
            </button>
          `).join('')}
          ${subCategory !== 'accessories' ? `
            <button class="avatar-item-card ${!clothing[subCategory] ? 'active' : ''}"
                    data-clothing-item="${subCategory}" data-value="">
              <div class="avatar-item-icon">✕</div>
              <div class="avatar-item-name">None</div>
            </button>
          ` : ''}
        </div>
        ${category.items.length > 0 && clothing[subCategory] ? `
          <div class="avatar-control-group">
            <div class="avatar-control-label">${category.items.find(i => i.id === clothing[subCategory])?.label || 'Item'} Color</div>
            <div class="avatar-color-grid">
              ${category.items.find(i => i.id === clothing[subCategory])?.colors.map(c => `
                <button class="avatar-color-swatch ${['white','cream','silver','beige'].includes(c) ? 'light' : 'dark'}"
                        data-clothing-color="${subCategory}" data-value="${c}"
                        style="background: ${this.getColorHex(c)}"
                        ${clothing[subCategory + 'Color'] === c ? 'aria-pressed="true"' : ''}
                        title="${c}"></button>
              `).join('') || ''}
            </div>
          </div>
        ` : ''}
      `;
  }

  getClothingIcon(itemId) {
    const icons = {
      'hoodie': '🧥', 'tshirt': '👕', 'tank': '👚', 'buttonup': '👔',
      'polo': '🏌️', 'sweater': '🧶', 'leather-jacket': '🧥', 'denim-jacket': '🧥',
      'blazer': '🤵', 'graphic-tee': '🎨', 'crop-top': '👗', 'off-shoulder': '👗',
      'jeans': '👖', 'joggers': '🏃', 'chinos': '👖', 'shorts': '🩳',
      'cargo-pants': '👖', 'leggings': '🩲', 'skirt': '👗', 'dress-pants': '👔',
      'sneakers': '👟', 'boots': '🥾', 'loafers': '👞', 'dress-shoes': '👞',
      'high-tops': '👟', 'sandals': '🩴', 'heels': '👠',
      'trench-coat': '🧥', 'puffer': '🧥', 'bomber': '🧥', 'cardigan': '🧶',
      'cap': '🧢', 'beanie': '🧣', 'sunglasses': '🕶️', 'glasses': '👓',
      'watch': '⌚', 'necklace': '📿', 'earrings': '💎', 'backpack': '🎒', 'headphones': '🎧',
    };
    return icons[itemId] || '👕';
  }

  getColorHex(name) {
    const colors = {
      'black': '#1a1a1a', 'white': '#f5f0e8', 'gray': '#888888', 'navy': '#1a2a4a',
      'red': '#8b2a2a', 'blue': '#2a4a8b', 'green': '#2a6b3a', 'olive': '#5a5a2a',
      'brown': '#5a3a2a', 'tan': '#8b7355', 'beige': '#d4c4a8', 'cream': '#f0e8d8',
      'burgundy': '#6b2a3a', 'silver': '#b8c0c8', 'gold': '#c8a850', 'khaki': '#c3b091',
      'light-blue': '#a8c8e8', 'medium-blue': '#4a6fa5', 'dark-blue': '#1a3a5c',
      'forest': '#2a5a2a', 'charcoal': '#3a3a3a', 'platinum': '#e8e8e8',
      'auburn': '#8b3e2f', 'copper': '#b87333', 'strawberry': '#e8a88a',
      'pink': '#e88ac4', 'purple': '#7a4aa3', 'nude': '#d4b8a8',
      'rose-gold': '#e8b8a8',
    };
    return colors[name] || '#334455';
  }

  renderPreviewControls() {
    return `
      <div class="avatar-control-group">
        <div class="avatar-control-label">Camera Views</div>
        <p style="color: #8d98a6; font-size: 12px; margin-bottom: 12px;">Use the view buttons on the preview to switch angles.</p>
      </div>
      <div class="avatar-control-group">
        <div class="avatar-control-label">Lighting Presets</div>
        <p style="color: #8d98a6; font-size: 12px; margin-bottom: 12px;">Select a lighting preset from the top bar.</p>
      </div>
      <div class="avatar-control-group">
        <div class="avatar-control-label">Animation Preview</div>
        <p style="color: #8d98a6; font-size: 12px; margin-bottom: 12px;">Preview idle and walk animations.</p>
        <div style="display: flex; gap: 8px;">
          <button class="avatar-btn" id="previewIdle">▶ Idle</button>
          <button class="avatar-btn" id="previewWalk">🚶 Walk</button>
        </div>
      </div>
      <div class="avatar-control-group">
        <div class="avatar-control-label">Screenshot</div>
        <button class="avatar-btn primary" id="btnScreenshot">📸 Capture Portrait</button>
        <p style="color: #8d98a6; font-size: 11px; margin-top: 8px;">Saves a high-res PNG of your character.</p>
      </div>
    `;
  }

  renderSliders(sliders) {
    return sliders.map(s => `
      <div class="avatar-control-group">
        <div class="avatar-control-label">
          ${s.label}
          <span class="avatar-control-value" id="value-${s.key}">${(s.value * 100).toFixed(0)}%</span>
        </div>
        <input type="range" class="avatar-slider" data-property="${s.key}"
               min="${s.min}" max="${s.max}" step="${s.step}" value="${s.value}">
      </div>
    `).join('');
  }

  bindControlEvents() {
    // Sliders
    this.elements.controlsPanel.querySelectorAll('.avatar-slider').forEach(slider => {
      slider.addEventListener('input', (e) => {
        const key = e.target.dataset.property;
        const value = parseFloat(e.target.value);
        this.updateValueDisplay(key, value);
        this.handlePropertyChange(key, value);
      });

      slider.addEventListener('change', (e) => {
        const key = e.target.dataset.property;
        this.avatarCreator.saveToHistory();
      });
    });

    // Select dropdowns
    this.elements.controlsPanel.querySelectorAll('.avatar-select').forEach(select => {
      select.addEventListener('change', (e) => {
        const key = e.target.dataset.property;
        const value = e.target.value;
        this.handlePropertyChange(key, value);
        this.avatarCreator.saveToHistory();
      });
    });

    // Color swatches
    this.elements.controlsPanel.querySelectorAll('.avatar-color-swatch').forEach(swatch => {
      swatch.addEventListener('click', (e) => {
        const key = e.target.dataset.property;
        const value = e.target.dataset.value;
        if (key && value) {
          this.selectColorSwatch(key, value);
          this.handlePropertyChange(key, value);
          this.avatarCreator.saveToHistory();
        }
      });
    });

    // Item cards (hair styles, body types, clothing)
    this.elements.controlsPanel.querySelectorAll('.avatar-item-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const key = e.target.closest('.avatar-item-card').dataset.property;
        const value = e.target.closest('.avatar-item-card').dataset.value;
        const clothingCategory = e.target.closest('.avatar-item-card').dataset.clothingItem;
        const clothingValue = e.target.closest('.avatar-item-card').dataset.value;

        if (clothingCategory) {
          this.selectClothingItem(clothingCategory, clothingValue);
        } else if (key && value !== undefined) {
          this.selectItemCard(key, value);
        }
      });
    });

    // Outfit presets
    this.elements.controlsPanel.querySelectorAll('.avatar-outfit-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const preset = e.target.closest('.avatar-outfit-card').dataset.preset;
        this.avatarCreator.applyPreset(preset);
        this.renderCurrentCategoryControls();
      });
    });

    // Clothing category selects
    this.elements.controlsPanel.querySelectorAll('[data-clothing-category]').forEach(select => {
      select.addEventListener('change', (e) => {
        const category = e.target.dataset.clothingCategory;
        const value = e.target.value;
        this.selectClothingItem(category, value || null);
        this.avatarCreator.saveToHistory();
        this.renderCurrentCategoryControls();
      });
    });

    // Clothing color swatches
    this.elements.controlsPanel.querySelectorAll('[data-clothing-color]').forEach(swatch => {
      swatch.addEventListener('click', (e) => {
        const category = e.target.dataset.clothingColor;
        const value = e.target.dataset.value;
        this.selectClothingColor(category, value);
        this.avatarCreator.saveToHistory();
      });
    });

    // Preview buttons
    const previewIdle = this.elements.controlsPanel.querySelector('#previewIdle');
    const previewWalk = this.elements.controlsPanel.querySelector('#previewWalk');
    const btnScreenshot = this.elements.controlsPanel.querySelector('#btnScreenshot');

    if (previewIdle) previewIdle.addEventListener('click', () => this.previewAnimation('idle'));
    if (previewWalk) previewWalk.addEventListener('click', () => this.previewAnimation('walk'));
    if (btnScreenshot) btnScreenshot.addEventListener('click', () => this.captureScreenshot());
  }

  updateValueDisplay(key, value) {
    const display = this.elements.controlsPanel.querySelector(`#value-${key}`);
    if (display) {
      display.textContent = `${(value * 100).toFixed(0)}%`;
    }
  }

  handlePropertyChange(key, value) {
    const category = this.currentCategory;

    if (category === 'face') {
      this.avatarCreator.updateFaceProperty(key, value);
    } else if (category === 'body') {
      this.avatarCreator.updateBodyProperty(key, value);
    } else if (category === 'hair') {
      this.avatarCreator.updateHairProperty(key, value);
    }
  }

  selectColorSwatch(property, value) {
    // Update UI
    this.elements.controlsPanel.querySelectorAll(`.avatar-color-swatch[data-property="${property}"]`).forEach(s => {
      s.classList.toggle('active', s.dataset.value === value);
    });

    // Apply change
    if (property === 'skinTone') {
      this.avatarCreator.setSkinTone(value);
    } else if (property === 'eyeColor') {
      this.avatarCreator.updateFaceProperty('eyeColor', value);
    } else if (property === 'color') {
      this.avatarCreator.setHairColor(value);
    } else if (property === 'facialHairColor') {
      this.avatarCreator.updateHairProperty('facialHairColor', value);
    }
  }

  selectItemCard(property, value) {
    // Update UI
    this.elements.controlsPanel.querySelectorAll(`.avatar-item-card[data-property="${property}"]`).forEach(c => {
      c.classList.toggle('active', c.dataset.value === value);
    });

    // Apply change
    if (property === 'type') {
      this.avatarCreator.updateBodyProperty('type', value);
    } else if (property === 'style') {
      this.avatarCreator.setHairStyle(value);
    } else if (property === 'facialHair') {
      this.avatarCreator.setFacialHair(value);
    }
  }

  selectClothingItem(category, value) {
    // Update UI
    this.elements.controlsPanel.querySelectorAll(`.avatar-item-card[data-clothing-item="${category}"]`).forEach(c => {
      c.classList.toggle('active', c.dataset.value === value);
    });
    const select = this.elements.controlsPanel.querySelector(`[data-clothing-category="${category}"]`);
    if (select) select.value = value || '';

    // Apply change
    this.avatarCreator.setClothingItem(category, value);

    // Re-render to show color options
    this.renderCurrentCategoryControls();
  }

  selectClothingColor(category, value) {
    // Update UI
    this.elements.controlsPanel.querySelectorAll(`.avatar-color-swatch[data-clothing-color="${category}"]`).forEach(s => {
      s.classList.toggle('active', s.dataset.value === value);
    });

    // Apply change
    this.avatarCreator.setClothingColor(category, value);
  }

  setView(view) {
    this.elements.canvas.querySelectorAll('.avatar-view-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    this.avatarCreator.setPose(view);
  }

  setLightingPreset(preset) {
    this.elements.lightingPresets.querySelectorAll('.avatar-lighting-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === preset);
    });

    this.avatarCreator.setLightingPreset(preset);
  }

  previewAnimation(name) {
    this.elements.animationPresets.querySelectorAll('.avatar-anim-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.anim === name);
    });

    this.avatarCreator.previewAnimation(name);
  }

  adjustZoom(delta) {
    // This would need to be implemented in AvatarCreator
    // For now, just update display
    const current = parseInt(this.elements.zoomValue.textContent) || 100;
    const next = Math.max(50, Math.min(200, current + delta * 100));
    this.elements.zoomValue.textContent = `${next}%`;
  }

  adjustRotation(delta) {
    // This would need to be implemented in AvatarCreator
    const current = parseInt(this.elements.rotationValue.textContent) || 0;
    const next = (current + delta * 180 / Math.PI + 360) % 360;
    this.elements.rotationValue.textContent = `${Math.round(next)}°`;
  }

  updateHistoryButtons() {
    const canUndo = this.avatarCreator.canUndo();
    const canRedo = this.avatarCreator.canRedo();

    [this.elements.btnUndo, this.elements.btnUndo2].forEach(btn => {
      btn.disabled = !canUndo;
    });
    [this.elements.btnRedo, this.elements.btnRedo2].forEach(btn => {
      btn.disabled = !canRedo;
    });
  }

  undo() {
    this.avatarCreator.undo();
    this.updateHistoryButtons();
    this.renderCurrentCategoryControls();
  }

  redo() {
    this.avatarCreator.redo();
    this.updateHistoryButtons();
    this.renderCurrentCategoryControls();
  }

  randomize() {
    this.avatarCreator.randomize();
    this.updateHistoryButtons();
    this.renderCurrentCategoryControls();
  }

  captureScreenshot() {
    const dataURL = this.avatarCreator.captureScreenshot(1200, 1600);

    // Create download link
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = `tgg-avatar-${Date.now()}.png`;
    link.click();

    // Show toast
    this.showToast('Portrait captured!');
  }

  showToast(message) {
    let toast = document.querySelector('.avatar-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'avatar-toast';
      toast.style.cssText = `
        position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
        padding: 12px 24px; border-radius: 8px;
        background: rgba(9,13,18,.95); border: 1px solid #c7ff00;
        color: #c7ff00; font-size: 13px; font-weight: 500;
        z-index: 10001; opacity: 0; transition: opacity .3s ease;
      `;
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = '1';
    setTimeout(() => { toast.style.opacity = '0'; }, 2000);
  }

  save() {
    const avatarData = this.avatarCreator.getAvatarData();
    avatarData.metadata.updatedAt = new Date().toISOString();

    this.onSave(avatarData);
    this.close();
  }

  cancel() {
    this.onCancel();
    this.close();
  }

  toggleSidebar() {
    this.elements.sidebar.classList.toggle('open');
  }

  // Public API
  getAvatarData() {
    return this.avatarCreator.getAvatarData();
  }

  setAvatarData(data) {
    this.avatarCreator.setAvatarData(data);
    this.renderCurrentCategoryControls();
  }

  dispose() {
    this.avatarCreator?.dispose();
    this.overlay?.remove();
    const styles = document.getElementById('avatar-creator-styles');
    if (styles) styles.remove();
  }
}

export function createAvatarCreatorUI(options) {
  return new AvatarCreatorUI(options);
}