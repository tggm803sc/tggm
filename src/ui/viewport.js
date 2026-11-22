/**
 * Viewport chrome: tools, camera presets, stats, game HUD, director letterbox,
 * drag & drop import and the global shortcut map.
 */
import * as THREE from 'three';
import { app, on, selectionBack, selectionForward, setSelection } from '../core/state.js';
import { activateCamera, listCameras } from '../core/cameras.js';
import {
  view,
  initViewport,
  frameSelection,
  setCameraPreset,
  setPostFX,
  setSnap,
  setTool,
  screenshot,
} from '../core/scene.js';
import { deleteSelection, duplicateSelection } from '../create/modeler.js';
import { importFiles } from '../assets/io.js';
import { downloadDataUrl } from '../scan/capture.js';
import { startGame, stopGame, setJoystick, requestJump, game, restartGame } from '../game/runtime.js';
import { joystickVector } from '../game/joystick.js';
import { director, stopFilm } from '../film/director.js';
import { togglePlay } from '../anim/timeline.js';
import { safeFrameGeometry, safeFrameSettings, setSafeFrame } from '../core/safe-frame.js';
import { letterboxBars } from '../core/render-budget.js';
import { toast } from './toast.js';
import { h, iconBtn } from './dom.js';
import { ui } from './state.js';
import { closeStudio } from './shell.js';
import { hasShortcut, matchShortcut, registerShortcut } from './shortcuts.js';

let built = false;
let hud = null;
let letterbox = null;
let caption = null;
let progressBar = null;
let dropHint = null;
let compassNeedle = null;
let stats = null;
let transformDock = null;
let pointerOnStage = false;
let cameraPicker = null;
let safeFrameOverlay = null;
let safeFrameBtn = null;
let cinematicFrame = null;
let contextBanner = null;
let contextBannerTimer = null;
let focusModeBtn = null;

