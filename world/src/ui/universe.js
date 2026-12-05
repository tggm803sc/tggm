/**
 * The Creative Universe production hub.
 *
 * A full-stage workspace over the live scene connects every studio and the
 * shared asset catalog. It is intentionally a thin UI over the existing mode
 * panels, scene and library — no production data is duplicated here.
 */
import { app, on, setMode, setSelection } from '../core/state.js';
import { frameObject } from '../core/scene.js';
import { setActiveClip } from '../anim/timeline.js';
import { saveLocal } from '../core/project.js';
import { applyAsset, saveSelectionAsAsset } from '../assets/library.js';
import { importFiles } from '../assets/io.js';
import {
  assetKindMeta,
  collectProjectAssets,
  loadSharedAssets,
  summarizeAssets,
} from '../assets/pipeline.js';
import {
  btn,
  clear,
  debounce,
  emptyState,
  h,
  openFilePicker,
  section,
} from './dom.js';
import { toast } from './toast.js';
import { openMocapStudio, openScanStudio } from './studios.js';
import { assetActionPlan, studioLaunchPlan } from './wiring.js';

const STUDIO_CARDS = [
  {
    id: 'world',
    mode: 'universe',
    title: 'TGG World',
    kicker: 'OPEN-WORLD CAREER SIMULATOR',
    description: 'Play the airport cargo mission and the Studio 808 session, then run the sixteen-stage AI director pipeline.',
    icon: '◉',
  },
  {
    id: 'specialists',
    mode: 'universe',
    title: 'Specialist Skills',
    kicker: '27-SPECIALIST WORKFORCE',
    description: 'Assign a task, inspect the matched skills and review the coordinated work order.',
    icon: '⌘',
  },
  {
    id: 'builder',
    mode: 'universe',
    title: 'Auto Builder',
    kicker: '3D / 4D CREATION ENGINE',
    description: 'Turn a brief into a real tested project with an isolated workspace, live preview and recovery commit.',
    icon: '✦',
  },
  {
    id: 'forge3d',
    href: './forge.html#3d',
    title: 'TGG 3D Forge',
    kicker: 'CREATE / RIG / VALIDATE / EXPORT',
    description: 'Local procedural characters and props, real GLB validation, asset provenance and a handoff to gameplay.',
    icon: '◇',
  },
  {
    id: 'gameplayforge',
    href: './forge.html#gameplay',
    title: 'TGG Gameplay Forge',
    kicker: 'STAGE / TEST / RECORD',
    description: 'Attach a validated asset to a browser scenario, run deterministic playtests and record the result.',
    icon: '⬢',
  },
  {
    id: 'graphics',
    href: './graphics.html',
    title: 'TGG Graphics Studio',
    kicker: 'IMPORT / INSPECT / OPTIMIZE / EXPORT',
    description: 'Bring a GLB or glTF in, measure what it costs on PC and mobile, apply TGG presets and export a validated, re-imported asset.',
    icon: '◐',
  },
  {
    id: 'create',
    mode: 'create',
    title: '3D Studio',
    kicker: 'MODEL / SCULPT / MATERIAL',
    description: 'Build props, sets and sculpted forms, then exchange GLB, OBJ and PNG.',
    icon: '◈',
  },
  {
    id: 'scan',
    mode: 'scan',
    title: 'Scanner Studio',
    kicker: 'CAPTURE REALITY',
    description: 'Face, body, object and environment capture with on-device reconstruction.',
    icon: '◎',
  },
  {
    id: 'character',
    mode: 'character',
    title: 'Character Studio',
    kicker: 'CAST / RIG / FACE',
    description: 'Procedural humans with editable bodies, faces, wardrobe and expressions.',
    icon: '☺',
  },
  {
    id: 'motion',
    mode: 'animate',
    title: 'Motion Studio',
    kicker: 'PERFORMANCE CAPTURE',
    description: 'Drive a rig from the webcam and bake each take into editable keys.',
    icon: '◉',
  },
  {
    id: 'animate',
    mode: 'animate',
    title: 'Animation Studio',
    kicker: 'KEYFRAMES / TIMELINE',
    description: 'Layer clips, transforms and expression curves on one shared timeline.',
    icon: '▶',
  },
  {
    id: 'vfx',
    mode: 'vfx',
    title: 'VFX Studio',
    kicker: 'LIGHT / FX / SHADERS',
    description: 'Stage environments, particles, shaders and cinematic post-processing.',
    icon: '✦',
  },
  {
    id: 'film',
    mode: 'film',
    title: 'Film Studio',
    kicker: 'STORYBOARD / DIRECT / RECORD',
    description: 'Board shots, move cameras A→B, play the film and record the viewport.',
    icon: '▤',
  },
  {
    id: 'game',
    mode: 'game',
    title: 'Game Studio',
    kicker: 'PLAY / COLLECT / EXPORT',
    description: 'Drop into third-person play and ship the scene as a standalone game.',
    icon: '⬢',
  },
  {
    id: 'gamesupervisor',
    href: './game-studio/index.html',
    title: 'TGG Game Production Supervisor',
    kicker: 'DESIGN / BUILD / TEST / SHIP',
    description: 'Coordinate the complete game lifecycle, 24 specialist departments, original concepts, level blueprints, QA and release readiness.',
    icon: '🎮',
  },
  {
    id: 'gameconceptdesigner',
    href: './game-studio/index.html#concepts',
    title: 'TGG Game Concept Designer Supervisor',
    kicker: 'WORLDS / CHARACTERS / LEVELS / SYSTEMS',
    description: 'Develop original game worlds, characters, districts, missions, vehicles, props, gameplay systems and visual direction.',
    icon: '◇',
  },
  {
    id: 'library',
    mode: 'library',
    title: 'Asset Library',
    kicker: 'SHARED PIPELINE',
    description: 'Reusable characters, objects, clips, films and renders across projects.',
    icon: '❒',
  },
];

