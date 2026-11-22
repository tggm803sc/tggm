/**
 * Application shell: header, mode navigation, three-column workspace,
 * context footer, status, toasts and the export menu.
 */
import { app, on, selectionBack, selectionForward, selectionHistoryStatus, setMode } from '../core/state.js';
import { saveLocal as saveProjectLocal, undo, redo } from '../core/project.js';
import { exportPNG, exportGLB, exportOBJ, exportProjectFile, formatExportReport, importFiles } from '../assets/io.js';
import { exportGameHTML } from '../game/exporter.js';
import { toast } from './toast.js';
import { h, iconBtn, btn } from './dom.js';
import { ui } from './state.js';
import { MODES, mountModePanel, mountFooter } from './modes.js';
import { renderOutliner, renderInspector } from './panels.js';
import { openSettings } from './settings.js';
import { closeActiveStudio } from './studios.js';
import { mountUniverseWorkspace, unmountUniverseWorkspace } from './universe.js';
import { formatShortcut, hasShortcut, listShortcuts, matchShortcut, registerShortcut } from './shortcuts.js';
import { railLayout } from './layout.js';
import { initNetworkStatus } from '../integrations/network-status.js';

let shell = null;
let modeSheetEl = null;
let sheetPreviousFocus = null;
let statusEl = null;
let networkEl = null;
let projectNameEl = null;
let saveHintEl = null;
let syncHistoryButtons = () => {};