export function buildViewport(stageEl) {
  if (built) return;
  built = true;
  const host = document.getElementById('viewport') || stageEl.querySelector('.viewport');
  initViewport(host);

  contextBanner = h('div', { class: 'context-banner', role: 'status', hidden: true });
  document.body.appendChild(contextBanner);
  on('viewport:context-lost', ({ message }) => {
    clearTimeout(contextBannerTimer);
    contextBanner.textContent = message;
    contextBanner.classList.remove('ok');
    contextBanner.hidden = false;
  });
  on('viewport:context-restored', ({ message }) => {
    contextBanner.textContent = message;
    contextBanner.classList.add('ok');
    clearTimeout(contextBannerTimer);
    contextBannerTimer = setTimeout(() => {
      contextBanner.hidden = true;
    }, 3200);
  });

  const modeChip = h('span', { class: 'mode-chip', id: 'mode-chip', text: 'Create' });
  const toolDock = h('div', { class: 'transform-dock', id: 'transform-dock' });
  const toolButtons = [
    ['select', '↖', 'Select (Q)'],
    ['translate', '✥', 'Move (W)'],
    ['rotate', '⟳', 'Rotate (E)'],
    ['scale', '⤢', 'Scale (R)'],
  ].map(([tool, glyph, title]) =>
    iconBtn(glyph, title, () => {
      setTool(tool);
      if (tool === 'select') view.transform.visible = false;
      updateToolButtons(tool);
    }, { active: tool === 'translate' }),
  );
  const snapBtn = iconBtn('⌗', 'Toggle snapping', () => {
    setSnap(!view.snap);
    snapBtn.classList.toggle('active', view.snap);
  });
  toolDock.append(...toolButtons, h('span', { class: 'tool-divider' }), snapBtn);

  safeFrameBtn = iconBtn('▣', 'Safe-frame guides', toggleSafeFrame, { active: safeFrameSettings().enabled });
  focusModeBtn = iconBtn('◱', 'Focus viewport (⌘/Ctrl+Shift+F)', () => setViewportFocusMode(), { active: document.body.classList.contains('focus-mode') });
  const actions = h(
    'div',
    { class: 'viewport-actions' },
    cameraSelect(),
    safeFrameBtn,
    focusModeBtn,
    iconBtn('⤢', 'Frame selection (F)', () => frameSelection()),
    iconBtn('◉', 'Capture still (PNG)', () => {
      const data = screenshot({ width: 1920, height: 1080 });
      const saved = downloadDataUrl(data, `tgg-render-${Date.now()}.png`);
      if (!saved.ok) toast(saved.message || 'The render could not be downloaded.', 'error');
      toast('Still saved at 1920×1080.', 'success');
    }),
    iconBtn('▦', 'Toggle grid (G)', () => {
      app.settings.grid = !app.settings.grid;
      if (view.grid) view.grid.visible = app.settings.grid;
      document.querySelector('[title="Toggle grid (G)"]')?.classList.toggle('active', app.settings.grid);
    }, { active: app.settings.grid }),
    iconBtn('✦', 'Toggle bloom (B)', () => {
      setPostFX(!app.settings.bloom);
      document.querySelector('[title="Toggle bloom (B)"]')?.classList.toggle('active', app.settings.bloom);
    }, { active: app.settings.bloom }),
    iconBtn('⛶', 'Fullscreen', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    }),
  );

  compassNeedle = h('div', { class: 'compass-needle' });
  stats = h('div', { class: 'viewport-stats' }, h('span', { text: '— fps' }), h('i', {}), h('span', { text: '0 tris' }));
  const compass = h('div', { class: 'compass' }, h('span', { class: 'compass-n', text: 'N' }), compassNeedle);

  dropHint = h('div', { class: 'drop-hint', text: 'Drop GLB, glTF, OBJ or a TGG project to import' });
  letterbox = h(
    'div',
    { class: 'letterbox', hidden: true },
    h('div', { class: 'letterbox-bar top' }),
    h('div', { class: 'letterbox-bar bottom' }),
  );
  caption = h('div', { class: 'film-caption', hidden: true }, h('span', { class: 'film-shot-name', text: '' }), h('span', { class: 'film-shot-prompt', text: '' }), h('div', { class: 'film-progress' }, h('i', {})));
  progressBar = caption.querySelector('.film-progress i');

  hud = buildGameHud(host);
  safeFrameOverlay = buildSafeFrameOverlay();
  cinematicFrame = buildCinematicFrame();

  stageEl.append(
    h('div', { class: 'viewport-overlay top-left' }, modeChip, h('span', { class: 'hint-pill', id: 'viewport-hint', text: 'Click to select · drag to orbit' })),
    h('div', { class: 'viewport-overlay top-right' }, actions),
    h('div', { class: 'viewport-overlay bottom-left' }, stats, compass),
    h('div', { class: 'viewport-overlay bottom-center' }, toolDock),
    safeFrameOverlay,
    cinematicFrame,
    letterbox,
    caption,
    dropHint,
    hud,
  );

  bindViewportEvents(stageEl);
  bindGameHud();
  bindDirectorEvents();
  bindKeyboard();
  on('mode:changed', ({ mode }) => {
    modeChip.textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
    const hints = {
      create: 'Click to select · drag to orbit · scroll to zoom',
      character: 'Select a character · edit in the inspector',
      scan: 'Captured photos become real 3D geometry',
      animate: 'Space to play · drag keys in the timeline',
      vfx: 'Particles and shaders bloom in real time',
      film: 'Frame a shot, then press Play Film',
      game: 'Press Play to enter the world',
      library: 'Reusable characters, clips and films',
      ai: 'Describe what you want to see',
    };
    const hintPill = document.getElementById('viewport-hint');
    if (hintPill) hintPill.textContent = hints[mode] || hints.create;
  });
  on('viewport:stats', ({ fps }) => {
    if (!stats) return;
    stats.firstChild.textContent = `${fps} fps`;
    stats.lastChild.textContent = `${sceneTriangles().toLocaleString()} tris`;
  });
  on('director:start', () => {
    if (letterbox) letterbox.hidden = false;
    if (caption) caption.hidden = false;
  });
  on('director:end', () => {
    if (letterbox) letterbox.hidden = true;
    if (caption) caption.hidden = true;
    document.body.classList.remove('directing');
  });
  on('director:shot', ({ shot, index, total }) => {
    if (!caption) return;
    caption.querySelector('.film-shot-name').textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')} · ${shot.name}`;
    caption.querySelector('.film-shot-prompt').textContent = shot.prompt || '';
    if (progressBar) progressBar.style.width = '0%';
  });
  on('director:tick', ({ elapsed, total }) => {
    if (progressBar && total) progressBar.style.width = `${Math.min(100, (elapsed / total) * 100)}%`;
  });
  on('game:start', ({ settings } = {}) => {
    if (hud) {
      hud.hidden = false;
      if (hud._hint) hud._hint.hidden = settings?.showHints === false;
    }
    document.body.classList.add('playing');
  });
  on('game:stop', () => {
    if (hud) {
      hud.hidden = true;
      hud._pause.hidden = true;
      hud._win.hidden = true;
      if (hud._hint) hud._hint.hidden = false;
    }
    document.body.classList.remove('playing');
  });
  on('game:pause', ({ paused }) => {
    if (hud) hud._pause.hidden = !paused;
  });
  on('game:tick', (state) => updateHud(state));
  on('game:pickup', () => toast('Signal collected +100', 'success', 900));
  on('game:won', () => toast('All signals found. Level complete!', 'success', 4200));
  on('game:checkpoint', ({ action }) => toast(action === 'saved' ? 'Checkpoint saved. Press R to restore.' : 'Checkpoint restored.', 'success', 2200));
  on('game:respawn', () => toast('Returned to the spawn point.', 'info', 2200));

  on('recording:start', () => document.body.classList.add('recording'));
  on('recording:stop', () => document.body.classList.remove('recording'));

  on('selection:changed', () => {
    if (view.tool === 'select') view.transform.visible = false;
  });
  on('render:profile', () => syncCinematicFrame());
  on('viewport:stats', () => syncCinematicFrame());
  on('safeframe:changed', (report) => {
    if (safeFrameOverlay) safeFrameOverlay.hidden = !report.enabled;
    safeFrameBtn?.classList.toggle('active', report.enabled);
  });
  on('cameras:changed', () => refreshCameraPicker());
  on('project:new', () => refreshCameraPicker());
  on('project:loaded', () => refreshCameraPicker());

  const tickFrame = () => {
    if (!compassNeedle) return;
    const yaw = Math.atan2(
      view.camera.position.x - view.controls.target.x,
      view.camera.position.z - view.controls.target.z,
    );
    compassNeedle.style.transform = `rotate(${-yaw}rad)`;
    requestAnimationFrame(tickFrame);
  };
  requestAnimationFrame(tickFrame);
}