let activeCleanup = null;

function pickupCount() {
  let count = 0;
  app.registry.forEach((node) => {
    if (node.userData?.gameTag === 'pickup') count += 1;
  });
  return count;
}

function studioBadge(card, stats) {
  if (card.id === 'world') return 'playable build';
  if (card.id === 'specialists') return '27 specialists';
  if (card.id === 'builder') return '17-stage engine';
  if (card.id === 'forge3d') return 'local pipeline';
  if (card.id === 'gameplayforge') return 'browser playtest';
  if (card.id === 'gamesupervisor') return '8-phase production';
  if (card.id === 'gameconceptdesigner') return 'concept development';
  if (card.id === 'create') return `${stats.objects} object${stats.objects === 1 ? '' : 's'}`;
  if (card.id === 'scan') return 'on-device';
  if (card.id === 'character') return `${stats.characters} cast`;
  if (card.id === 'motion') return 'camera / mocap';
  if (card.id === 'animate') return `${stats.clips} clip${stats.clips === 1 ? '' : 's'}`;
  if (card.id === 'vfx') return 'live FX';
  if (card.id === 'film') return `${stats.filmShots} shot${stats.filmShots === 1 ? '' : 's'}`;
  if (card.id === 'game') return `${pickupCount()} pickups`;
  return `${stats.library} saved`;
}

export function openTggWorld() {
  const win = window.open('./world.html', 'tgg-world');
  if (!win) toast('Allow pop-ups to open TGG World.', 'error');
  return win;
}

function launchStudio(card) {
  if (card.href) {
    const name = card.id === 'gameplayforge' ? 'tgg-gameplay-forge' : card.id === 'gamesupervisor' ? 'tgg-game-production-supervisor' : card.id === 'gameconceptdesigner' ? 'tgg-game-concept-designer' : 'tgg-3d-forge';
    const win = window.open(card.href, name);
    if (!win) toast('Allow pop-ups to open the Forge.', 'error');
    return;
  }
  if (card.id === 'world') {
    openTggWorld();
    return;
  }
  if (card.id === 'specialists') {
    const win = window.open('./specialists.html', 'tgg-specialists');
    if (!win) toast('Allow pop-ups to open Specialist Skills.', 'error');
    return;
  }
  if (card.id === 'builder') {
    const win = window.open('./builder.html', 'tgg-auto-builder');
    if (!win) toast('Allow pop-ups to open Auto Builder.', 'error');
    return;
  }
  const plan = studioLaunchPlan(card.id);
  if (!plan) return;
  if (plan.overlay === 'scan') {
    setMode(plan.mode);
    openScanStudio({ tab: plan.tab || 'object' });
    return;
  }
  if (plan.overlay === 'mocap') {
    setMode(plan.mode);
    openMocapStudio();
    return;
  }
  setMode(plan.mode);
}