export function buildShell(root) {
  root.innerHTML = '';
  const nav = h('nav', { class: 'mode-nav', 'aria-label': 'Studio modes' });
  const topActions = h('div', { class: 'top-actions' });
  const brand = h(
    'div',
    {
      class: 'brand',
      role: 'button',
      tabindex: '0',
      title: 'Open the Universe production hub',
      onclick: () => setMode('universe'),
      onkeydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setMode('universe');
        }
      },
    },
    h('div', { class: 'brand-mark' }, h('span', { text: 'TGG' }), h('i', {})),
    h(
      'div',
      { class: 'brand-text' },
      h('strong', { text: 'Creative Universe' }),
      h('span', { text: 'CREATE · SCAN · ANIMATE · DIRECT' }),
    ),
  );

  projectNameEl = h('input', {
    class: 'project-name',
    value: app.project?.name || 'Untitled Universe',
    title: 'Project name',
    onchange: async (e) => {
      const { setProjectName } = await import('../core/project.js');
      const result = setProjectName(e.target.value);
      if (!result.ok) {
        toast(result.error, 'error');
        e.target.value = app.project?.name || 'Untitled Universe';
        return;
      }
      e.target.value = result.name;
      toast(
        result.duplicate ? 'Renamed — a recent project uses this name.' : 'Project renamed.',
        result.duplicate ? 'info' : 'success',
      );
    },
  });
  statusEl = h('span', { class: 'status-pill', text: 'Ready' });
  networkEl = h('span', { class: 'net-status online', text: 'Online' });
  initNetworkStatus(networkEl);
  const retrySave = () => {
    if (saveHintEl.dataset.retry !== '1') return;
    const result = saveProjectLocal();
    if (!result.ok) toast(result.message, 'error', 5200);
  };
  saveHintEl = h('span', {
    class: 'save-hint',
    role: 'status',
    onclick: retrySave,
    onkeydown: (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        retrySave();
      }
    },
  });

  const backSelectionBtn = iconBtn('‹', 'Previous selection (Alt+←)', () => {
    const objects = selectionBack();
    toast(objects === null ? 'No previous selection.' : objects.length ? `Selected ${objects[0].name || 'object'}.` : 'Selection cleared.', 'info', 1600);
  });
  const forwardSelectionBtn = iconBtn('›', 'Next selection (Alt+→)', () => {
    const objects = selectionForward();
    toast(objects === null ? 'No next selection.' : objects.length ? `Selected ${objects[0].name || 'object'}.` : 'Selection cleared.', 'info', 1600);
  });
  const syncSelectionHistory = () => {
    const state = selectionHistoryStatus();
    backSelectionBtn.disabled = !state.canBack;
    forwardSelectionBtn.disabled = !state.canForward;
  };
  syncHistoryButtons = syncSelectionHistory;
  syncSelectionHistory();
  const undoBtn = iconBtn('↶', 'Undo (⌘Z)', () => {
    const result = undo();
    toast(result.ok ? `Undo · ${result.diffText}` : result.message, 'info', 2000);
  });
  const redoBtn = iconBtn('↷', 'Redo (⇧⌘Z)', () => {
    const result = redo();
    toast(result.ok ? `Redo · ${result.diffText}` : result.message, 'info', 2000);
  });

  topActions.append(
    h('div', { class: 'history-buttons' }, backSelectionBtn, forwardSelectionBtn, h('span', { class: 'header-divider' }), undoBtn, redoBtn),
    h('div', { class: 'header-divider' }),
    btn('Save', () => {
      const result = saveProjectLocal();
      toast(result.message, result.ok ? 'success' : 'error');
    }, { variant: 'ghost', icon: '◉' }),
    btn('Export', openExportMenu, { variant: 'ghost', icon: '⇩' }),
    iconBtn('⚙', 'Settings', () => openSettings()),
    iconBtn('⌄', 'Open the mode sheet', () => setModeSheet(!modeSheetEl?.classList.contains('open')), { class: 'sheet-toggle' }),
    iconBtn('☰', 'Toggle panels', () => {
      if (window.innerWidth < 960) {
        document.body.classList.toggle('show-left');
        document.body.classList.toggle('show-right', false);
      }
    }, { class: 'mobile-only' }),
    iconBtn('◧', 'Toggle inspector', () => {
      document.body.classList.toggle('show-right');
      document.body.classList.toggle('show-left', false);
    }, { class: 'mobile-only' }),
    iconBtn('▤', 'Diagnostics', () => import('./settings.js').then(({ openDiagnosticsView }) => openDiagnosticsView()), { class: 'mobile-only diagnostics-toggle' }),
  );

  const topbar = h(
    'header',
    { class: 'topbar' },
    brand,
    h('div', { class: 'project-block' }, projectNameEl, h('div', { class: 'project-meta' }, statusEl, networkEl, saveHintEl)),
    nav,
    topActions,
  );

  MODES.forEach((mode) => {
    nav.appendChild(
      h(
        'button',
        {
          class: `mode-btn ${mode.id === ui.activeMode ? 'active' : ''}`,
          'data-mode': mode.id,
          type: 'button',
          title: `${mode.label} — ${mode.hint}`,
          onclick: () => setMode(mode.id),
        },
        h('span', { class: 'mode-icon', text: mode.icon }),
        h('span', { class: 'mode-label', text: mode.label }),
      ),
    );
  });

  // Compact layouts open the nine modes as a bottom sheet instead of a row.
  const sheetGrid = h('div', { class: 'mode-sheet-grid' });
  MODES.forEach((mode) => {
    sheetGrid.appendChild(
      h(
        'button',
        {
          class: 'mode-sheet-btn',
          type: 'button',
          'data-mode': mode.id,
          onclick: () => {
            setModeSheet(false);
            setMode(mode.id);
          },
        },
        h('span', { class: 'mode-icon', text: mode.icon }),
        h('span', { class: 'mode-sheet-label', text: mode.label }),
      ),
    );
  });
  const modeSheet = h(
    'div',
    { class: 'mode-sheet', id: 'mode-sheet', 'aria-hidden': 'true' },
    h(
      'div',
      { class: 'mode-sheet-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Studio modes' },
      h('div', { class: 'mode-sheet-head' }, h('strong', { text: 'Modes' }), iconBtn('✕', 'Close modes', () => setModeSheet(false))),
      sheetGrid,
    ),
  );
  modeSheet.addEventListener('pointerdown', (event) => {
    if (event.target === modeSheet) setModeSheet(false);
  });
  modeSheetEl = modeSheet;

  const outliner = h('div', { class: 'outliner', id: 'outliner' });
  const modePanel = h('div', { class: 'mode-panel', id: 'mode-panel' });
  const inspector = h('div', { class: 'inspector', id: 'inspector' });
  const stage = h(
    'main',
    { class: 'stage', id: 'stage' },
    h('div', { class: 'viewport', id: 'viewport' }),
    h('div', { class: 'universe-layer', id: 'universe-layer', hidden: true }),
    h('div', { class: 'studio-layer', id: 'studio-layer', hidden: true }),
  );
  const workspace = h(
    'div',
    { class: 'workspace' },
    h('aside', { class: 'dock dock-left', id: 'dock-left' }, h('div', { class: 'dock-head' }, h('span', { text: 'Universe' }), h('span', { class: 'dock-badge', text: 'OUTLINER' })), outliner),
    stage,
    h('aside', { class: 'dock dock-right', id: 'dock-right' }, h('div', { class: 'dock-scroll' }, modePanel, inspector)),
  );
  const footer = h('footer', { class: 'bottombar', id: 'footer' });

  const appEl = h('div', { class: 'app' }, topbar, workspace, footer, modeSheet);
  root.appendChild(appEl);
  document.body.dataset.mode = ui.activeMode;
  applyLayoutDataset();

  shell = { appEl, stage, footer, nav, outliner, modePanel, inspector, topbar, modeSheet, universeLayer: stage.querySelector('#universe-layer') };
  initShellListeners();
  setInterval(updateSaveHint, 20_000);
  updateStatus('Ready');
  return {
    refresh: refreshAll,
    stage,
    footer,
    modePanel,
    inspector,
    navigation: nav,
  };
}