/** 2.39:1 bars for the cinematic profile; DOM only, so stills stay clean. */
function buildCinematicFrame() {
  return h(
    'div',
    { class: 'cinematic-frame', 'aria-hidden': 'true', hidden: true },
    h('div', { class: 'cinematic-bar top' }),
    h('div', { class: 'cinematic-bar bottom' }),
  );
}

function syncCinematicFrame() {
  if (!cinematicFrame) return;
  const canvas = view.renderer?.domElement;
  const aspect = canvas?.clientWidth && canvas?.clientHeight ? canvas.clientWidth / canvas.clientHeight : 1;
  const bars = letterboxBars({ frame: Number(app.settings.frame) || 0, aspect });
  cinematicFrame.hidden = !bars.visible;
  cinematicFrame.querySelectorAll('.cinematic-bar').forEach((bar) => {
    bar.style.height = `${bars.fraction * 100}%`;
  });
}

function toggleSafeFrame() {
  const result = setSafeFrame({ enabled: !safeFrameSettings().enabled });
  if (!result.ok) toast(result.errors?.[0] || 'Safe frames failed.', 'error', 3000);
}

function setViewportFocusMode(enabled = !document.body.classList.contains('focus-mode')) {
  document.body.classList.toggle('focus-mode', enabled);
  focusModeBtn?.classList.toggle('active', enabled);
  toast(enabled ? 'Focus mode — Escape to restore the workspace.' : 'Workspace restored.', 'info', 1800);
}