/**
 * One implementation for the hub hero and the compact rail. The callback lets
 * the central catalog refresh without duplicating import/save logic.
 */
function createAssetActions(onChange = () => {}) {
  const importAction = () => openFilePicker({
    accept: '.glb,.gltf,.obj,.json',
    multiple: true,
    onFiles: async (files) => {
      const results = await importFiles(files);
      results.forEach((result) => toast(result, 'info', 4200));
      onChange();
    },
  });

  const saveSelection = async () => {
    const selected = app.selection[0];
    if (!selected) {
      toast('Select an object or character first.', 'info');
      return;
    }
    const kindName = selected.userData?.characterInstance ? 'character' : 'object';
    try {
      const result = await saveSelectionAsAsset(kindName);
      toast(result.message, result.ok ? 'success' : 'error');
      onChange();
    } catch (err) {
      console.error('Saving selection to the library failed', err);
      toast('Could not save this selection to the library.', 'error');
    }
  };

  return { importAction, saveSelection };
}

function statTile(label, value) {
  return h(
    'div',
    { class: 'universe-stat' },
    h('span', { text: label }),
    h('strong', { text: String(value) }),
  );
}

function renderStats(host, stats) {
  clear(host);
  [
    ['Scene objects', stats.objects],
    ['Characters', stats.characters],
    ['Clips', stats.clips],
    ['Film shots', stats.filmShots],
    ['Saved assets', stats.library],
  ].forEach(([label, value]) => host.appendChild(statTile(label, value)));
}

function block(title, subtitle, right, body) {
  return h(
    'section',
    { class: 'universe-block' },
    h(
      'div',
      { class: 'universe-block-head' },
      h('div', {}, h('h2', { text: title }), subtitle ? h('p', { text: subtitle }) : null),
      right || null,
    ),
    body,
  );
}

function assetCard(entry, onOpen) {
  const meta = assetKindMeta(entry.kind);
  const action = entry.source === 'library' ? (entry.kind === 'video' ? 'Download' : 'Insert') : 'Open';
  return h(
    'button',
    {
      type: 'button',
      class: 'universe-asset',
      title: `${action} ${entry.name}`,
      onclick: () => onOpen(entry),
    },
    h(
      'span',
      { class: 'universe-asset-thumb' },
      entry.thumb
        ? h('img', { src: entry.thumb, alt: entry.name })
        : h('span', { class: 'universe-asset-glyph', text: meta.icon }),
      h('span', { class: 'universe-asset-source', text: entry.source === 'library' ? 'LIBRARY' : entry.source === 'scene' ? 'SCENE' : 'PROJECT' }),
    ),
    h(
      'span',
      { class: 'universe-asset-meta' },
      h('strong', { text: entry.name }),
      h('span', { class: 'muted tiny', text: entry.detail || meta.singular }),
    ),
    h('span', { class: 'universe-asset-cta', text: action }),
  );
}

async function openEntry(entry) {
  try {
    const plan = assetActionPlan(entry);
    if (plan.type === 'library-insert') {
      const result = await applyAsset(entry.asset);
      toast(result.message, result.ok ? 'success' : 'error');
      return;
    }
    if (plan.type === 'studio-jump') {
      setSelection([plan.select]);
      frameObject(plan.select);
      setMode(plan.mode);
      return;
    }
    if (plan.type === 'clip') {
      setActiveClip(plan.clipId);
      setMode(plan.mode);
      toast(`Opened “${entry.name}” on the timeline.`, 'info');
      return;
    }
    if (plan.type === 'film') {
      setMode(plan.mode);
      toast(`Opened “${entry.name}” in Film.`, 'info');
      return;
    }
    toast(plan.reason || 'That asset cannot be opened here.', 'info');
  } catch (err) {
    console.error('Creative Universe asset action failed', err);
    toast('That asset could not be opened. The production is unchanged.', 'error');
  }
}

/**
 * Mount the full-stage hub. Returns and stores a cleanup function so event
 * subscriptions and late library reads never outlive the workspace.
 */