function initShellListeners() {
  on('mode:changed', ({ mode }) => {
    refreshMode(mode);
  });
  on('selection:changed', () => {
    renderOutliner();
    renderInspector();
    syncHistoryButtons();
    if (ui.activeMode === 'character' && shell?.modePanel) {
      mountModePanel(shell.modePanel, 'character');
    }
  });
  window.addEventListener('tgg:undo', () => undo());
  window.addEventListener('tgg:redo', () => redo());
  window.addEventListener('resize', applyLayoutDataset);
  let dragDepth = 0;
  const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    dragDepth += 1;
    document.body.classList.add('drop-files');
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove('drop-files');
  });
  window.addEventListener('dragover', (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
  window.addEventListener('drop', async (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('drop-files');
    const { queueImportFiles, drainImportQueue } = await import('../assets/import-queue.js');
    const { importFiles } = await import('../assets/io.js');
    const queue = queueImportFiles(event.dataTransfer?.files || []);
    queue.rejected.forEach((entry) => toast(`${entry.name}: ${entry.message}`, 'error', 4600));
    if (!queue.accepted.length) return;
    const results = await drainImportQueue(queue, (file) => importFiles([file]));
    results.forEach((message) => toast(message, 'info', 4200));
  });
  on('project:loaded', () => {
    if (projectNameEl && app.project) projectNameEl.value = app.project.name;
    refreshAll();
  });
  on('project:new', () => {
    if (projectNameEl && app.project) projectNameEl.value = app.project.name;
    refreshAll();
  });
  on('project:demo', () => {
    if (projectNameEl && app.project) projectNameEl.value = app.project.name;
    refreshAll();
    window.dispatchEvent(new CustomEvent('tgg-demo-refreshed'));
  });
  on('project:renamed', ({ name }) => {
    if (projectNameEl) projectNameEl.value = name;
  });
  on('project:changed', () => {
    renderOutliner();
    updateStatus('Unsaved changes');
    updateSaveHint();
  });
  on('history:changed', ({ label } = {}) => {
    if (label && !['init', 'Undo', 'Redo'].includes(label)) {
      const undo = document.querySelector('button[aria-label^="Undo"]');
      if (undo) undo.setAttribute('aria-label', `Undo ${label} (⌘Z)`);
    }
    renderOutliner();
    updateSaveHint();
  });
  on('project:saved', ({ at, mode }) => {
    updateStatus('Saved');
    if (saveHintEl) {
      saveHintEl.dataset.retry = '0';
      saveHintEl.removeAttribute('tabindex');
      saveHintEl.classList.remove('actionable');
      saveHintEl.textContent = `Autosaved ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
  });
  on('project:autosave-failed', () => {
    updateStatus('Autosave blocked');
    if (saveHintEl) {
      saveHintEl.dataset.retry = '1';
      saveHintEl.tabIndex = 0;
      saveHintEl.classList.add('actionable');
      saveHintEl.textContent = 'Autosave blocked — retry';
    }
  });
  on('project:touched', () => updateStatus('Editing'));
  on('viewport:ready', () => refreshAll());
  on('game:start', () => document.body.classList.add('game-active'));
  on('game:stop', () => document.body.classList.remove('game-active'));
  on('director:start', () => document.body.classList.add('directing'));
  on('director:end', () => document.body.classList.remove('directing'));
  registerGlobalShortcuts();
  window.addEventListener('keydown', (event) => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName) || event.target?.isContentEditable;
    if (typing) return;
    const shortcut = matchShortcut(event, { scope: 'global' });
    shortcut?.run(event);
  });
}

/** Shortcuts that work anywhere in the studio, including inside dialogs. */
function registerGlobalShortcuts() {
  const shortcuts = [
    {
      id: 'project.save',
      keys: 'mod+s',
      label: 'Save on this device',
      run: (event) => {
        event.preventDefault();
        const result = saveProjectLocal();
        toast(result.message, result.ok ? 'success' : 'error');
      },
    },
    { id: 'help.open', keys: 'shift+/', label: 'Open the studio guide', run: () => openHelp() },
    {
      id: 'sheet.close',
      keys: 'escape',
      label: 'Close the mode sheet',
      when: () => document.body.classList.contains('sheet-open'),
      run: () => setModeSheet(false),
    },
  ];
  shortcuts.forEach((shortcut) => {
    if (!hasShortcut(shortcut.id)) registerShortcut({ ...shortcut, scope: 'global' });
  });
}

/** Tag the document with the active layout size so CSS can follow the audit. */
function applyLayoutDataset() {
  document.body.dataset.layout = railLayout(window.innerWidth).size;
}

function setModeSheet(open) {
  if (!modeSheetEl) return;
  const isOpen = modeSheetEl.classList.contains('open');
  if (open === isOpen) return;
  modeSheetEl.classList.toggle('open', open);
  modeSheetEl.setAttribute('aria-hidden', String(!open));
  document.body.classList.toggle('sheet-open', open);
  if (open) {
    sheetPreviousFocus = document.activeElement;
    modeSheetEl.querySelector('.mode-sheet-btn')?.focus?.({ preventScroll: true });
  } else {
    const previous = sheetPreviousFocus;
    sheetPreviousFocus = null;
    if (previous?.isConnected) previous.focus?.({ preventScroll: true });
  }
}

export function refreshAll() {
  refreshMode(ui.activeMode);
  renderOutliner();
  renderInspector();
}

function refreshMode(mode) {
  if (ui.activeMode !== mode) ui.activeMode = mode;
  document.body.dataset.mode = mode;
  shell?.nav.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  shell?.modeSheet?.querySelectorAll('.mode-sheet-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  setModeSheet(false);
  if (!shell) return;
  mountModePanel(shell.modePanel, mode);
  mountFooter(shell.footer, mode);
  if (mode === 'universe') {
    shell.universeLayer.hidden = false;
    mountUniverseWorkspace(shell.universeLayer, MODES);
  } else {
    shell.universeLayer.hidden = true;
    unmountUniverseWorkspace();
  }
  renderInspector();
  renderOutliner();
  if (mode !== 'scan' && ui.studio?.name === 'scan') closeStudio();
  if (mode !== 'library' && ui.studio?.name === 'library') closeStudio();
}

export function closeStudio() {
  closeActiveStudio();
}

export function updateStatus(text) {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.className = `status-pill ${text === 'Saved' ? 'ok' : text.includes('blocked') ? 'warn' : ''}`;
}

function updateSaveHint() {
  if (!saveHintEl) return;
  if (!app.project) return;
  if (saveHintEl.dataset.retry === '1') return;
  if (app.project.dirty) saveHintEl.textContent = 'Unsaved · autosave in a moment';
  else if (!saveHintEl.textContent) saveHintEl.textContent = 'All changes saved';
}

export function openExportMenu() {
  import('./settings.js').then(({ openModal }) => {
    const content = h(
      'div',
      { class: 'export-menu' },
      h('p', { class: 'muted', text: 'Take the universe with you. Everything here is yours.' }),
      h(
        'div',
        { class: 'export-grid' },
        exportCard('glb', 'glTF · GLB', 'Geometry, materials, rigs and skin weights for Blender, Unity, Unreal or three.js.', async () => {
          const result = await exportGLB({ filename: `${slug(app.project?.name)}.glb` });
          toast(
            result.ok ? `Exported ${result.filename}. ${formatExportReport(result)}` : result.message || 'GLB export failed validation.',
            result.ok ? (result.warnings?.length ? 'info' : 'success') : 'error',
            result.warnings?.length ? 9000 : 5200,
          );
        }),
        exportCard('obj', 'OBJ', 'Universal mesh exchange for classic pipelines.', () => {
          exportOBJ({ filename: `${slug(app.project?.name)}.obj` });
          toast('OBJ exported.', 'success');
        }),
        exportCard('png', 'PNG still', 'A high-resolution render of the current camera.', () => {
          const result = exportPNG({ filename: `${slug(app.project?.name)}-${Date.now()}.png`, width: 2560, height: 1440 });
          toast(result.ok ? 'Still exported at 2560×1440.' : result.message || 'Still export failed.', result.ok ? 'success' : 'error');
        }),
        exportCard('json', 'Project file', 'The complete editable universe, including characters and clips.', async () => {
          const result = await exportProjectFile({ filename: `${slug(app.project?.name)}.tggcu.json` });
          toast(
            result.ok ? `Project file exported · sha256 ${result.integrity.hash.slice(0, 12)}…` : result.message || 'Project export failed.',
            result.ok ? 'success' : 'error',
          );
        }),
        exportCard('game', 'Playable game', 'A standalone HTML game with your scene, collectibles and controller.', async () => {
          try {
            const result = await exportGameHTML({ filename: `${slug(app.project?.name)}-game.html` });
            const warnings = result.warnings || [];
            toast(
              `Game exported (${result.pickups} collectibles). ${formatExportReport(result)}`,
              warnings.length ? 'info' : 'success',
              warnings.length ? 10000 : 5000,
            );
          } catch (err) {
            toast(`Game export failed: ${err.message}`, 'error', 5000);
          }
        }),
        exportCard('import', 'Import assets', 'GLB, glTF, OBJ, PNG textures or a TGG project.', () => {
          const input = h('input', {
            type: 'file',
            multiple: true,
            accept: '.glb,.gltf,.obj,.json',
            onchange: async (e) => {
              const results = await importFiles(e.target.files);
              results.forEach((r) => toast(r, 'info', 4200));
            },
          });
          input.click();
        }),
      ),
      h(
        'div',
        { class: 'modal-foot' },
        h('span', { class: 'muted tiny', text: 'Video and film renders export from the Film workspace.' }),
      ),
    );
    openModal('Export the universe', content);
  });
}

function exportCard(id, title, desc, action) {
  return h(
    'button',
    { class: 'export-card', type: 'button', 'data-export': id, onclick: action },
    h('strong', { text: title }),
    h('span', { text: desc }),
  );
}

function slug(value) {
  return (value || 'tgg-universe')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'tgg-universe';
}

function openHelp() {
  import('./settings.js').then(({ openModal }) => {
    // The guide reads the shortcut registry, so a new binding cannot be listed
    // twice or forgotten here.
    const shortcuts = listShortcuts({ listedOnly: true }).map((entry) => [formatShortcut(entry.combo), entry.label]);
    shortcuts.push(['1 – 9', 'Jump between studio modes'], ['Shift + click', 'Multi-select']);
    const content = h(
      'div',
      { class: 'help' },
      h('p', { class: 'muted', text: 'One universe, nine disciplines. Everything you make is editable and exportable.' }),
      h(
        'div',
        { class: 'shortcut-grid' },
        shortcuts.map(([keys, label]) =>
          h('div', { class: 'shortcut-row' }, h('kbd', { text: keys }), h('span', { text: label })),
        ),
      ),
      h('div', { class: 'modal-foot' }, h('span', { class: 'muted tiny', text: 'TGG Creative Universe · v0.1 · PC + mobile' })),
    );
    openModal('Studio guide', content);
  });
}

setTimeout(() => {
  on('project:demo', () => toast('Welcome to TGG Creative Universe. Nova is on stage — open AI and describe your world.', 'success', 6200));
}, 0);