/** Nested broadcast guides drawn over the canvas; never intercepts pointers. */
function buildSafeFrameOverlay() {
  const settings = safeFrameSettings();
  const geometry = safeFrameGeometry(settings);
  const rect = (kind, area) => h('div', {
    class: `safe-frame-rect ${kind}`,
    style: {
      left: `${area.left * 100}%`,
      top: `${area.top * 100}%`,
      width: `${area.width * 100}%`,
      height: `${area.height * 100}%`,
    },
  });
  const line = (axis, offset) => h('div', {
    class: `safe-frame-line ${axis}`,
    style: axis === 'v' ? { left: `${offset * 100}%` } : { top: `${offset * 100}%` },
  });
  return h(
    'div',
    { class: 'safe-frame', 'aria-hidden': 'true', hidden: !settings.enabled },
    rect('action', geometry.action),
    rect('title', geometry.title),
    geometry.show.thirds
      ? [
          line('v', geometry.thirds.x[0]),
          line('v', geometry.thirds.x[1]),
          line('h', geometry.thirds.y[0]),
          line('h', geometry.thirds.y[1]),
        ]
      : null,
    geometry.show.center ? h('div', { class: 'safe-frame-cross' }) : null,
  );
}

function refreshCameraPicker() {
  if (!cameraPicker) return;
  const cameras = listCameras();
  const activeId = app.project?.activeCameraId;
  cameraPicker.replaceChildren(
    ...cameras.map((camera) =>
      h('option', {
        value: camera.id,
        selected: camera.id === activeId,
        text: `${camera.name} · ${camera.type === 'orthographic' ? 'Ortho' : `${camera.focalLength || Math.round(camera.fov)}mm`}`,
      }),
    ),
  );
}

function cameraSelect() {
  cameraPicker = h('select', {
    class: 'camera-select',
    title: 'Scene camera',
    onchange: (e) => {
      activateCamera(e.target.value);
      refreshCameraPicker();
    },
  });
  refreshCameraPicker();
  return cameraPicker;
}

function sceneTriangles() {
  let tris = 0;
  view.scene.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    const index = o.geometry.index;
    const count = index ? index.count : o.geometry.attributes?.position?.count || 0;
    tris += count / 3;
  });
  return Math.round(tris);
}

function updateToolButtons(tool) {
  document.querySelectorAll('#transform-dock .icon-btn').forEach((b) => b.classList.remove('active'));
  const map = { select: '↖', translate: '✥', rotate: '⟳', scale: '⤢' };
  document.querySelectorAll('#transform-dock .icon-btn').forEach((b) => {
    if (b.textContent === map[tool]) b.classList.add('active');
  });
}

function bindViewportEvents(stageEl) {
  const dom = view.renderer.domElement;
  stageEl.addEventListener('dragover', (event) => {
    event.preventDefault();
    stageEl.classList.add('dragging-files');
  });
  stageEl.addEventListener('dragleave', (event) => {
    if (!stageEl.contains(event.relatedTarget)) stageEl.classList.remove('dragging-files');
  });
  stageEl.addEventListener('drop', async (event) => {
    event.preventDefault();
    stageEl.classList.remove('dragging-files');
    const files = [...(event.dataTransfer?.files || [])];
    if (!files.length) return;
    const results = await importFiles(files);
    results.forEach((r) => toast(r, 'info', 4200));
  });
  dom.addEventListener('pointerdown', () => {
    document.querySelectorAll('input:focus, textarea:focus').forEach((el) => el.blur());
  });
  dom.addEventListener('contextmenu', (event) => event.preventDefault());
}