export function mountUniverseWorkspace(container, modes = []) {
  unmountUniverseWorkspace();
  if (!container) return null;
  container.innerHTML = '';

  const modeById = new Map(modes.map((mode) => [mode.id, mode]));
  const statsHost = h('div', { class: 'universe-stats' });
  const studioGrid = h('div', { class: 'universe-studio-grid' });
  const assetGrid = h('div', { class: 'universe-asset-grid' });
  const assetCount = h('span', { class: 'universe-count universe-asset-count', text: 'Loading shared catalog…' });
  const assetNote = h('p', { class: 'universe-note muted tiny', text: '' });
  let kind = '';
  let query = '';
  let stats = summarizeAssets(collectProjectAssets());
  let disposed = false;
  let loadVersion = 0;

  renderStats(statsHost, stats);

  const { importAction: requestImport, saveSelection } = createAssetActions(() => scheduleLoad());

  const heroActions = h(
    'div',
    { class: 'universe-hero-actions' },
    btn('TGG World', () => openTggWorld(), { icon: '◉', variant: 'primary' }),
    btn('Auto Builder', () => window.open('./builder.html', 'tgg-auto-builder'), { icon: '✦' }),
    btn('Import', requestImport, { icon: '⇪' }),
    btn('Library', () => setMode('library'), { icon: '❒' }),
    btn('AI', () => setMode('ai'), { icon: '✧' }),
    btn('Save', () => {
      const result = saveLocal();
      toast(result.message, result.ok ? 'success' : 'error');
    }, { icon: '◉' }),
  );

  const hero = h(
    'section',
    { class: 'universe-hero' },
    h(
      'div',
      { class: 'universe-hero-copy' },
      h('span', { class: 'universe-eyebrow', text: 'TGG CREATIVE UNIVERSE // PRODUCTION HUB' }),
      h('h1', { text: app.project?.name || 'Your universe' }),
      h('p', {
        text: 'One live scene, one shared pipeline — model, scan, animate, direct and play.',
      }),
      h(
        'div',
        { class: 'universe-chips' },
        h('span', { class: 'universe-chip', text: 'LIVE SCENE' }),
        h('span', { class: 'universe-chip', text: 'AUTOSAVE + UNDO' }),
        h('span', { class: 'universe-chip', text: 'ON-DEVICE CAPTURE' }),
      ),
      heroActions,
    ),
    h(
      'div',
      { class: 'universe-seal', 'aria-hidden': 'true' },
      h('span', { text: 'TGG' }),
      h('small', { text: 'PHASE 1' }),
    ),
  );

  const studios = block(
    'Studios',
    'Move between departments without leaving the universe.',
    h('span', { class: 'universe-count', text: `${STUDIO_CARDS.length} connected workspaces` }),
    studioGrid,
  );

  const pipeline = block(
    'Shared asset pipeline',
    'Live scene assets and saved library assets in one production catalog.',
    h(
      'div',
      { class: 'universe-block-actions' },
      btn('Import', requestImport, { icon: '⇪' }),
      btn('Save selection', saveSelection, { icon: '＋' }),
      btn('Library', () => setMode('library'), { icon: '❒' }),
    ),
    h(
      'div',
      { class: 'universe-asset-body' },
      h(
        'div',
        { class: 'universe-asset-toolbar' },
        h('input', {
          type: 'search',
          class: 'input universe-search',
          placeholder: 'Search scene + library assets…',
          'aria-label': 'Search shared assets',
          oninput: debounce((event) => {
            query = event.target.value;
            loadAssets();
          }, 180),
        }),
        h(
          'select',
          {
            class: 'select',
            'aria-label': 'Filter shared assets',
            onchange: (event) => {
              kind = event.target.value;
              loadAssets();
            },
          },
          [
            ['', 'All assets'],
            ['character', 'Characters'],
            ['object', 'Objects'],
            ['scan', 'Scans'],
            ['clip', 'Clips'],
            ['film', 'Films'],
            ['hdri', 'HDRIs'],
            ['video', 'Renders'],
            ['game', 'Games'],
          ].map(([value, label]) => h('option', { value, text: label })),
        ),
        assetCount,
      ),
      assetNote,
      assetGrid,
    ),
  );

  const shell = h(
    'div',
    { class: 'universe-shell' },
    hero,
    studios,
    statsHost,
    pipeline,
  );
  container.appendChild(shell);

  function renderStudios(nextStats) {
    clear(studioGrid);
    STUDIO_CARDS.forEach((card) => {
      const meta = modeById.get(card.mode);
      studioGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            class: 'universe-studio',
            'data-studio': card.id,
            onclick: () => launchStudio(card),
          },
          h('span', { class: 'universe-studio-icon', text: card.icon || meta?.icon || '◇' }),
          h(
            'span',
            { class: 'universe-studio-copy' },
            h('small', { text: card.kicker }),
            h('strong', { text: card.title }),
            h('span', { class: 'muted tiny', text: card.description }),
          ),
          h('span', { class: 'universe-studio-badge', text: studioBadge(card, nextStats) }),
          h('span', { class: 'universe-studio-arrow', text: '→' }),
        ),
      );
    });
  }

  function renderAssets(result) {
    clear(assetGrid);
    assetCount.textContent = `${result.items.length} asset${result.items.length === 1 ? '' : 's'} · ${result.stats.project} live · ${result.stats.library} saved`;
    assetNote.textContent = result.libraryError
      ? `Library unavailable: ${result.libraryError}. Live scene assets are still available.`
      : 'Open a live asset to jump to its studio, or insert a saved asset into this universe.';
    if (!result.items.length) {
      assetGrid.appendChild(
        emptyState(
          'No assets match this view.',
          'Try another filter, or import a model and save a character, clip or film.',
        ),
      );
      return;
    }
    result.items.forEach((entry) => {
      assetGrid.appendChild(assetCard(entry, (asset) => openEntry(asset).then(() => scheduleLoad())));
    });
  }

  async function loadAssets() {
    const version = ++loadVersion;
    const result = await loadSharedAssets({ kind, query });
    if (disposed || version !== loadVersion || !container.isConnected) return;
    stats = result.stats;
    renderStats(statsHost, stats);
    renderStudios(stats);
    renderAssets(result);
  }

  const scheduleLoad = debounce(() => {
    if (!disposed) loadAssets();
  }, 140);

  const offs = [
    on('library:changed', scheduleLoad),
    on('project:changed', scheduleLoad),
    on('project:loaded', scheduleLoad),
    on('project:demo', scheduleLoad),
    on('history:changed', scheduleLoad),
  ];

  renderStudios(stats);
  loadAssets();

  activeCleanup = () => {
    disposed = true;
    offs.forEach((off) => off());
    container.innerHTML = '';
  };
  return activeCleanup;
}