function buildGameHud(host) {
  const score = h('b', { text: '0' });
  const collected = h('b', { text: '0 / 0' });
  const timer = h('b', { text: '0:0.00' });
  const joyKnob = h('i', {});
  const joyPad = h('div', { class: 'joy-pad' }, joyKnob, h('span', { text: 'MOVE' }));
  const jump = h('button', { class: 'game-jump', type: 'button', onclick: () => requestJump() }, 'JUMP');
  const el = h(
    'div',
    { class: 'game-hud', hidden: true },
    h(
      'div',
      { class: 'game-hud-top' },
      h('div', { class: 'game-brand' }, h('span', { text: 'TGG PLAY' }), h('strong', { text: game.active ? 'Live' : 'Ready' })),
      h('div', { class: 'game-counters' }, h('span', { class: 'game-chip' }, 'SCORE ', score), h('span', { class: 'game-chip' }, 'SIGNALS ', collected), h('span', { class: 'game-chip' }, timer)),
    ),
    h('div', { class: 'game-center-hint' }, h('span', { text: 'WASD / arrows · Shift run · Space jump · gamepad supported · P pause · C checkpoint · R restore' })),
    h('div', { class: 'game-interact', hidden: true }),
    h('div', { class: 'game-pause-badge', hidden: true }, h('strong', { text: 'PAUSED' }), h('span', { text: 'Press P to resume' })),
    h(
      'div',
      { class: 'game-controls' },
      joyPad,
      h('div', { class: 'game-actions' }, jump, h('button', { class: 'game-exit', type: 'button', onclick: () => stopGame() }, 'EXIT · ESC')),
    ),
    h(
      'div',
      { class: 'game-win', hidden: true },
      h('strong', { text: 'ALL SIGNALS FOUND' }),
      h('span', { text: 'You found every node in the universe.' }),
      h('span', { class: 'game-win-stats', text: '' }),
      h(
        'div',
        { class: 'row gap wrap' },
        h('button', { type: 'button', onclick: () => restartGame() }, 'PLAY AGAIN'),
        h('button', { type: 'button', onclick: () => stopGame() }, 'RETURN TO STUDIO'),
      ),
    ),
  );
  el._score = score;
  el._collected = collected;
  el._timer = timer;
  el._joyPad = joyPad;
  el._joyKnob = joyKnob;
  el._hint = el.querySelector('.game-center-hint');
  el._interact = el.querySelector('.game-interact');
  el._win = el.querySelector('.game-win');
  el._winStats = el.querySelector('.game-win-stats');
  el._pause = el.querySelector('.game-pause-badge');
  return el;
}

function bindGameHud() {
  if (!hud) return;
  const pad = hud._joyPad;
  let active = false;
  const move = (event) => {
    if (!active) return;
    const rect = pad.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2);
    const y = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2);
    const stick = joystickVector({ x, y });
    setJoystick(stick.x, stick.z);
    hud._joyKnob.style.transform = `translate(${stick.x * 30}px, ${stick.z * 30}px)`;
  };
  pad.addEventListener('pointerdown', (event) => {
    active = true;
    pad.setPointerCapture(event.pointerId);
    move(event);
  });
  pad.addEventListener('pointermove', (event) => {
    if (event.buttons) move(event);
  });
  pad.addEventListener('pointerup', () => {
    active = false;
    setJoystick(0, 0);
    hud._joyKnob.style.transform = '';
  });
  pad.addEventListener('pointercancel', () => {
    active = false;
    setJoystick(0, 0);
    hud._joyKnob.style.transform = '';
  });
}

function updateHud(state) {
  if (!hud) return;
  hud._score.textContent = String(state.score ?? 0);
  hud._collected.textContent = `${state.collected ?? 0} / ${state.total ?? 0}`;
  const seconds = state.time || 0;
  hud._timer.textContent = `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
  const prompt = String(state.prompt || '');
  hud._interact.textContent = prompt;
  hud._interact.hidden = !prompt;
  hud._win.hidden = !state.won;
  if (state.won && hud._winStats) {
    hud._winStats.textContent = `${state.score ?? 0} points · ${state.collected ?? 0}/${state.total ?? 0} signals · ${hud._timer.textContent}`;
  }
}

function bindDirectorEvents() {
  on('recording:progress', ({ elapsed = 0, total = 1 }) => {
    if (progressBar && total) progressBar.style.width = `${Math.min(100, (elapsed / total) * 100)}%`;
  });
}

function bindKeyboard() {
  registerViewportShortcuts();
  window.addEventListener('keydown', (event) => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName) || event.target?.isContentEditable;
    if (typing || app.game.active) return;
    const shortcut = matchShortcut(event, { scope: 'viewport' });
    shortcut?.run(event);
  });
}

const MODE_SHORTCUTS = ['create', 'character', 'scan', 'animate', 'vfx', 'film', 'game', 'library', 'ai'];

/**
 * Viewport, tool and timeline keys. Declared once so the studio guide and the
 * conflict check read the same list instead of a hand-copied table.
 */
function registerViewportShortcuts() {
  const deleteSelected = () => {
    const count = deleteSelection();
    if (count) toast(`${count} object${count === 1 ? '' : 's'} deleted.`, 'info', 1800);
  };
  const shortcuts = [
    {
      id: 'tool.select',
      keys: 'q',
      label: 'Select tool',
      run: () => {
        setTool('select');
        view.transform.visible = false;
        updateToolButtons('select');
      },
    },
    { id: 'tool.translate', keys: 'w', label: 'Move tool', run: () => { setTool('translate'); updateToolButtons('translate'); } },
    { id: 'tool.rotate', keys: 'e', label: 'Rotate tool', run: () => { setTool('rotate'); updateToolButtons('rotate'); } },
    { id: 'tool.scale', keys: 'r', label: 'Scale tool', run: () => { setTool('scale'); updateToolButtons('scale'); } },
    { id: 'viewport.frame', keys: 'f', label: 'Frame selection', run: () => frameSelection() },
    {
      id: 'viewport.grid',
      keys: 'g',
      label: 'Toggle grid',
      run: () => {
        app.settings.grid = !app.settings.grid;
        if (view.grid) view.grid.visible = app.settings.grid;
      },
    },
    { id: 'viewport.bloom', keys: 'b', label: 'Toggle bloom / post FX', run: () => setPostFX(!app.settings.bloom) },
    {
      id: 'viewport.focus',
      keys: 'mod+shift+f',
      label: 'Toggle viewport focus mode',
      run: (event) => {
        event.preventDefault();
        setViewportFocusMode();
      },
    },
    {
      id: 'timeline.play',
      keys: 'space',
      label: 'Play / pause the animation',
      when: () => !ui.studio,
      run: (event) => {
        event.preventDefault();
        togglePlay();
      },
    },
    {
      id: 'selection.delete',
      keys: 'delete',
      label: 'Delete selection',
      when: () => app.selection.length > 0 && !director.active,
      run: deleteSelected,
    },
    {
      id: 'selection.deleteBackspace',
      keys: 'backspace',
      label: 'Delete selection',
      when: () => app.selection.length > 0 && !director.active,
      run: deleteSelected,
    },
    { id: 'selection.duplicate', keys: 'shift+d', label: 'Duplicate selection', run: () => duplicateSelection() },
    {
      id: 'selection.back',
      keys: 'alt+arrowleft',
      label: 'Previous selection',
      run: (event) => {
        event.preventDefault();
        const objects = selectionBack();
        if (objects) toast(objects.length ? `Selected ${objects[0].name || 'object'}.` : 'Selection cleared.', 'info', 1400);
      },
    },
    {
      id: 'selection.forward',
      keys: 'alt+arrowright',
      label: 'Next selection',
      run: (event) => {
        event.preventDefault();
        const objects = selectionForward();
        if (objects) toast(objects.length ? `Selected ${objects[0].name || 'object'}.` : 'Selection cleared.', 'info', 1400);
      },
    },
    {
      id: 'history.undo',
      keys: 'mod+z',
      label: 'Undo',
      run: (event) => {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('tgg:undo'));
      },
    },
    {
      id: 'history.redo',
      keys: 'mod+shift+z',
      label: 'Redo',
      run: (event) => {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('tgg:redo'));
      },
    },
    {
      id: 'studio.escape',
      keys: 'escape',
      label: 'Exit play mode, direction or a studio',
      when: () => !document.body.classList.contains('sheet-open'),
      run: () => {
        if (document.body.classList.contains('focus-mode')) setViewportFocusMode(false);
        else if (app.game.active) stopGame();
        else if (director.active) stopFilm();
        else if (ui.studio) closeStudio();
        else setSelection([]);
      },
    },
  ];
  MODE_SHORTCUTS.forEach((mode, index) => {
    shortcuts.push({
      id: `mode.${mode}`,
      keys: String(index + 1),
      label: `Open ${mode}`,
      listed: false,
      run: () => import('../core/state.js').then(({ setMode }) => setMode(mode)),
    });
  });
  shortcuts.push({
    id: 'mode.universe',
    keys: '0',
    label: 'Open the universe hub',
    listed: false,
    run: () => import('../core/state.js').then(({ setMode }) => setMode('universe')),
  });
  shortcuts.forEach((shortcut) => {
    if (!hasShortcut(shortcut.id)) registerShortcut({ ...shortcut, scope: 'viewport' });
  });
}

export function startPlayMode() {
  if (!app.selection.length) {
    const first = [...app.characters.values()][0];
    if (first) setSelection([first.group]);
  }
  startGame();
}