export function unmountUniverseWorkspace() {
  if (!activeCleanup) return;
  activeCleanup();
  activeCleanup = null;
}

/**
 * Compact rail shown while Universe is the active mode. The full production
 * hub lives over the stage; this rail keeps project actions one tap away.
 */
export function buildUniversePanel(panel) {
  const stats = summarizeAssets(collectProjectAssets());
  const { importAction, saveSelection } = createAssetActions();

  panel.appendChild(
    section(
      'Production',
      [
        h('div', { class: 'stat-grid small' }, [
          h('div', { class: 'stat' }, h('span', { text: 'Objects' }), h('strong', { text: String(stats.objects) })),
          h('div', { class: 'stat' }, h('span', { text: 'Characters' }), h('strong', { text: String(stats.characters) })),
          h('div', { class: 'stat' }, h('span', { text: 'Clips' }), h('strong', { text: String(stats.clips) })),
          h('div', { class: 'stat' }, h('span', { text: 'Shots' }), h('strong', { text: String(stats.filmShots) })),
        ]),
        h('p', { class: 'muted tiny', text: 'The stage hub merges these live assets with the saved library. Choose a studio there, or use the actions below.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Shared pipeline',
      [
        h('div', { class: 'row gap wrap' }, [
          btn('Import assets', importAction, { icon: '⇪', variant: 'primary' }),
          btn('Save selection', saveSelection, { icon: '＋' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Open Library', () => setMode('library'), { icon: '❒' }),
          btn('AI director', () => setMode('ai'), { icon: '✧' }),
        ]),
        h('p', { class: 'muted tiny', text: 'Characters, objects, clips, films and renders share one catalog. Project assets stay editable; library assets are reusable across projects.' }),
      ],
      { open: true },
    ),
  );
}
