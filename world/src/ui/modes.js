/**
 * Mode workspaces. Each mode owns the right-hand tool rail and, for Film, the
 * storyboard footer. The 3D viewport is shared, so work always stays in one
 * universe.
 */
import * as THREE from 'three';
import {
  app,
  commit,
  emit,
  on,
  registerObject,
  saveAiPrefs,
  savePrefs,
  setMode,
  setSelection,
} from '../core/state.js';
import { view, frameObject, frameSelection, gpuTimerReport, setBloom, setCameraPreset, setPostFX, setDepthOfField, setColorGrade, applyLUT, clearLUT } from '../core/scene.js';
import { PRIMITIVE_DEFS, PROP_LIBRARY, addPrimitive, addProp } from '../create/primitives.js';
import {
  MODIFIERS,
  alignSelection,
  applyModifier,
  createEmptyGroup,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  mergeSelection,
  ungroupSelection,
} from '../create/modeler.js';
import { TERRAIN_PRESETS, addTerrain } from '../create/terrain.js';
import { LIGHT_LIBRARY, addLight } from '../create/lights.js';
import { SCENE_TEMPLATES, insertSceneTemplate } from '../create/templates.js';
import { COMPLEXITY_PRESETS, sceneComplexity, setComplexityPreset } from '../create/complexity.js';
import { sceneDrawReport } from '../create/draw-budget.js';
import {
  activateCamera,
  activeCameraConfig,
  addCamera,
  applyCameraLensPreset,
  CAMERA_LENS_PRESETS,
  captureCameraView,
  deleteCamera,
  frameOrthoCamera,
  listCameras,
  updateCamera,
} from '../core/cameras.js';
import { safeFrameSettings, setSafeFrame } from '../core/safe-frame.js';
import { MATERIAL_PRESETS, presetMaterial } from '../create/materials.js';
import { applyRenderProfile } from '../create/render-profiles.js';
import { brush, setBrush, setSculptActive } from '../create/sculpt.js';
import {
  ACCESSORY_STYLES,
  FABRIC_FINISHES,
  HAIR_STYLES,
  TOP_STYLES,
  addCharacter,
  anyCharacter,
  currentCharacter,
  randomCharacter,
  rebuildCharacter,
} from '../character/humanoid.js';
import { describeRig, validateRigDescriptor } from '../character/rig.js';
import { inspectCharacterFit } from '../character/fit.js';
import { rigOverlayVisible, toggleRigOverlay } from '../character/rig-visual.js';
import { IK_CHAINS, setPoleTarget, solveIKChain } from '../character/ik-controls.js';
import { RETARGET_PROFILES, applyRetargetProfile, renameRigBone } from '../character/retarget.js';
import { PROCEDURAL_CLIPS, addProceduralClip } from '../anim/clips.js';
import {
  addPoseKeys,
  addTransformKeys,
  createEmptyClip,
  duplicateClip,
  player,
  removeClip,
  seek,
  setActiveClip,
} from '../anim/timeline.js';
import { VFX_PRESETS, addVfx, updateVfx } from '../vfx/particles.js';
import { parseCubeLUT } from '../vfx/lut.js';
import { exportAlphaPass, exportRenderLayers } from '../vfx/render-layers.js';
import { createLightRigAsset } from '../vfx/effect-assets.js';
import { SHADER_PRESETS, applyShaderToSelection } from '../vfx/shaders.js';
import { openShaderEditor } from './shader-editor.js';
import {
  applyEnvironment,
  transitionEnvironment,
  currentEnvironment,
  environmentPresetList,
  setClouds,
  setEnvironmentLighting,
  setTimeOfDay,
  setWaterOptions,
  setWeatherOption,
} from '../vfx/environment.js';
import {
  addShot,
  applyCinematicTemplate,
  captureCameraInto,
  captureShotVersion,
  deleteShot,
  duplicateShot,
  ensureFilm,
  filmDuration,
  generateStoryboard,
  moveShot,
  restoreShotVersion,
  setFilm,
  updateShot,
} from '../film/storyboard.js';
import { CINEMATIC_TEMPLATES } from '../film/templates.js';
import { buildFilmManifest } from '../film/manifest.js';
import { openCaptionCreditsStudio } from './caption-credits-ui.js';
import { previewShot, previewShotTransition, scrubFilm, startFilm, stopFilm } from '../film/director.js';
import { recordFilm, recordShot, recorderSupported, saveRecording } from '../film/recorder.js';
import { buildGameGLB, exportGameHTML } from '../game/exporter.js';
import { formatGameBudget, gameExportGate } from '../game/export-budget.js';
import { game, pauseGame, restoreCheckpoint, resumeGame, saveCheckpoint, spawnPickupRing, startGame, stopGame, tagSelectionAsMovingPlatform, tagSelectionAsPickup } from '../game/runtime.js';
import { COLLECTIBLE_TYPES } from '../game/collectible-types.js';
import { PICKUP_RADIUS_DEFAULT, PICKUP_RADIUS_MAX, PICKUP_RADIUS_MIN, pickupRadius } from '../game/pickup-config.js';
import { normaliseGameSettings } from '../game/game-settings.js';
import { bestScore } from '../game/score-record.js';
import {
  SPAWN_POINTS_MAX,
  activeSpawnIndex,
  activeSpawnPoint,
  configuredSpawn,
  normaliseSpawn,
  normaliseSpawnPoints,
  spawnLabel,
} from '../game/spawn-config.js';
import { detachSpawnMarker, syncSpawnMarker } from '../game/spawn-marker.js';
import {
  applyAsset,
  deleteAsset,
  exportLibraryJSON,
  duplicateAsset,
  importLibraryPackJSON,
  listAssets,
  saveAsset,
  saveCharacterAsset,
  saveClipAsset,
  saveFilmAsset,
  saveSelectionAsAsset,
  saveVideoAsset,
  updateAssetMetadata,
} from '../assets/library.js';
import { newProject, serializeWorld } from '../core/project.js';
import { collectProjectAssets } from '../assets/pipeline.js';
import { formatValidation, validateObject3D } from '../assets/validate.js';
import { exportCharacterGLB, exportGLB, formatExportReport, importFiles } from '../assets/io.js';
import { appContextSummary } from '../ai/context.js';
import { planScene } from '../ai/planner.js';
import { runOps } from '../ai/ops.js';
import { providerReady, providerStatus } from '../ai/providers.js';
import {
  addReflectionProbe,
  applyNearestReflectionProbes,
  applyReflectionProbe,
  captureReflectionProbe,
  clearProbeAssignments,
  listReflectionProbes,
  reflectionProbeReport,
  removeReflectionProbe,
} from '../vfx/reflection-probes.js';
import { applyHdriAsset, exportEnvironmentHdri, importHdriFile } from '../vfx/hdri.js';
import { downloadBlob } from '../scan/capture.js';
import { sanitizeFilename } from '../core/files.js';
import { toast } from './toast.js';
import {
  btn,
  chip,
  clear,
  colorField,
  debounce,
  emptyState,
  h,
  iconBtn,
  openFilePicker,
  section,
  segmented,
  selectField,
  slider,
  textField,
  toggle,
} from './dom.js';
import { ui } from './state.js';
import { openMocapStudio, openScanStudio } from './studios.js';
import { openSettings } from './settings.js';
import { renderFilmStrip, renderTimeline } from './panels.js';
import { buildUniversePanel } from './universe.js';

export const MODES = [
  { id: 'universe', label: 'Universe', icon: '⌂', hint: 'Production hub, studios and shared assets' },
  { id: 'create', label: 'Create', icon: '◈', hint: 'Model, sculpt, material, export' },
  { id: 'character', label: 'Character', icon: '☺', hint: 'Design, rig, face, wardrobe' },
  { id: 'scan', label: 'Scan', icon: '◎', hint: 'Face, body, object, environment' },
  { id: 'animate', label: 'Animate', icon: '▶', hint: 'Clips, keyframes, mocap' },
  { id: 'vfx', label: 'VFX', icon: '✦', hint: 'Particles, shaders, light' },
  { id: 'film', label: 'Film', icon: '▤', hint: 'Storyboard, direct, record' },
  { id: 'game', label: 'Game', icon: '⬢', hint: 'Play, collect, export' },
  { id: 'library', label: 'Library', icon: '❒', hint: 'Reusable assets' },
  { id: 'ai', label: 'AI', icon: '✧', hint: 'Prompt the director' },
];

const MODE_MAP = Object.fromEntries(MODES.map((m) => [m.id, m]));
let sculptActive = brush.active;
let activeCleanup = null;

export function mountModePanel(container, mode) {
  if (!container) return;
  if (activeCleanup) {
    try {
      activeCleanup();
    } catch (err) {
      console.warn('[TGG] mode cleanup failed', err);
    }
    activeCleanup = null;
  }
  container.innerHTML = '';
  container.classList.add('mode-panel');
  const meta = MODE_MAP[mode] || MODES[0];
  container.appendChild(
    h(
      'div',
      { class: 'mode-head' },
      h('span', { class: 'mode-head-icon', text: meta.icon }),
      h('div', {}, h('h2', { text: meta.label }), h('p', { text: meta.hint })),
    ),
  );
  const body = h('div', { class: 'mode-body' });
  container.appendChild(body);
  let cleanup;
  switch (mode) {
    case 'universe':
      cleanup = buildUniversePanel(body);
      break;
    case 'character':
      cleanup = buildCharacterPanel(body, container);
      break;
    case 'scan':
      cleanup = buildScanPanel(body);
      break;
    case 'animate':
      cleanup = buildAnimatePanel(body);
      break;
    case 'vfx':
      cleanup = buildVfxPanel(body);
      break;
    case 'film':
      cleanup = buildFilmPanel(body);
      break;
    case 'game':
      cleanup = buildGamePanel(body);
      break;
    case 'library':
      cleanup = buildLibraryPanel(body);
      break;
    case 'ai':
      cleanup = buildAiPanel(body, container);
      break;
    default:
      cleanup = buildCreatePanel(body);
  }
  if (typeof cleanup === 'function') activeCleanup = cleanup;
  return cleanup;
}

export function mountFooter(container, mode) {
  container.innerHTML = '';
  container.classList.remove('filmstrip', 'timeline-flex', 'timeline');
  if (mode === 'film') {
    container.classList.add('filmstrip');
    renderFilmStrip(container);
  } else {
    container.classList.add('timeline-flex');
    renderTimeline(container);
  }
}

/* ------------------------------------------------------------------ *
 * Create
 * ------------------------------------------------------------------ */

function buildCreatePanel(panel) {
  const primitiveGrid = h(
    'div',
    { class: 'preset-grid four' },
    Object.entries(PRIMITIVE_DEFS).slice(0, 12).map(([kind, def]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'preset-btn',
          title: `Add ${def.label}`,
          onclick: () => addPrimitive(kind, {}),
        },
        h('span', { class: 'preset-icon', text: def.icon }),
        h('span', { text: def.label }),
      ),
    ),
  );
  panel.appendChild(
    section('Primitives', [primitiveGrid], { open: true }),
  );

  const propGrid = h(
    'div',
    { class: 'preset-grid props' },
    PROP_LIBRARY.map((prop) =>
      h(
        'button',
        {
          type: 'button',
          class: 'prop-btn',
          onclick: () => addProp(prop.id, {}),
        },
        h('span', { class: `prop-dot ${prop.id}` }),
        h('span', { text: prop.label }),
      ),
    ),
  );
  panel.appendChild(section('Props & set dressing', [propGrid], { open: true }));

  const templateGrid = h(
    'div',
    { class: 'preset-grid' },
    SCENE_TEMPLATES.map((template) =>
      h(
        'button',
        {
          type: 'button',
          class: 'prop-btn',
          title: template.hint,
          onclick: () => {
            const group = insertSceneTemplate(template.id);
            toast(`${group.name} inserted · ${group.children.length} objects.`, 'success', 2600);
          },
        },
        h('span', { text: '▥' }),
        h('span', { text: template.label }),
      ),
    ),
  );
  panel.appendChild(
    section(
      'Scene builder',
      [
        h('p', { class: 'muted tiny', text: 'Groups, collections and reusable starter assemblies. Parent objects in Inspector → Parent.' }),
        h('div', { class: 'row gap wrap' }, [
          btn('Group selection', () => {
            const result = groupSelection();
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '▤' }),
          btn('New collection', () => {
            const group = createEmptyGroup();
            toast(`Created ${group.name}.`, 'success');
          }, { icon: '▥' }),
          btn('Ungroup', () => {
            const result = ungroupSelection();
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '⇱' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          ...['x', 'y', 'z'].map((axis) => btn(`Align ${axis.toUpperCase()}`, () => {
            const result = alignSelection(axis, 'center');
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '↔' })),
        ]),
        h('div', { class: 'asset-studio-subhead' }, h('span', { text: 'STARTER TEMPLATES' }), h('span', { class: 'muted tiny', text: 'real props + terrain' })),
        templateGrid,
      ],
      { open: false },
    ),
  );

  const terrainPreset = h(
    'select',
    { class: 'select', 'aria-label': 'Terrain preset' },
    Object.entries(TERRAIN_PRESETS).map(([id, preset]) => h('option', { value: id, text: preset.label })),
  );
  const terrainSegments = h('input', { class: 'input', type: 'range', min: '16', max: '128', step: '8', value: '64' });
  const terrainSize = h('input', { class: 'input', type: 'range', min: '8', max: '64', step: '2', value: '24' });
  panel.appendChild(
    section(
      'Terrain & landscape',
      [
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Landscape preset' }), terrainPreset),
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Resolution · 64 segments' }), terrainSegments),
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Size · 24 m' }), terrainSize),
        btn('Add editable terrain', () => {
          const terrain = addTerrain({
            preset: terrainPreset.value,
            segments: Number(terrainSegments.value),
            size: Number(terrainSize.value),
          });
          toast(`Added ${terrain.name}. Sculpt and layers are in the Inspector.`, 'success', 3200);
        }, { icon: '◒', variant: 'primary' }),
        h('p', { class: 'muted tiny', text: 'Terrain is a real heightfield mesh. Select it to sculpt, blend layers, regenerate or reduce resolution.' }),
      ],
      { open: false },
    ),
  );
  terrainSegments.addEventListener('input', () => {
    terrainSegments.closest('label')?.querySelector('.field-label')?.replaceChildren(document.createTextNode(`Resolution · ${terrainSegments.value} segments`));
  });
  terrainSize.addEventListener('input', () => {
    terrainSize.closest('label')?.querySelector('.field-label')?.replaceChildren(document.createTextNode(`Size · ${terrainSize.value} m`));
  });

  panel.appendChild(
    section(
      'Lights',
      [
        h(
          'div',
          { class: 'preset-grid' },
          LIGHT_LIBRARY.map((light) =>
            h(
              'button',
              { type: 'button', class: 'prop-btn', title: `Add ${light.label} light`, onclick: () => {
                const created = addLight(light.id);
                toast(`${created.name} added. Adjust it in the Inspector.`, 'success');
              } },
              h('span', { text: light.icon }),
              h('span', { text: light.label }),
            ),
          ),
        ),
        btn('Save lights as rig', async () => {
          const lights = [];
          view.world.traverse((object) => {
            if (object.isLight && object.userData?.light) lights.push(object);
          });
          if (!lights.length) {
            toast('Add a user light first — the environment rig is saved with the environment preset.', 'error', 4200);
            return;
          }
          const rig = createLightRigAsset(lights, { name: `${lights.length}-light rig` });
          const saved = await saveAsset({ kind: 'light-rig', name: rig.payload.name, payload: rig.payload });
          toast(`Saved “${saved.name}” — insert it from the Library workspace.`, 'success', 4200);
        }, { icon: '❒' }),
        h('p', { class: 'muted tiny', text: 'User lights are separate from the environment key/fill/rim rig. Shadow quality is per light and follows the render profile. Saving a rig stores every user light in the scene.' }),
      ],
      { open: false },
    ),
  );

  const cameraListHost = h('div', { class: 'camera-list' });
  const cameraSettingsHost = h('div', { class: 'camera-settings' });
  const refreshCameras = () => {
    clear(cameraListHost);
    const cameras = listCameras();
    const activeId = app.project?.activeCameraId;
    cameras.forEach((camera) => {
      cameraListHost.appendChild(
        h(
          'div',
          { class: `camera-row ${camera.id === activeId ? 'active' : ''}` },
          h('button', { type: 'button', class: 'camera-name', onclick: () => {
            activateCamera(camera.id);
            refreshCameras();
          } },
          h('span', { text: camera.type === 'orthographic' ? '▣' : '◈' }),
          h('span', { text: camera.name }),
          h('small', { text: camera.type === 'orthographic' ? 'ortho' : `${camera.focalLength || Math.round(camera.fov)}mm` }),
          ),
        ),
      );
    });
    clear(cameraSettingsHost);
    const active = activeCameraConfig();
    if (!active) return;
    cameraSettingsHost.append(
      textField({
        label: 'Camera name',
        value: active.name,
        onChange: (value) => {
          updateCamera(active.id, { name: value });
          refreshCameras();
        },
      }),
      h('div', { class: 'row gap wrap' }, [
        h('button', {
          type: 'button',
          class: `profile-btn ${active.type === 'perspective' ? 'active' : ''}`,
          onclick: () => { updateCamera(active.id, { type: 'perspective' }); refreshCameras(); },
        }, h('strong', { text: 'Perspective' })),
        h('button', {
          type: 'button',
          class: `profile-btn ${active.type === 'orthographic' ? 'active' : ''}`,
          onclick: () => { updateCamera(active.id, { type: 'orthographic' }); refreshCameras(); },
        }, h('strong', { text: 'Orthographic' })),
      ]),
      slider({
        label: 'Focal length',
        min: 18,
        max: 135,
        step: 1,
        value: active.focalLength || 50,
        format: (v) => `${Math.round(v)} mm`,
        onInput: (v) => {
          if (active.type === 'perspective') updateCamera(active.id, { focalLength: v }, { apply: false });
        },
        onChange: (v) => {
          if (active.type === 'perspective') {
            updateCamera(active.id, { focalLength: v });
            refreshCameras();
          }
        },
      }),
      active.type === 'orthographic'
        ? slider({
            label: 'Ortho size',
            min: 0.5,
            max: 40,
            step: 0.5,
            value: active.orthoSize || 6,
            format: (v) => `${Number(v).toFixed(1)} m`,
            onChange: (v) => { updateCamera(active.id, { orthoSize: v }); refreshCameras(); },
          })
        : '',
      active.type !== 'orthographic'
        ? h('div', { class: 'row gap wrap lens-presets' }, CAMERA_LENS_PRESETS.map((preset) => btn(
            `${preset.focalLength} mm`,
            () => {
              const result = applyCameraLensPreset(active.id, preset.id);
              toast(result.message, result.ok ? 'success' : 'error', 2200);
              refreshCameras();
            },
            { variant: (active.focalLength || 50) === preset.focalLength ? 'primary' : 'ghost' },
          )))
        : btn('Fit selection', () => {
            const result = frameOrthoCamera(active.id);
            toast(result.message, result.ok ? 'success' : 'error', 3200);
            refreshCameras();
          }, { icon: '⤢' }),
      toggle({
        label: 'Safe-frame guides',
        checked: safeFrameSettings().enabled,
        onChange: (value) => {
          const result = setSafeFrame({ enabled: value });
          if (!result.ok) toast(result.errors?.[0] || 'Safe frames failed.', 'error', 3200);
        },
      }),
      h('div', { class: 'row gap wrap' }, [
        btn('Add from view', () => {
          const result = addCamera();
          toast(result.message, 'success');
          refreshCameras();
        }, { icon: '＋' }),
        btn('Update this view', () => {
          const result = captureCameraView(active.id);
          toast(result.message, result.ok ? 'success' : 'error');
          refreshCameras();
        }, { icon: '◉' }),
        btn('Delete', () => {
          const result = deleteCamera(active.id);
          toast(result.message, result.ok ? 'success' : 'error');
          refreshCameras();
        }, { icon: '⌫', variant: 'danger' }),
      ]),
      h('p', { class: 'muted tiny', text: 'Cameras are saved with the project. Lens presets and the manual slider use a 36 mm full-frame horizontal field of view. “Fit selection” frames the selection with an orthographic camera inside the title-safe area; depth-of-field rendering is not implemented.' }),
    );
  };
  refreshCameras();
  panel.appendChild(
    section('Cameras', [cameraListHost, cameraSettingsHost], { open: false }),
  );

  const env = currentEnvironment();
  const worldHost = h('div', { class: 'world-controls' });
  const weatherSelect = h(
    'select',
    { class: 'select', 'aria-label': 'Weather' },
    [['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow']].map(([value, label]) =>
      h('option', { value, selected: (env.weather?.type || 'clear') === value, text: label }),
    ),
  );
  worldHost.append(
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Weather' }), weatherSelect),
    slider({
      label: 'Time of day',
      min: 0,
      max: 24,
      step: 0.5,
      value: env.timeOfDay ?? 12,
      format: (v) => `${String(Math.floor(v)).padStart(2, '0')}:${v % 1 ? '30' : '00'}`,
      onInput: (v) => setTimeOfDay(v, { silent: true }),
      onChange: (v) => {
        setTimeOfDay(v);
        commit('Time of day');
      },
    }),
    slider({
      label: 'Cloud cover',
      min: 0,
      max: 1,
      step: 0.01,
      value: env.clouds ?? 0.12,
      format: (v) => `${Math.round(v * 100)}%`,
      onInput: (v) => setClouds(v, { silent: true }),
      onChange: (v) => {
        setClouds(v);
        commit('Cloud cover');
      },
    }),
    slider({
      label: 'Rain / snow strength',
      min: 0.1,
      max: 1,
      step: 0.05,
      value: env.weather?.intensity ?? 0.6,
      onChange: (v) => {
        setWeatherOption(weatherSelect.value, v);
        commit('Weather');
      },
    }),
    toggle({
      label: 'Water surface',
      checked: !!env.water?.enabled,
      onChange: (v) => {
        setWaterOptions({ enabled: v });
        commit('Water surface');
      },
    }),
    colorField({
      label: 'Water colour',
      value: env.water?.color || '#0e4b58',
      onChange: (v) => {
        setWaterOptions({ color: v });
        commit('Water colour');
      },
    }),
    slider({
      label: 'Environment light',
      min: 0,
      max: 2,
      step: 0.05,
      value: env.environmentIntensity ?? 1,
      onChange: (v) => {
        setEnvironmentLighting(v);
        commit('Environment lighting');
      },
    }),
    h('p', { class: 'muted tiny', text: 'Time of day moves the real sun/hemisphere lights. Weather particles are viewport-only and follow the camera. Water is a reflective surface foundation, not a fluid simulation.' }),
  );
  weatherSelect.addEventListener('change', () => {
    setWeatherOption(weatherSelect.value, Number(env.weather?.intensity) || 0.6);
    commit('Weather');
  });
  panel.appendChild(
    section('World · sky, weather, water', [worldHost], { open: false }),
  );

  const complexityHost = h('div', { class: 'complexity-panel' });
  const drawLine = h('p', { class: 'muted tiny budget-line', text: 'Draw calls: —' });
  const gpuLine = h('p', { class: 'muted tiny budget-line', text: 'GPU frame: —' });
  const complexityPreset = h(
    'select',
    { class: 'select', 'aria-label': 'Scene complexity preset' },
    [['auto', 'Auto (render profile)'], ...Object.entries(COMPLEXITY_PRESETS).map(([id, entry]) => [id, entry.label])].map(([value, label]) =>
      h('option', { value, selected: value === (app.settings.complexityPreset || 'auto'), text: label }),
    ),
  );
  complexityPreset.addEventListener('change', () => {
    const resolved = setComplexityPreset(complexityPreset.value);
    refreshComplexity();
    toast(`Complexity preset: ${resolved.label}.`, 'success', 1800);
  });
  const refreshBudget = () => {
    const draws = sceneDrawReport();
    drawLine.className = `muted tiny budget-line ${draws.level}`;
    drawLine.textContent = draws.supported
      ? `Draw calls: ${draws.calls} / ${draws.budget} (${Math.round(draws.ratio * 100)}%) · avg ${draws.average} · peak ${draws.peak}${draws.warning ? ` · ${draws.warning}` : ''}`
      : 'Draw calls: waiting for the renderer.';
    const gpu = gpuTimerReport();
    gpuLine.textContent = gpu.supported
      ? `GPU frame: ${gpu.lastMs} ms · avg ${gpu.averageMs} ms · peak ${gpu.peakMs} ms`
      : `GPU frame: unavailable (${gpu.reason || 'no timer extension'})`;
  };
  on('viewport:stats', refreshBudget);
  refreshBudget();
  const refreshComplexity = () => {
    const complexity = sceneComplexity();
    clear(complexityHost);
    complexityHost.className = `complexity-panel ${complexity.level}`;
    complexityHost.append(
      h('div', { class: 'stat-grid small' }, [
        h('div', { class: 'stat' }, h('span', { text: 'Triangles' }), h('strong', { text: complexity.triangles.toLocaleString() })),
        h('div', { class: 'stat' }, h('span', { text: 'Meshes' }), h('strong', { text: String(complexity.meshes) })),
        h('div', { class: 'stat' }, h('span', { text: 'Lights' }), h('strong', { text: String(complexity.lights) })),
        h('div', { class: 'stat' }, h('span', { text: 'Textures' }), h('strong', { text: String(complexity.textures) })),
      ]),
      h('p', {
        class: 'muted tiny',
        text: `Preset: ${complexity.presetLabel} · ${complexity.profile} profile · worst budget ${Math.round(complexity.ratio * 100)}% used`,
      }),
      h(
        'div',
        { class: 'complexity-metrics' },
        // Draw calls are shown once, on the live meter above, which carries the
        // same profile budget plus the rolling average and peak.
        Object.entries(complexity.metrics).filter(([key]) => key !== 'drawCalls').map(([, metric]) =>
          h('p', {
            class: `muted tiny budget-line ${metric.level}`,
            text: `${metric.label}: ${metric.value.toLocaleString()} / ${metric.limit.toLocaleString()} (${Math.round(metric.ratio * 100)}%)`,
          }),
        ),
      ),
      ...complexity.warnings.map((warning) => h('p', { class: 'warning-text', text: warning })),
    );
  };
  refreshComplexity();
  // A profile change moves the draw-call ceiling, so the complexity readout
  // must not keep grading against the previous profile's budget.
  on('render:profile', () => {
    refreshComplexity();
    refreshBudget();
  });
  panel.appendChild(
    section('Performance & complexity', [
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Scene complexity preset' }), complexityPreset),
      complexityHost,
      drawLine,
      gpuLine,
      h('div', { class: 'row gap wrap' }, [
        btn('Refresh', refreshComplexity, { icon: '↻' }),
        btn('Mobile reduce terrain', () => {
          const terrain = app.selection.find((object) => object.userData?.terrain);
          if (!terrain) {
            toast('Select a terrain first.', 'info');
            return;
          }
          import('../create/terrain.js').then(({ optimizeTerrainForMobile }) => {
            const result = optimizeTerrainForMobile(terrain);
            if (result.ok) commit('Optimize terrain');
            refreshComplexity();
            toast(result.message, result.ok ? 'success' : 'error');
          });
        }, { icon: '▤' }),
      ]),
      toggle({
        label: 'Adaptive pixel ratio',
        checked: app.settings.adaptivePixelRatio !== false,
        hint: 'Lowers resolution on slow frames and restores it when they recover.',
        onChange: (value) => {
          app.settings.adaptivePixelRatio = value;
          savePrefs();
          toast(value ? 'Adaptive resolution on.' : 'Adaptive resolution off.', 'info', 1800);
        },
      }),
    ], { open: false }),
  );

  const catalogHost = h('div', { class: 'asset-catalog-strip' });
  const validationHost = h(
    'div',
    { class: 'asset-validation', text: 'Select an object, or validate/export the whole scene.' },
  );
  const profileHost = h('div', { class: 'profile-grid' });

  const refreshCatalog = () => {
    const entries = collectProjectAssets();
    const objectCount = entries.filter((entry) => entry.kind === 'object').length;
    const clipCount = entries.filter((entry) => entry.kind === 'clip').length;
    clear(catalogHost);
    catalogHost.append(
      h('span', { class: 'catalog-chip', text: `${objectCount} live object${objectCount === 1 ? '' : 's'}` }),
      h('span', { class: 'catalog-chip', text: `${clipCount} clip${clipCount === 1 ? '' : 's'}` }),
      h('span', { class: 'catalog-chip', text: `${app.characters.size} cast` }),
      btn('Shared catalog', () => setMode('library'), { icon: '❒' }),
    );
  };

  const renderProfiles = () => {
    clear(profileHost);
    const active = app.settings.renderProfile || 'auto';
    [
      ['auto', 'Auto'],
      ['desktop', 'High'],
      ['balanced', 'Balanced'],
      ['mobile', 'Mobile'],
      ['cinematic', 'Cinematic'],
      ['battery', 'Battery'],
    ].forEach(([id, label]) => {
      profileHost.appendChild(
        h('button', {
          type: 'button',
          class: `profile-btn ${active === id ? 'active' : ''}`,
          dataset: { profile: id },
          onclick: () => {
            const profile = applyRenderProfile(id);
            renderProfiles();
            toast(`${profile.label} rendering profile active.`, 'success', 2200);
          },
        }, h('strong', { text: label }), h('small', { text: { auto: 'device', desktop: '2×', balanced: '1.5×', mobile: 'fast', cinematic: '2.39:1', battery: '0.75× · 30 fps' }[id] || '' })),
      );
    });
  };

  const runValidation = () => {
    const target = app.selection[0] || view.world;
    const report = validateObject3D(target);
    validationHost.className = `asset-validation ${report.ok ? 'ok' : 'error'}`;
    validationHost.textContent = formatValidation(report);
    toast(
      report.ok ? `Asset valid · ${formatValidation(report)}` : `Validation failed: ${report.errors[0]}`,
      report.ok ? 'success' : 'error',
      5200,
    );
    return report;
  };

  const exportSelection = async () => {
    const target = app.selection[0] || view.world;
    const selectedName = app.selection[0]?.name || 'tgg-scene';
    const filename = `${String(selectedName).replace(/\s+/g, '-').toLowerCase() || 'tgg-scene'}.glb`;
    const result = await exportGLB({ objects: target, filename });
    if (!result.ok) {
      validationHost.className = 'asset-validation error';
      validationHost.textContent = result.message || 'The GLB could not be exported.';
      toast(result.message || 'The GLB could not be exported.', 'error', 5200);
      return result;
    }
    const warnings = result.warnings || [];
    validationHost.className = `asset-validation ${warnings.length ? 'warn' : 'ok'}`;
    validationHost.textContent = `Exported ${filename} · ${formatExportReport(result)}`;
    toast(
      warnings.length ? `Exported ${filename} with an export report. ${warnings.join(' ')}` : `Exported ${filename} · ${formatValidation(result.validation)}`,
      warnings.length ? 'info' : 'success',
      warnings.length ? 9000 : 4600,
    );
    return result;
  };

  const saveSelection = async () => {
    const selected = app.selection[0];
    if (!selected) {
      toast('Select an object first.', 'info');
      return;
    }
    const res = await saveSelectionAsAsset(selected.userData?.characterInstance ? 'character' : 'object');
    toast(res.message, res.ok ? 'success' : 'error');
    refreshCatalog();
  };

  renderProfiles();
  refreshCatalog();

  panel.appendChild(
    section(
      '3D Asset Studio',
      [
        catalogHost,
        h(
          'div',
          { class: 'row gap wrap' },
          btn('Import GLB / glTF / OBJ', () => openFilePicker({
            accept: '.glb,.gltf,.obj,.json',
            multiple: true,
            onFiles: async (files) => {
              const results = await importFiles(files);
              results.forEach((result) => toast(result, 'info', 4800));
              refreshCatalog();
            },
          }), { icon: '⇪', variant: 'primary' }),
          btn('Validate', runValidation, { icon: '✓' }),
          btn('Export GLB', exportSelection, { icon: '⇩' }),
          btn('Save to library', saveSelection, { icon: '❒' }),
        ),
        validationHost,
        h('div', { class: 'asset-studio-subhead' }, h('span', { text: 'SCENE COMPOSITION' }), h('span', { class: 'muted tiny', text: 'camera · stage · profile' })),
        h('div', { class: 'row gap wrap' }, [
          btn('Perspective', () => setCameraPreset('perspective'), { icon: '◈' }),
          btn('Front', () => setCameraPreset('front'), { icon: '▭' }),
          btn('Top', () => setCameraPreset('top'), { icon: '▱' }),
          btn('Frame selection', () => frameSelection(), { icon: '⤢' }),
        ]),
        h('div', { class: 'field' },
          h('span', { class: 'field-label', text: 'Stage / environment' }),
          h('select', {
            class: 'select',
            'aria-label': 'Stage environment',
            onchange: (event) => {
              const label = environmentPresetList().find((preset) => preset.id === event.target.value)?.label || event.target.value;
              transitionEnvironment({ preset: event.target.value });
              commit(`Environment: ${label}`);
              toast(`${label} stage applied.`, 'success');
            },
          }, environmentPresetList().map((preset) =>
            h('option', { value: preset.id, selected: app.project?.env?.preset === preset.id, text: preset.label }),
          )),
        ),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Render profile' }), profileHost),
        h('p', { class: 'muted tiny', text: 'GLB/glTF imports are validated before entering the scene. PBR maps are editable in Inspector → Material → Textures.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Model',
      [
        h(
          'div',
          { class: 'mod-grid' },
          MODIFIERS.map((mod) =>
            h('button', {
              type: 'button',
              class: 'mod-btn',
              title: mod.hint,
              onclick: () => {
                const result = applyModifier(mod.id);
                toast(result.message, result.ok ? 'success' : 'error');
              },
            }, h('span', { text: mod.label }), h('small', { text: mod.hint })),
          ),
        ),
        h(
          'div',
          { class: 'row gap wrap' },
          btn('Duplicate', () => duplicateSelection(), { icon: '⧉' }),
          btn('Merge selected', () => {
            const result = mergeSelection();
            toast(result.message, result.ok ? 'success' : 'error');
          }, { icon: '⧢' }),
          btn('Delete', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
        ),
      ],
      { open: false },
    ),
  );

  const sculptToggle = btn(sculptActive ? 'Sculpt mode on' : 'Enter sculpt mode', () => {
    sculptActive = !sculptActive;
    setSculptActive(sculptActive);
    sculptToggle.querySelector('span:last-child').textContent = sculptActive ? 'Sculpt mode on' : 'Enter sculpt mode';
    sculptToggle.classList.toggle('primary', sculptActive);
    toast(
      sculptActive ? 'Sculpt brush active — drag on the selected mesh.' : 'Sculpt brush off.',
      'info',
      2600,
    );
  }, { icon: '✎', variant: sculptActive ? 'primary' : 'ghost' });

  const sculptModes = segmented(
    [
      { id: 'inflate', label: 'Inflate' },
      { id: 'deflate', label: 'Deflate' },
      { id: 'flatten', label: 'Flatten' },
      { id: 'pinch', label: 'Pinch' },
      { id: 'noise', label: 'Noise' },
    ],
    brush.mode,
    (id) => {
      setBrush({ mode: id });
      toast(`Brush: ${id}`, 'info', 1200);
    },
  );

  panel.appendChild(
    section(
      'Sculpt',
      [
        sculptToggle,
        sculptModes,
        slider({
          label: 'Brush size',
          min: 0.04,
          max: 0.9,
          step: 0.01,
          value: brush.size,
          onChange: (v) => setBrush({ size: v }),
        }),
        slider({
          label: 'Strength',
          min: 0.05,
          max: 1,
          step: 0.01,
          value: brush.strength,
          onChange: (v) => setBrush({ strength: v }),
        }),
        toggle({
          label: 'Mirror X',
          checked: brush.symmetry,
          onChange: (v) => setBrush({ symmetry: v }),
        }),
        h('p', { class: 'muted tiny', text: 'Select any static mesh. Sculpt edits vertices and bakes to serializable geometry.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Materials',
      [
        h(
          'div',
          { class: 'swatch-grid' },
          Object.entries(MATERIAL_PRESETS).map(([id, preset]) =>
            h('button', {
              type: 'button',
              class: 'swatch-btn',
              title: preset.label,
              style: { '--swatch': preset.color, '--swatch-emissive': preset.emissive || preset.color },
              onclick: () => applyPresetToSelection(id),
            }, h('span')),
          ),
        ),
        h('div', { class: 'row gap wrap' }, [
          btn('Apply random palette', () => {
            const ids = Object.keys(MATERIAL_PRESETS);
            applyPresetToSelection(ids[Math.floor(Math.random() * ids.length)]);
          }, { icon: '⚄' }),
          btn('Inspect material', () => {
            if (!app.selection.length) toast('Select a mesh first.', 'info');
            else document.querySelector('#inspector')?.scrollIntoView({ behavior: 'smooth' });
          }, { icon: '↧' }),
        ]),
        h('p', { class: 'muted tiny', text: 'Per-material controls live in the inspector below.' }),
      ],
      { open: false },
    ),
  );

  return on('project:changed', refreshCatalog);
}

function applyPresetToSelection(presetId) {
  if (!app.selection.length) {
    toast('Select a mesh first.', 'info');
    return;
  }
  let count = 0;
  app.selection.forEach((obj) => {
    obj.traverse?.((child) => {
      if (!child.isMesh || child.isSkinnedMesh) return;
      child.material = presetMaterial(presetId);
      count += 1;
    });
  });
  if (count) {
    commit(`Material: ${MATERIAL_PRESETS[presetId]?.label || presetId}`);
    toast(`Applied ${MATERIAL_PRESETS[presetId]?.label || presetId} to ${count} mesh${count === 1 ? '' : 'es'}.`, 'success');
  } else {
    toast('Skinned characters keep their wardrobe materials.', 'info');
  }
}

/* ------------------------------------------------------------------ *
 * Character
 * ------------------------------------------------------------------ */

function buildCharacterPanel(panel, container) {
  let char = currentCharacter() || anyCharacter();
  if (!char) {
    panel.appendChild(
      h(
        'div',
        { class: 'char-intro' },
        h('div', { class: 'char-intro-art' }, h('span', { text: '☺' })),
        h('h3', { text: 'Cast your first character' }),
        h('p', { class: 'muted', text: 'A full procedural humanoid with a 19-bone rig, morphable face and wardrobe — generated locally in under a second.' }),
        h('div', { class: 'row gap wrap' }, [
          btn('New character', () => {
            addCharacter({});
            toast('Character cast.', 'success');
          }, { icon: '＋', variant: 'primary' }),
          btn('Surprise me', () => {
            addCharacter(randomCharacter());
            toast('Randomized character cast.', 'success');
          }, { icon: '⚄' }),
        ]),
      ),
    );
    return;
  }

  const refreshPanel = debounce(() => {
    if (container?.isConnected) mountModePanel(container, 'character');
  }, 60);

  const update = (patch, label = 'Character updated') => {
    try {
      const next = rebuildCharacter(char, patch, { silent: true });
      char = next;
      commit(label);
      return next;
    } catch (err) {
      toast(`Character update failed: ${err.message}`, 'error', 5000);
      return char;
    }
  };

  const setColor = (key, value) => {
    char.params[key] = value;
    const materials = char.mesh.material;
    const map = { skin: 0, top: 1, pants: 2, shoes: 3, hair: 4 };
    if (map[key] != null && Array.isArray(materials) && materials[map[key]]) materials[map[key]].color.set(value);
    char.parts.hair?.traverse?.((o) => {
      if (o.isMesh && key === 'hair') o.material.color.set(value);
    });
  };

  const body = h('div');
  panel.appendChild(body);

  body.appendChild(
    h(
      'div',
      { class: 'char-studio-head' },
      h('div', { class: 'char-avatar' }, h('span', { text: char.params.name.charAt(0).toUpperCase() })),
      h('div', {}, h('strong', { text: char.params.name }), h('span', { class: 'muted tiny', text: `${char.params.height.toFixed(2)}m · ${char.boneList.length} bones · ${char.params.hairStyle}` })),
      iconBtn('⚄', 'Randomize this character', () => {
        const random = randomCharacter();
        update({
          height: random.height,
          build: random.build,
          shoulders: random.shoulders,
          hips: random.hips,
          headSize: random.headSize,
          armLength: random.armLength,
          legLength: random.legLength,
          skin: random.skin,
          top: random.top,
          pants: random.pants,
          shoes: random.shoes,
          hair: random.hair,
          hairStyle: random.hairStyle,
          eyes: random.eyes,
          face: random.face,
          expression: random.expression,
        }, 'Randomize character');
        toast('Character randomized.', 'success');
        refreshPanel();
      }),
    ),
  );

  body.appendChild(
    section(
      'Identity',
      [
        textField({
          label: 'Name',
          value: char.params.name,
          onChange: (value) => {
            const name = value.trim() || char.params.name;
            char.params.name = name;
            char.group.name = name;
            char.group.userData.character.params.name = name;
            commit('Rename character');
            document.querySelector('.char-avatar span')?.replaceChildren(document.createTextNode(name.charAt(0).toUpperCase()));
          },
        }),
        h(
          'div',
          { class: 'row gap wrap' },
          btn('New character', () => {
            addCharacter({});
            toast('New character cast.', 'success');
            refreshPanel();
          }, { icon: '＋' }),
          btn('Surprise me', () => {
            addCharacter(randomCharacter());
            toast('Randomized character cast.', 'success');
            refreshPanel();
          }, { icon: '⚄' }),
          btn('Save', async () => {
            const res = await saveCharacterAsset(char);
            toast(res.message, res.ok ? 'success' : 'error');
          }, { icon: '❒' }),
        ),
      ],
      { open: true },
    ),
  );

  const proportion = (key, label, min, max) =>
    slider({
      label,
      min,
      max,
      step: 0.01,
      value: char.params[key],
      onChange: (v) => {
        update({ [key]: v }, `Character: ${label}`);
        refreshPanel();
      },
    });

  body.appendChild(
    section(
      'Proportions',
      [
        slider({
          label: 'Height',
          min: 1.35,
          max: 2.15,
          step: 0.01,
          value: char.params.height,
          format: (v) => `${Number(v).toFixed(2)} m`,
          onChange: (v) => {
            update({ height: v }, 'Height');
            refreshPanel();
          },
        }),
        proportion('build', 'Build', 0.1, 0.95),
        proportion('shoulders', 'Shoulders', 0.1, 0.95),
        proportion('hips', 'Hips', 0.1, 0.95),
        proportion('headSize', 'Head size', 0.15, 0.9),
        proportion('armLength', 'Arm length', 0.15, 0.9),
        proportion('legLength', 'Leg length', 0.15, 0.9),
      ],
      { open: true },
    ),
  );

  body.appendChild(
    section(
      'Wardrobe',
      [
        colorField({
          label: 'Skin',
          value: char.params.skin,
          onInput: (v) => setColor('skin', v),
          onChange: () => commit('Character colour'),
        }),
        colorField({
          label: 'Top',
          value: char.params.top,
          onInput: (v) => setColor('top', v),
          onChange: () => commit('Character colour'),
        }),
        colorField({
          label: 'Pants',
          value: char.params.pants,
          onInput: (v) => setColor('pants', v),
          onChange: () => commit('Character colour'),
        }),
        colorField({
          label: 'Shoes',
          value: char.params.shoes,
          onInput: (v) => setColor('shoes', v),
          onChange: () => commit('Character colour'),
        }),
        colorField({
          label: 'Hair',
          value: char.params.hair,
          onInput: (v) => setColor('hair', v),
          onChange: () => commit('Character colour'),
        }),
        colorField({
          label: 'Eyes',
          value: char.params.eyes,
          onChange: (v) => {
            update({ eyes: v }, 'Eye colour');
            refreshPanel();
          },
        }),
        selectField({
          label: 'Hair style',
          value: char.params.hairStyle,
          options: HAIR_STYLES.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) })),
          onChange: (v) => {
            update({ hairStyle: v }, 'Hair style');
            refreshPanel();
          },
        }),
        selectField({
          label: 'Top style',
          value: char.params.topStyle || 'tee',
          options: TOP_STYLES.map((style) => ({ value: style.id, label: style.label })),
          onChange: (v) => {
            update({ topStyle: v }, 'Clothing style');
            refreshPanel();
          },
        }),
        selectField({
          label: 'Accessory',
          value: char.params.accessory || 'earrings',
          options: ACCESSORY_STYLES.map((style) => ({ value: style.id, label: style.label })),
          onChange: (v) => {
            update({ accessory: v }, 'Accessory');
            refreshPanel();
          },
        }),
        selectField({
          label: 'Fabric finish',
          value: char.params.fabric || 'matte',
          options: FABRIC_FINISHES.map((finish) => ({ value: finish.id, label: finish.label })),
          onChange: (v) => {
            update({ fabric: v }, 'Fabric finish');
            refreshPanel();
          },
        }),
        colorField({
          label: 'Accessory colour',
          value: char.params.accessoryColor || '#e6b34a',
          onChange: (v) => {
            update({ accessoryColor: v }, 'Accessory colour');
            refreshPanel();
          },
        }),
      ],
      { open: true },
    ),
  );

  const face = char.params.face || {};
  body.appendChild(
    section(
      'Face sculpt',
      [
        ...['headWidth', 'jaw', 'cheek', 'brow', 'nose', 'lips', 'eyeSize', 'eyeSpacing', 'chin'].map((key) =>
          slider({
            label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
            value: face[key] ?? 0.5,
            onChange: (v) => {
              char.params.face = { ...(char.params.face || {}), [key]: v };
              update({ face: char.params.face }, 'Face sculpt');
              refreshPanel();
            },
          }),
        ),
        h('p', { class: 'muted tiny', text: 'Photo fitting is available in Scan → Face, including optional AI vision.' }),
        btn('Scan a face photo', () => openScanStudio({ tab: 'face' }), { icon: '◎' }),
      ],
      { open: false },
    ),
  );

  body.appendChild(
    section(
      'Expression',
      [
        ['smile', 'Smile'],
        ['jaw', 'Jaw open'],
        ['browRaise', 'Brow raise'],
        ['blink', 'Blink'],
        ['browAngle', 'Brow angle'],
        ['pucker', 'Pucker'],
        ['frown', 'Frown'],
      ].map(([key, label]) =>
        slider({
          label,
          value: char.expression?.[key] ?? 0,
          onInput: (v) => char.setExpression({ [key]: v }),
          onChange: () => commit('Expression'),
        }),
      ),
      h('p', { class: 'muted tiny', text: 'Smile, jaw, pucker and frown drive four real mouth morph targets.' }),
      { open: true },
    ),
  );

  const rigInfo = describeRig(char);
  const rigValidation = validateRigDescriptor(rigInfo);
  const boneByName = new Map(rigInfo.bones.map((bone) => [bone.name, bone]));
  const depthOf = (bone) => {
    let depth = 0;
    let parent = bone.parent;
    while (parent && boneByName.has(parent) && depth < rigInfo.bones.length) {
      depth += 1;
      parent = boneByName.get(parent).parent;
    }
    return depth;
  };
  body.appendChild(
    section(
      'Rigging & skinning',
      [
        h(
          'div',
          { class: 'row gap wrap' },
          (() => {
            const rigToggle = btn(rigOverlayVisible(char) ? 'Hide skeleton' : 'Show skeleton', () => {
              const visible = toggleRigOverlay(char);
              rigToggle.textContent = visible ? 'Hide skeleton' : 'Show skeleton';
              toast(visible ? 'Skeleton overlay visible.' : 'Skeleton overlay hidden.', 'info', 1600);
            }, { icon: '⋮' });
            return rigToggle;
          })(),
          btn('Validate rig', () => {
            const current = validateRigDescriptor(describeRig(char));
            const warning = current.warnings?.[0];
            toast(
              current.ok
                ? `Rig valid · ${char.boneList.length} bones · ${warning ? `warning: ${warning}` : 'skin weights valid.'}`
                : `Rig issue: ${current.errors[0]}`,
              current.ok ? 'success' : 'error',
              5000,
            );
          }, { icon: '✓' }),
          // Ground contact, bone scale and garment coverage in one pass. A
          // garment point counts only when it is buried behind the nearest
          // body surface, so "proud" detail never reads as a fault.
          btn('Inspect fit', () => {
            const root = char.group || char.mesh;
            if (!root) {
              toast('Nothing built to inspect yet.', 'error', 3000);
              return;
            }
            const fit = inspectCharacterFit(root);
            const feet = fit.contact.lowest == null ? 'no geometry' : `${(fit.contact.offset * 1000).toFixed(1)} mm`;
            const scaled = fit.deformation.flagged.filter((entry) => entry.reason === 'scaled').length;
            const blocked = fit.deformation.notFinite;
            const ok = !fit.contact.floating && !fit.contact.penetrating && scaled === 0 && blocked === 0;
            toast(
              ok
                ? `Fit ok · feet ${feet} from the floor · ${fit.clipping.garments} garment parts measured`
                : `Fit issue · feet ${feet} · ${scaled} scaled bones · ${blocked} non-finite matrices`,
              ok ? 'success' : 'error',
              5000,
            );
          }, { icon: '⌖' }),
        ),
        h(
          'div',
          { class: 'rig-summary' },
          chip(`${rigInfo.boneCount} bones`),
          chip(`${rigInfo.skin.stats.weightedVertices.toLocaleString()} weighted verts`),
          chip(`${rigInfo.skin.stats.maxInfluences} max influences`),
          chip(`${rigInfo.blendshapes.length} blendshapes`),
        ),
        h(
          'div',
          { class: 'bone-tree', role: 'tree', 'aria-label': 'Skeleton hierarchy' },
          rigInfo.bones.map((bone) =>
            h(
              'div',
              { class: 'rig-bone-row', role: 'treeitem', style: { paddingLeft: `${depthOf(bone) * 14}px` } },
              h('span', { class: 'rig-bone-name', 'data-bone-name': bone.name, text: bone.name }),
              h('small', { class: 'muted', text: bone.parent ? `child of ${bone.parent}` : 'root' }),
              iconBtn('✎', `Rename ${bone.name}`, () => {
                const next = window.prompt(`Rename bone “${bone.name}”`, bone.name)?.trim();
                if (!next || next === bone.name) return;
                const result = renameRigBone(char, bone.name, next, { clips: app.project?.clips || [] });
                toast(result.message, result.ok ? 'success' : 'error', 4000);
                if (result.ok) {
                  commit('Rename bone');
                  const row = document.querySelector(`.rig-bone-row [data-bone-name="${CSS.escape(next)}"]`);
                  if (row) row.textContent = next;
                }
              }),
            ),
          ),
        ),
        h('p', {
          class: rigValidation.ok && rigInfo.skin.ok ? 'muted tiny' : 'error-text',
          text: rigValidation.ok
            ? `${rigInfo.skin.stats.weightedVertices.toLocaleString()} vertices weighted · ${rigInfo.skin.stats.bonesUsed}/${rigInfo.skin.stats.boneCount} bones used · ${rigInfo.skin.warnings?.[0] || 'normalized skin data.'}`
            : `Skin validation: ${rigValidation.errors[0]}`,
        }),
        h('p', { class: 'muted tiny', text: 'Bone transforms are editable in the Inspector → Rig section. The overlay is a viewport helper and is excluded from GLB export.' }),
      ],
      { open: true },
    ),
  );

  let ikChain = 'legL';
  const ikChainSelect = h(
    'select',
    { class: 'select', 'aria-label': 'IK chain' },
    Object.entries(IK_CHAINS).map(([id, chain]) => h('option', { value: id, text: chain.label })),
  );
  const poleSelect = h(
    'select',
    { class: 'select', 'aria-label': 'IK pole direction' },
    [['front', 'Front', [0, 0, 1]], ['back', 'Back', [0, 0, -1]], ['left', 'Left', [1, 0, 0]], ['right', 'Right', [-1, 0, 0]], ['up', 'Up', [0, 1, 0]]].map(([value, label]) => h('option', { value, text: label })),
  );
  const retargetSelect = h(
    'select',
    { class: 'select', 'aria-label': 'Retarget profile' },
    Object.entries(RETARGET_PROFILES).map(([id, profile]) => h('option', { value: id, text: profile.label })),
  );
  body.appendChild(
    section(
      'IK & retarget',
      [
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'IK chain' }), ikChainSelect),
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Pole direction' }), poleSelect),
        h(
          'div',
          { class: 'row gap wrap' },
          btn('Set pole', () => {
            const dir = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], up: [0, 1, 0] }[poleSelect.value];
            const result = setPoleTarget(char, ikChainSelect.value, dir);
            toast(result.message, result.ok ? 'success' : 'error');
            if (result.ok) commit('IK pole target');
          }, { icon: '⌖' }),
          btn('Aim at selection', () => {
            const target = app.selection.find((node) => node !== char.group);
            if (!target) {
              toast('Select a target object in the scene first.', 'info');
              return;
            }
            const box = new THREE.Box3().setFromObject(target);
            const center = box.isEmpty() ? target.position : box.getCenter(new THREE.Vector3());
            const result = solveIKChain(char, ikChainSelect.value, center.toArray());
            toast(result.message, result.ok ? 'success' : 'error');
            if (result.ok) commit('Solve IK chain');
          }, { icon: '⌁' }),
        ),
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Retarget profile' }), retargetSelect),
        btn('Apply profile', () => {
          const result = applyRetargetProfile(char, retargetSelect.value, { clips: app.project?.clips || [] });
          toast(result.message, result.ok ? 'success' : 'error', 4500);
          if (result.ok) commit('Retarget rig');
        }, { icon: '⇄' }),
        h('p', { class: 'muted tiny', text: 'Poles guide the elbow/knee bend. Retarget profiles map Mixamo, Unreal or Rigify bone names onto this rig and carry clip tracks with them.' }),
      ],
      { open: true },
    ),
  );

  body.appendChild(
    section(
      'Rig & performance',
      [
        h(
          'div',
          { class: 'row gap wrap' },
          btn('Pose reset', () => {
            char.resetPose();
            commit('Reset pose');
          }, { icon: '↺' }),
          btn('Mocap studio', () => openMocapStudio(), { icon: '◉', variant: 'primary' }),
          btn('Frame', () => frameObject(char.group), { icon: '⤢' }),
        ),
        h(
          'div',
          { class: 'preset-grid clips' },
          PROCEDURAL_CLIPS.map((clip) =>
            h('button', {
              type: 'button',
              class: 'preset-btn',
              onclick: () => {
                addProceduralClip(char, clip.id);
                toast(`${clip.label} clip generated.`, 'success');
              },
            }, h('span', { class: 'preset-icon', text: '▶' }), h('span', { text: clip.label })),
          ),
        ),
        h('p', { class: 'muted tiny', text: 'Clips are editable keyframes, not baked film. Open Animate to tune them.' }),
      ],
      { open: true },
    ),
  );
}

/* ------------------------------------------------------------------ *
 * Scan
 * ------------------------------------------------------------------ */

function buildScanPanel(panel) {
  panel.appendChild(
    h(
      'div',
      { class: 'scan-cards' },
      scanCard('face', 'Face scan', 'Fit a portrait to any character. Local analysis works offline; AI vision is sharper.', '◎'),
      scanCard('body', 'Full-body scan', 'Turntable silhouette capture builds an actual rigged-ready body mesh.', '☺'),
      scanCard('object', 'Object scan', '8–24 photos become a coloured, watertight 3D model.', '◇'),
      scanCard('environment', 'Environment scan', 'Sample the light of a real place into your scene, or load a panorama.', '▤'),
    ),
  );
  const selected = app.selection.find((o) => o.userData?.scan);
  panel.appendChild(
    section(
      'Recent scan',
      [
        selected
          ? [
              h('p', { class: 'muted', text: `${selected.name} · ${selected.userData.scan?.stats?.vertices?.toLocaleString?.() || '?'} vertices` }),
              h('div', { class: 'row gap wrap' }, [
                btn('Frame scan', () => frameObject(selected), { icon: '⤢' }),
                btn('Open object scan', () => openScanStudio({ tab: 'object' }), { icon: '◎' }),
              ]),
            ]
          : h('p', { class: 'muted', text: 'No scan in the current scene yet.' }),
      ],
      { open: false },
    ),
  );
  panel.appendChild(
    section(
      'How capture works',
      [
        h('p', { class: 'muted tiny', text: 'Every scan is computed on this device. Photos are not uploaded. The solver intersects silhouettes from each angle into a voxel volume, then extracts a surface with surface nets and samples colour from the photos.' }),
        h('p', { class: 'muted tiny', text: 'Use a plain background and even light. Keep the subject centred in frame.' }),
      ],
      { open: false },
    ),
  );
}

function scanCard(tab, title, text, icon) {
  return h(
    'button',
    { type: 'button', class: `scan-card ${tab}`, onclick: () => openScanStudio({ tab }) },
    h('span', { class: 'scan-card-icon', text: icon }),
    h('div', {}, h('strong', { text: title }), h('p', { text })),
    h('span', { class: 'scan-card-arrow', text: '→' }),
  );
}

/* ------------------------------------------------------------------ *
 * Animate
 * ------------------------------------------------------------------ */

function buildAnimatePanel(panel) {
  const char = currentCharacter() || anyCharacter();
  const clip = player.clip;
  const refreshPanel = debounce(() => {
    const host = panel.parentElement;
    if (panel.isConnected && host?.classList.contains('mode-panel') && app.mode === 'animate') {
      mountModePanel(host, 'animate');
    }
  }, 60);

  panel.appendChild(
    section(
      'Clip',
      clip
        ? [
            h('div', { class: 'active-clip' }, [
              h('div', {}, h('strong', { text: clip.name }), h('span', { class: 'muted tiny', text: `${clip.tracks?.length || 0} tracks · ${clip.duration?.toFixed(2)}s · ${clip.source || 'manual'}` })),
              h('div', { class: 'row gap' }, [
                btn('Save', async () => {
                  const res = await saveClipAsset(clip);
                  toast(res.message, res.ok ? 'success' : 'error');
                }, { icon: '❒' }),
                btn('Duplicate', () => {
                  const copy = duplicateClip(player.clip?.id);
                  if (copy) toast(`Duplicated clip as "${copy.name}".`, 'success');
                  else toast('The clip could not be duplicated.', 'error');
                }, { icon: '⧉' }),
                btn('Delete', () => {
                  if (!confirm(`Delete clip "${clip.name}"?`)) return;
                  removeClip(clip.id);
                  toast('Clip removed.', 'info');
                }, { icon: '⌫', variant: 'danger' }),
              ]),
            ]),
            h('div', { class: 'row gap wrap' }, [
              btn('New clip', () => {
                createEmptyClip();
                toast('Empty clip created.', 'success');
              }, { icon: '＋' }),
              btn('Pose + face key', () => {
                const res = addPoseKeys();
                toast(res.message, res.ok ? 'success' : 'error');
              }, { icon: '☺' }),
              btn('Transform key', () => {
                const res = addTransformKeys();
                toast(res.message, res.ok ? 'success' : 'error');
              }, { icon: '◆' }),
              btn('Key move', () => {
                const res = addTransformKeys({ paths: ['position'] });
                toast(res.message, res.ok ? 'success' : 'error');
              }, { icon: '↔' }),
              btn('Key turn', () => {
                const res = addTransformKeys({ paths: ['quaternion'] });
                toast(res.message, res.ok ? 'success' : 'error');
              }, { icon: '↻' }),
              btn('Key scale', () => {
                const res = addTransformKeys({ paths: ['scale'] });
                toast(res.message, res.ok ? 'success' : 'error');
              }, { icon: '⤢' }),
            ]),
          ]
        : [h('p', { class: 'muted', text: 'No clip yet. Generate a performance below or create an empty clip.' })],
      { open: true },
    ),
  );

  const clips = app.project?.clips || [];
  if (clips.length) {
    panel.appendChild(
      section(
        'Clips',
        [
          h(
            'div',
            { class: 'clip-list' },
            clips.map((c) =>
              h(
                'button',
                {
                  type: 'button',
                  class: `clip-row ${c.id === clip?.id ? 'active' : ''}`,
                  onclick: () => setActiveClip(c.id),
                },
                h('span', { class: 'clip-source', text: c.source === 'mocap' ? 'MOCAP' : c.source === 'procedural' ? 'GEN' : 'KEY' }),
                h('span', { class: 'clip-name', text: c.name }),
                h('span', { class: 'clip-time mono', text: `${(c.duration || 0).toFixed(1)}s` }),
              ),
            ),
          ),
        ],
        { open: true },
      ),
    );
  }

  panel.appendChild(
    section(
      'Generate a performance',
      [
        h('div', { class: 'preset-grid clips' }, PROCEDURAL_CLIPS.map((c) =>
          h('button', {
            type: 'button',
            class: 'preset-btn',
            onclick: () => {
              const target = currentCharacter() || anyCharacter();
              if (!target) {
                toast('Add a character first.', 'info');
                return;
              }
              addProceduralClip(target, c.id);
              toast(`${c.label} clip generated.`, 'success');
            },
          }, h('span', { class: 'preset-icon', text: '▶' }), h('span', { text: c.label })),
        )),
        h('p', { class: 'muted tiny', text: 'Generated clips are real keyframes on the rig — edit them in the timeline below.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Performance capture',
      [
        btn('Open mocap studio', () => openMocapStudio(), { icon: '◉', variant: 'primary' }),
        h('p', { class: 'muted tiny', text: 'Camera body + face tracking drives the rig live and bakes each take into a clip. Actual tracking requires camera permission, a supported browser and a network download for the on-device models.' }),
        h('div', { class: 'row gap wrap' }, [
          btn('Scrub to start', () => seek(0), { icon: '⏮' }),
          btn('Frame character', () => char && frameObject(char.group), { icon: '⤢' }),
        ]),
      ],
      { open: true },
    ),
  );
  return on('timeline:changed', refreshPanel);
}

/* ------------------------------------------------------------------ *
 * VFX
 * ------------------------------------------------------------------ */

function buildVfxPanel(panel) {
  panel.appendChild(
    section(
      'Particles',
      [
        h('div', { class: 'preset-grid' }, Object.entries(VFX_PRESETS).map(([id, preset]) =>
          h('button', {
            type: 'button',
            class: 'preset-btn',
            onclick: () => {
              addVfx(id, {});
              toast(`${preset.label} effect added. Tune it in the inspector.`, 'success');
            },
          }, h('span', { class: 'preset-icon fx', style: { '--fx': preset.colorB }, text: '✦' }), h('span', { text: preset.label })),
        )),
        h('p', { class: 'muted tiny', text: 'Particles bloom in real time. Each system supports colour, speed, gravity and opacity.' }),
        h('div', { class: 'row gap wrap' }, [
          btn('Collision on', () => {
            const system = app.selection.find((node) => node.isPoints && node.userData?.vfx);
            if (!system) return toast('Select a particle system first.', 'info');
            updateVfx(system, { collision: true, collisionBounce: 0.45 });
            commit('Particle collision');
            toast('Ground collision enabled.', 'success');
          }, { icon: '⌄' }),
          btn('Sprite sheet on', () => {
            const system = app.selection.find((node) => node.isPoints && node.userData?.vfx);
            if (!system) return toast('Select a particle system first.', 'info');
            updateVfx(system, { spriteSheet: true, sheetFrames: 4 });
            commit('Particle sprite sheet');
            toast('4×4 particle sprite sheet enabled.', 'success');
          }, { icon: '▦' }),
        ]),
        h('p', { class: 'muted tiny', text: 'Collision reflects particles at the emitter floor. Sprite sheets animate a 4×4 atlas across each particle lifetime.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Surface shaders',
      [
        h('div', { class: 'preset-grid' }, SHADER_PRESETS.map((preset) =>
          h('button', {
            type: 'button',
            class: 'preset-btn',
            onclick: () => {
              const result = applyShaderToSelection(preset.id);
              toast(result.message, result.ok ? 'success' : 'error');
            },
          }, h('span', { class: 'preset-icon', text: '◈' }), h('span', { text: preset.label })),
        )),
        btn('Open shader graph editor', () => openShaderEditor(), { icon: '◈', variant: 'primary' }),
        h('p', { class: 'muted tiny', text: 'Build a graph from typed nodes with a live preview, then save it as a shader asset. Presets above stay one-click shaders. Select a static mesh first.' }),
      ],
      { open: true },
    ),
  );

  const envGrid = h(
    'div',
    { class: 'preset-grid env' },
    environmentPresetList().map((preset) =>
      h('button', {
        type: 'button',
        class: `env-btn ${app.project?.env?.preset === preset.id ? 'active' : ''}`,
        dataset: { preset: preset.id },
        onclick: () => {
          transitionEnvironment({ preset: preset.id });
          commit(`Environment: ${preset.label}`);
          envGrid.querySelectorAll('.env-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.preset === preset.id);
          });
          toast(`${preset.label} stage applied.`, 'success');
        },
      }, preset.label),
    ),
  );
  panel.appendChild(section('Environments', [envGrid], { open: true }));

  const probeStatus = h('p', { class: 'muted tiny', text: '' });
  const probeList = h('div', { class: 'probe-list' });
  const refreshProbes = () => {
    const report = reflectionProbeReport();
    probeStatus.textContent = `${report.count} / ${report.maxProbes} probes · ${report.captured} captured`;
    clear(probeList);
    report.probes.forEach((probe) => {
      probeList.appendChild(
        h(
          'div',
          { class: 'row gap wrap' },
          h('span', { class: 'muted tiny', text: `${probe.name} · r ${probe.radius.toFixed(1)}` }),
          btn('Capture', () => {
            const result = captureReflectionProbe(probe.id);
            toast(result.message, result.ok ? 'success' : 'error', 3200);
            refreshProbes();
          }, { icon: '◉' }),
          btn('Apply', () => {
            const result = applyReflectionProbe(probe.id);
            toast(result.message, result.ok ? 'success' : 'error', 3200);
            refreshProbes();
          }, { icon: '⇲' }),
          iconBtn('✕', 'Remove probe', () => {
            const result = removeReflectionProbe(probe.id);
            toast(result.message, result.ok ? 'success' : 'error', 3200);
            refreshProbes();
          }),
        ),
      );
    });
  };
  refreshVfxProbes = refreshProbes;
  if (!vfxProbeListener) {
    vfxProbeListener = true;
    on('probes:changed', () => refreshVfxProbes());
  }
  refreshProbes();
  panel.appendChild(
    section(
      'Image-based lighting',
      [
        h('div', { class: 'row gap wrap' }, [
          btn('Import HDRI', () => openFilePicker({
            accept: '.hdr,image/vnd.radiance,application/octet-stream',
            onFiles: async (files) => {
              const imported = await importHdriFile(files[0]);
              if (!imported.ok) {
                toast(imported.message, 'error', 5000);
                return;
              }
              const applied = await applyHdriAsset(imported.asset);
              toast(applied.message, applied.ok ? 'success' : 'error', 4600);
              if (!applied.ok) return;
              try {
                await saveAsset({ kind: 'hdri', name: imported.asset.name, payload: imported.asset });
              } catch (err) {
                toast(`HDRI applied, but the library save failed: ${err.message}`, 'error', 5000);
              }
              commit('Import HDRI');
            },
          }), { icon: '⇪' }),
          btn('Export HDRI', async () => {
            const result = await exportEnvironmentHdri();
            if (!result.ok) {
              toast(result.message, 'error', 4200);
              return;
            }
            const stem = sanitizeFilename(`${app.project?.name || 'environment'}-hdri`, { fallback: 'tgg-hdri' });
            downloadBlob(new Blob([result.file], { type: 'image/vnd.radiance' }), `${stem}.hdr`);
            toast(result.message, 'success', 4200);
          }, { icon: '⇩' }),
        ]),
        h('p', { class: 'muted tiny', text: 'Import replaces the sky backdrop and image-based lighting, and saves the HDR to the library. Export writes the current sky and ground as a display-referred Radiance panorama — it is not a physical camera capture.' }),
        h('div', { class: 'texture-head' }, h('span', { class: 'field-label', text: 'Reflection probes' }), h('span', { class: 'muted tiny', text: 'Local cube captures' })),
        h('div', { class: 'row gap wrap' }, [
          btn('Add probe here', () => {
            const result = addReflectionProbe({
              name: `Probe ${reflectionProbeReport().count + 1}`,
              position: [view.controls.target.x, view.controls.target.y, view.controls.target.z],
            });
            toast(result.message, result.ok ? 'success' : 'error', 3200);
            refreshProbes();
          }, { icon: '＋' }),
          btn('Capture all', () => {
            let captured = 0;
            listReflectionProbes().forEach((probe) => {
              if (captureReflectionProbe(probe.id).ok) captured += 1;
            });
            toast(captured ? `Captured ${captured} probe${captured === 1 ? '' : 's'}.` : 'Add a reflection probe first.', captured ? 'success' : 'info');
            refreshProbes();
          }, { icon: '◉' }),
          btn('Apply nearest', () => {
            const result = applyNearestReflectionProbes();
            toast(result.message, result.ok ? 'success' : 'info', 3600);
            refreshProbes();
          }, { icon: '⇲' }),
          btn('Clear assignments', () => {
            const result = clearProbeAssignments();
            toast(result.message, 'info');
            refreshProbes();
          }, { icon: '⌫' }),
        ]),
        probeStatus,
        probeList,
      ],
      { open: false },
    ),
  );

  const env = currentEnvironment();
  const updateEnv = (patch, label = 'Lighting') => {
    applyEnvironment({ ...currentEnvironment(), ...patch });
    commit(label);
  };

  panel.appendChild(
    section(
      'Light & atmosphere',
      [
        slider({
          label: 'Exposure',
          min: 0.3,
          max: 2.2,
          step: 0.01,
          value: env.exposure ?? 1.05,
          onInput: (v) => {
            view.renderer.toneMappingExposure = v;
          },
          onChange: (v) => updateEnv({ exposure: v }),
        }),
        slider({
          label: 'Sun intensity',
          min: 0,
          max: 8,
          step: 0.05,
          value: env.sunIntensity ?? 2.4,
          onInput: (v) => {
            view.sun.intensity = v;
          },
          onChange: (v) => updateEnv({ sunIntensity: v }),
        }),
        slider({
          label: 'Rim / accent',
          min: 0,
          max: 6,
          step: 0.05,
          value: env.rimIntensity ?? 0.7,
          onInput: (v) => {
            view.rim.intensity = v;
          },
          onChange: (v) => updateEnv({ rimIntensity: v }),
        }),
        slider({
          label: 'Fog density',
          min: 0,
          max: 0.08,
          step: 0.001,
          value: env.fogDensity ?? 0.014,
          onInput: (v) => {
            view.scene.fog.density = v;
          },
          onChange: (v) => updateEnv({ fogDensity: v }),
        }),
        btn('Add practical light', () => {
          const light = new THREE.PointLight('#ffcd88', 18, 10, 2);
          light.position.set(view.controls.target.x + 1.2, 2.4, view.controls.target.z + 1.2);
          light.castShadow = true;
          light.userData.id = `light_${Date.now().toString(36)}`;
          light.name = 'Practical Light';
          view.world.add(light);
          registerObject(light);
          setSelection([light]);
          commit('Add light');
          toast('Practical light added.', 'success');
        }, { icon: '☀' }),
      ],
      { open: false },
    ),
  );

  panel.appendChild(
    section(
      'Post FX',
      [
        toggle({
          label: 'Bloom',
          checked: app.settings.bloom,
          onChange: (v) => {
            app.settings.bloom = v;
            setPostFX(v);
            savePrefs();
          },
        }),
        slider({
          label: 'Bloom strength',
          min: 0,
          max: 2,
          step: 0.01,
          value: view.bloom?.strength ?? 0.55,
          onInput: (v) => setBloom({ strength: v }),
        }),
        slider({
          label: 'Bloom radius',
          min: 0,
          max: 1.5,
          step: 0.01,
          value: view.bloom?.radius ?? 0.7,
          onInput: (v) => setBloom({ radius: v }),
        }),
        slider({
          label: 'Threshold',
          min: 0,
          max: 1.5,
          step: 0.01,
          value: view.bloom?.threshold ?? 0.82,
          onInput: (v) => setBloom({ threshold: v }),
        }),
        toggle({
          label: 'Depth of field',
          checked: app.settings.dof,
          onChange: (v) => {
            setDepthOfField({ enabled: v });
            savePrefs();
          },
        }),
        slider({
          label: 'Focus distance',
          min: 0.25,
          max: 25,
          step: 0.05,
          value: app.settings.dofFocus ?? 4,
          onInput: (v) => setDepthOfField({ focus: v }),
          onChange: () => savePrefs(),
        }),
        slider({
          label: 'Aperture',
          min: 0.001,
          max: 0.08,
          step: 0.001,
          value: app.settings.dofAperture ?? 0.015,
          onInput: (v) => setDepthOfField({ aperture: v }),
          onChange: () => savePrefs(),
        }),
        h('div', { class: 'row gap wrap' }, [
          btn('Warm grade', () => { setColorGrade({ temperature: 0.35, gain: [1.08, 1, 0.9] }); savePrefs(); }, { icon: '☼' }),
          btn('Cool grade', () => { setColorGrade({ temperature: -0.35, gain: [0.9, 1, 1.08] }); savePrefs(); }, { icon: '❄' }),
          btn('Noir', () => { setColorGrade({ saturation: 0, contrast: 1.25 }); savePrefs(); }, { icon: '◐' }),
          btn('Reset grade', () => { setColorGrade({ enabled: false, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1, contrast: 1, temperature: 0 }); savePrefs(); }, { icon: '↺' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Import .cube LUT', () => openFilePicker({
            accept: '.cube,text/plain',
            onFiles: async (files) => {
              const parsed = parseCubeLUT(await files[0].text());
              const result = parsed.ok ? applyLUT(parsed) : parsed;
              toast(result.message, result.ok ? 'success' : 'error', 4600);
              if (result.ok) savePrefs();
            },
          }), { icon: '⇪' }),
          btn('Clear LUT', () => { clearLUT(); savePrefs(); toast('LUT cleared.', 'info'); }, { icon: '⌫' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Export layers', () => {
            const result = exportRenderLayers({ prefix: app.project?.name || 'tgg-shot' });
            toast(result.message, result.ok ? 'success' : 'error', 4600);
          }, { icon: '▤' }),
          btn('Export alpha', () => {
            const result = exportAlphaPass({ filename: `${app.project?.name || 'tgg'}-alpha.png` });
            toast(result.message || 'Alpha pass exported.', result.ok ? 'success' : 'error', 4600);
          }, { icon: '◫' }),
        ]),
      ],
      { open: false },
    ),
  );
}

/* ------------------------------------------------------------------ *
 * Film
 * ------------------------------------------------------------------ */

function buildFilmPanel(panel) {
  const film = ensureFilm();
  let activeId = ui.activeShotId && film.shots.some((s) => s.id === ui.activeShotId) ? ui.activeShotId : film.shots[0]?.id;
  ui.activeShotId = activeId;
  const shotsHost = h('div', { class: 'shot-list' });
  const editorHost = h('div', { class: 'shot-editor' });
  const outputHost = h('div', { class: 'film-output' });
  let shotCount = 4;

  const activeShot = () => film.shots.find((s) => s.id === activeId) || null;

  const selectShot = (id) => {
    activeId = id;
    ui.activeShotId = id;
    const shot = activeShot();
    if (shot) previewShot(shot);
    renderShots();
    renderEditor();
                emit('film:shot-selected', { shot });
  };

  function renderShots() {
    clear(shotsHost);
    if (!film.shots.length) {
      shotsHost.appendChild(emptyState('No shots yet.', 'Generate a storyboard or add a shot from the current camera.'));
      return;
    }
    film.shots.forEach((shot, index) => {
      shotsHost.appendChild(
        h(
          'button',
          {
            type: 'button',
            class: `shot-row ${shot.id === activeId ? 'active' : ''}`,
            onclick: () => selectShot(shot.id),
            ondblclick: () => playShot(shot),
          },
          h('span', { class: 'shot-index mono', text: String(index + 1).padStart(2, '0') }),
          h('div', { class: 'shot-row-main' }, h('strong', { text: shot.name }), h('span', { class: 'muted tiny', text: `${shot.action || 'Idle'} · ${(shot.duration || 0).toFixed(1)}s` })),
          h('span', { class: 'shot-row-play', text: '▶' }),
        ),
      );
    });
  }

  function camSummary(cam) {
    if (!cam?.position) return 'Set camera';
    const p = cam.position.map((v) => Number(v).toFixed(1)).join(', ');
    return `[${p}]`;
  }

  function renderEditor() {
    clear(editorHost);
    const shot = activeShot();
    if (!shot) return;
    const clips = app.project?.clips || [];
    const actionOptions = ['Idle', 'Walk', 'Run', 'Dance', 'Wave', 'Jump', 'Cheer', 'Stretch'];
    editorHost.appendChild(
      section(
        'Shot',
        [
          h('div', { class: 'row gap between' }, h('strong', { text: shot.name }), h('span', { class: 'muted mono tiny', text: `${(shot.duration || 0).toFixed(1)}s` })),
          textField({
            label: 'Name',
            value: shot.name,
            onChange: (v) => {
              updateShot(shot.id, { name: v });
              renderShots();
            },
          }),
          slider({
            label: 'Duration',
            min: 0.5,
            max: 20,
            step: 0.1,
            value: shot.duration,
            format: (v) => `${Number(v).toFixed(1)}s`,
            onChange: (v) => {
              updateShot(shot.id, { duration: v });
              renderShots();
            },
          }),
          selectField({
            label: 'Action',
            value: shot.action || 'Idle',
            options: actionOptions.map((a) => ({ value: a, label: a })),
            onChange: (v) => {
              updateShot(shot.id, { action: v, clipId: null });
              renderShots();
            },
          }),
          selectField({
            label: 'Clip',
            value: shot.clipId || '',
            options: [{ value: '', label: 'Auto from action' }, ...clips.map((c) => ({ value: c.id, label: c.name }))],
            onChange: (v) => {
              updateShot(shot.id, { clipId: v || null });
            },
          }),
          selectField({
            label: 'Transition',
            value: shot.transition || 'cut',
            options: [
              { value: 'cut', label: 'Cut' },
              { value: 'fade', label: 'Fade' },
              { value: 'whip', label: 'Whip' },
            ],
            onChange: (v) => updateShot(shot.id, { transition: v }),
          }),
          h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Prompt / intent' }), h('textarea', {
            class: 'input textarea',
            rows: 3,
            value: shot.prompt || '',
            onchange: (e) => updateShot(shot.id, { prompt: e.target.value }),
          })),
          h('div', { class: 'camera-capture' }, [
            h('span', { class: 'field-label', text: 'Camera move' }),
            h('div', { class: 'row gap' }, [
              btn('Set A', () => {
                captureCameraInto(shot.id, 'from');
                renderEditor();
                toast('Camera A captured.', 'success');
              }, { icon: 'A' }),
              btn('Set B', () => {
                captureCameraInto(shot.id, 'to');
                renderEditor();
                toast('Camera B captured.', 'success');
              }, { icon: 'B' }),
            ]),
            h('p', { class: 'muted mono tiny', text: `A ${camSummary(shot.camera?.from)} → B ${camSummary(shot.camera?.to)}` }),
          ]),
          (() => {
            const versions = Array.isArray(shot.versions) ? shot.versions : [];
            const versionSelect = h(
              'select',
              { class: 'select tiny', 'aria-label': 'Shot versions' },
              versions.length
                ? versions.map((version) => h('option', { value: version.id, text: version.name }))
                : h('option', { value: '', text: 'No saved versions' }),
            );
            return h('div', { class: 'row gap wrap' }, [
              btn('Save version', () => {
                const result = captureShotVersion(shot.id);
                toast(result.message, result.ok ? 'success' : 'error');
                if (result.ok) renderEditor();
              }, { icon: '◆' }),
              versionSelect,
              btn('Restore', () => {
                if (!versionSelect.value) return toast('Save a shot version first.', 'info');
                const result = restoreShotVersion(shot.id, versionSelect.value);
                toast(result.message, result.ok ? 'success' : 'error');
                if (result.ok) {
                  renderShots();
                  renderEditor();
                }
              }, { icon: '↺' }),
            ]);
          })(),
          h('div', { class: 'row gap wrap' }, [
            btn('Play shot', () => playShot(shot), { icon: '▶', variant: 'primary' }),
            btn('Record shot', async () => {
              if (!recorderSupported()) {
                toast('Recording is not supported in this browser.', 'error');
                return;
              }
              toast('Recording shot…', 'info', 1600);
              const result = await recordShot(shot);
              if (result.ok) {
                ui.lastRecording = result;
                saveRecording(result.blob, result.filename);
                toast('Shot recorded.', 'success');
              } else {
                toast(result.message || 'Recording failed.', 'error');
              }
            }, { icon: '◉' }),
            btn('Duplicate', () => {
              const copy = duplicateShot(shot.id);
              if (copy) selectShot(copy.id);
            }, { icon: '⧉' }),
            btn('Delete', () => {
              deleteShot(shot.id);
              activeId = film.shots[0]?.id;
              ui.activeShotId = activeId;
              renderShots();
              renderEditor();
            }, { icon: '⌫', variant: 'danger' }),
          ]),
          h('div', { class: 'row gap' }, [
            btn('← Earlier', () => {
              moveShot(shot.id, -1);
              renderShots();
            }, { icon: '←' }),
            btn('Later →', () => {
              moveShot(shot.id, 1);
              renderShots();
            }, { icon: '→' }),
          ]),
        ],
        { open: true },
      ),
    );
  }

  function renderOutput() {
    clear(outputHost);
    const total = filmDuration(film);
    const pickups = countPickups();
    const transitionOverlay = h('div', {
      style: { position: 'absolute', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', transition: 'opacity 80ms linear' },
    });
    const scrubLabel = h('span', { class: 'muted mono tiny', text: `0.0 / ${total.toFixed(1)}s` });
    const scrubControl = slider({
      label: 'Film timeline',
      min: 0,
      max: Math.max(0.1, total),
      step: 0.01,
      value: 0,
      format: (v) => `${Number(v).toFixed(2)}s`,
      onInput: (v) => {
        const info = scrubFilm(v);
        scrubLabel.textContent = `${Number(v).toFixed(1)} / ${total.toFixed(1)}s`;
        if (info?.ok) {
          transitionOverlay.style.opacity = String(info.transition?.opacity || 0);
          transitionOverlay.style.transform = `translateX(${info.transition?.offsetX || 0}px)`;
        }
      },
    });
    outputHost.appendChild(
      h('div', { class: 'output-card' }, [
        h('div', { class: 'row gap between' }, h('span', { class: 'field-label', text: 'Film output' }), h('span', { class: 'muted mono tiny', text: `${film.shots.length} SHOTS · ${total.toFixed(1)}s` })),
        h('div', { class: 'row gap wrap' }, [
          btn('Play film', () => {
            startFilm(film).then((result) => {
              if (result.ok) toast(`Film played (${result.duration.toFixed(1)}s).`, 'success');
            });
          }, { icon: '▶', variant: 'primary' }),
          btn('Stop', () => stopFilm(), { icon: '■' }),
          btn('Record film', async () => {
            if (!recorderSupported()) {
              toast('Video recording is not supported in this browser.', 'error');
              return;
            }
            toast('Recording full film to WebM — keep this tab visible.', 'info', 4000);
            const result = await recordFilm({});
            if (result.ok) {
              ui.lastRecording = result;
              saveRecording(result.blob, result.filename);
              toast(`Film recorded (${(result.blob.size / 1e6).toFixed(1)} MB).`, 'success', 5000);
            } else {
              toast(result.message || 'Recording failed.', 'error');
            }
          }, { icon: '◉' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Download last render', () => {
            if (!ui.lastRecording?.blob) {
              toast('No render yet — record a shot or film first.', 'info');
              return;
            }
            saveRecording(ui.lastRecording.blob, ui.lastRecording.filename || 'tgg-film.webm');
          }, { icon: '⇩' }),
          btn('Save render to library', async () => {
            if (!ui.lastRecording?.blob) {
              toast('No render yet.', 'info');
              return;
            }
            const res = await saveVideoAsset(ui.lastRecording.blob, film.title || 'Film Render');
            toast(res.message, 'success');
          }, { icon: '❒' }),
        ]),
        h('p', { class: 'muted tiny', text: `${pickups} collectible${pickups === 1 ? '' : 's'} in this scene. Capture streams the real viewport, so VFX and 3D are recorded together.` }),
      ]),
    );
    outputHost.appendChild(
      h('div', { class: 'output-card', style: { position: 'relative' } }, [
        h('div', { class: 'row gap between' }, h('span', { class: 'field-label', text: 'Timeline & transitions' }), scrubLabel),
        scrubControl,
        h('div', { class: 'row gap wrap' }, [
          btn('Preview transition', () => {
            const current = activeShot();
            if (!current) return toast('Add a shot first.', 'info');
            const result = previewShotTransition(current.id, { progress: 0.5 });
            if (!result.ok) return toast(result.message, 'error');
            transitionOverlay.style.opacity = String(result.opacity || 0);
            transitionOverlay.style.transform = `translateX(${result.offsetX || 0}px)`;
            toast(result.label, 'info', 2200);
            window.setTimeout(() => { transitionOverlay.style.opacity = '0'; transitionOverlay.style.transform = 'translateX(0)'; }, 900);
          }, { icon: '⧉' }),
          btn('Caption and Credits', () => openCaptionCreditsStudio(film, {
            commit, download: downloadBlob, filename: sanitizeFilename(film.title || 'tgg-film') || 'tgg-film',
          }), { icon: '▤' }),
          btn('Export manifest', () => {
            const manifest = buildFilmManifest(film, { projectName: app.project?.name, clips: app.project?.clips || [], cameras: listCameras() });
            const name = `${sanitizeFilename(film.title || 'tgg-film')}-manifest.json`;
            downloadBlob(new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }), name);
            toast(`${manifest.shotCount} shots · ${manifest.duration.toFixed(1)}s manifest exported.`, 'success');
          }, { icon: '⇩' }),
        ]),
        h('p', { class: 'muted tiny', text: 'Scrub the edit to preview each shot and its outgoing transition. A fade dips through black; a whip offsets the overlay.' }),
        transitionOverlay,
      ]),
    );
  }

  panel.appendChild(
    section(
      'Film',
      [
        textField({
          label: 'Title',
          value: film.title,
          onChange: (v) => {
            setFilm(v, null);
            renderOutput();
          },
        }),
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Logline' }), h('textarea', {
          class: 'input textarea',
          rows: 3,
          value: film.logline || '',
          placeholder: 'A new artist steps onto the TGG stage…',
          onchange: (e) => setFilm(null, e.target.value),
        })),
        h('div', { class: 'row gap wrap' }, CINEMATIC_TEMPLATES.map((template) =>
          btn(template.label, () => {
            const result = applyCinematicTemplate(template.id);
            toast(result.message, result.ok ? 'success' : 'error', 4200);
            if (result.ok) {
              activeId = film.shots[0]?.id;
              ui.activeShotId = activeId;
              renderShots();
              renderEditor();
              renderOutput();
            }
          }, { icon: '✦' }),
        )),
        h('div', { class: 'row gap' }, [
          selectFieldSafe(['3', '4', '5', '6'], String(shotCount), (v) => {
            shotCount = Number(v);
          }),
          btn('Generate storyboard', () => {
            generateStoryboard({
              logline: film.logline || 'A new scene in the TGG universe.',
              shotCount,
              subject: anyCharacter()?.group,
            });
            activeId = film.shots[0]?.id;
            ui.activeShotId = activeId;
            renderShots();
            renderEditor();
            renderOutput();
            toast('Storyboard generated with camera moves.', 'success');
          }, { icon: '✧', variant: 'primary' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('+ Add shot', () => {
            const shot = addShot({ scene: film.scene });
            selectShot(shot.id);
            renderOutput();
          }, { icon: '＋' }),
          btn('AI storyboard', () => {
            setMode('ai');
            toast('Describe the film in the AI console — the director will board it into this project.', 'info', 5000);
          }, { icon: '✧' }),
          btn('Save film', async () => {
            const res = await saveFilmAsset(film);
            toast(res.message, res.ok ? 'success' : 'error');
          }, { icon: '❒' }),
        ]),
      ],
      { open: true },
    ),
  );
  panel.appendChild(section('Shots', [shotsHost], { open: true }));
  panel.appendChild(editorHost);
  panel.appendChild(section('Output', [outputHost], { open: true }));

  renderShots();
  renderEditor();
  renderOutput();
  return on('film:recorded', () => {
    if (panel.isConnected) renderOutput();
  });
}

function selectFieldSafe(options, value, onChange) {
  return h(
    'label',
    { class: 'field compact' },
    h('span', { class: 'field-label', text: 'Shots' }),
    h(
      'select',
      { class: 'select', onchange: (e) => onChange(e.target.value) },
      options.map((opt) => h('option', { value: opt, selected: opt === value }, opt)),
    ),
  );
}

function countPickups() {
  let n = 0;
  app.registry.forEach((o) => {
    if (o.userData?.gameTag === 'pickup') n += 1;
  });
  return n;
}

/* ------------------------------------------------------------------ *
 * Game
 * ------------------------------------------------------------------ */

function buildGamePanel(panel) {
  const pickups = countPickups();
  const labelButton = (button, text) => {
    const labels = button.querySelectorAll('span');
    if (labels.length > 1) labels[1].textContent = text;
    else button.textContent = text;
  };
  const playBtn = btn('Play now', () => {
    if (game.active) return;
    startGame();
    toast('WASD / arrows to move · Shift to run · Space to jump · P pause · Esc to exit.', 'info', 5000);
  }, { icon: '▶', variant: 'primary' });
  const pauseBtn = btn('Pause', () => {
    if (!game.active) return toast('Start Play first.', 'info');
    if (game.paused) resumeGame();
    else pauseGame();
  }, { icon: 'Ⅱ', disabled: !game.active });
  const exitBtn = btn('Exit play', () => stopGame(), { icon: '■', disabled: !game.active });
  const checkpointBtn = btn('Save checkpoint', () => {
    const result = saveCheckpoint();
    if (!result.ok) toast(result.message, 'info', 2200);
  }, { icon: '◆', disabled: !game.active });
  const restoreBtn = btn('Restore checkpoint', () => {
    const result = restoreCheckpoint();
    if (!result.ok) toast(result.message, 'info', 2200);
  }, { icon: '↺', disabled: !game.active || !game.checkpoint });
  const scoreValue = h('strong', { text: String(game.score || 0) });
  const bestValue = h('strong', { text: String(bestScore(app.project?.id)) });
  const syncPlayState = () => {
    scoreValue.textContent = String(game.score || 0);
    bestValue.textContent = String(bestScore(app.project?.id));
    playBtn.disabled = game.active;
    labelButton(playBtn, game.active ? 'Playing' : 'Play now');
    pauseBtn.disabled = !game.active;
    labelButton(pauseBtn, game.paused ? 'Resume' : 'Pause');
    exitBtn.disabled = !game.active;
    checkpointBtn.disabled = !game.active;
    restoreBtn.disabled = !game.active || !game.checkpoint;
  };
  panel.appendChild(
    h(
      'div',
      { class: 'play-card' },
      h('div', { class: 'play-art' }, h('span', { text: '⬢' })),
      h('h3', { text: 'Play your universe' }),
      h('p', { class: 'muted', text: 'Drop into third-person Play mode. Collect the signal nodes, test the stage, and export a standalone HTML game when it feels right.' }),
      h('div', { class: 'row gap wrap' }, [
        playBtn,
        pauseBtn,
        exitBtn,
      ]),
      h('div', { class: 'row gap wrap' }, [checkpointBtn, restoreBtn]),
      h('div', { class: 'stat-grid small' }, [
        h('div', { class: 'stat' }, h('span', { text: 'Collectibles' }), h('strong', { text: String(pickups) })),
        h('div', { class: 'stat' }, h('span', { text: 'Score' }), scoreValue),
        h('div', { class: 'stat' }, h('span', { text: 'Best' }), bestValue),
        h('div', { class: 'stat' }, h('span', { text: 'Mode' }), h('strong', { text: game.active ? 'Playing' : 'Studio' })),
        h('div', { class: 'stat' }, h('span', { text: 'Avatar' }), h('strong', { text: anyCharacter()?.params?.name || 'Explorer' })),
      ]),
    ),
  );

  const spawnReadout = h('span', { class: 'muted tiny' });
  const spawnSelect = h('select', {
    class: 'select',
    'aria-label': 'Active spawn point',
    onchange: (event) => {
      if (!app.project) return;
      const game = { ...(app.project.game || {}) };
      game.spawnIndex = Number(event.target.value) || 0;
      game.spawn = configuredSpawn(game) || undefined;
      app.project.game = game;
      commit('Select spawn point');
      refreshSpawn();
    },
  });
  const refreshSpawn = () => {
    const game = app.project?.game || {};
    const stored = normaliseSpawnPoints(game.spawns);
    const legacy = !stored.length ? normaliseSpawn(game.spawn) : null;
    const points = legacy ? [{ name: 'Spawn 1', spawn: legacy }] : stored;
    const point = activeSpawnPoint(game);
    clear(spawnSelect);
    if (points.length) {
      spawnSelect.disabled = false;
      points.forEach((entry, index) => {
        spawnSelect.append(h('option', { value: index, selected: index === activeSpawnIndex(game), text: entry.name }));
      });
    } else {
      spawnSelect.disabled = true;
      spawnSelect.append(h('option', { value: 0, text: 'No spawn points' }));
    }
    spawnReadout.textContent = point
      ? `${point.name}: ${spawnLabel(point.spawn)} · ${points.length} point${points.length === 1 ? '' : 's'}`
      : 'Automatic (scene character or camera target)';
    syncSpawnMarker(view.world, point?.spawn || null);
  };
  const storeSpawn = (point, { add = false } = {}) => {
    if (!app.project) return;
    const next = normaliseSpawn(point);
    if (!next) return toast('That spawn position is not valid.', 'error');
    const game = { ...(app.project.game || {}) };
    const points = normaliseSpawnPoints(game.spawns);
    // Adopt a legacy single spawn before adding, so the first Add preserves it.
    const legacy = !points.length ? normaliseSpawn(game.spawn, null) : null;
    if (legacy) points.push({ name: 'Spawn 1', spawn: legacy });
    if (add) {
      if (points.length >= SPAWN_POINTS_MAX) return toast(`At most ${SPAWN_POINTS_MAX} spawn points.`, 'info');
      points.push({ name: `Spawn ${points.length + 1}`, spawn: next });
      game.spawnIndex = points.length - 1;
    } else if (points.length) {
      const index = activeSpawnIndex(game);
      points[index] = { ...points[index], spawn: next };
      game.spawnIndex = index;
    } else {
      points.push({ name: 'Spawn 1', spawn: next });
      game.spawnIndex = 0;
    }
    game.spawns = points;
    game.spawn = configuredSpawn(game) || next;
    app.project.game = game;
    commit(add ? 'Add spawn point' : 'Spawn point');
    refreshSpawn();
    toast(`${add ? 'Added' : 'Set'} spawn ${spawnLabel(next)}.`, 'success', 2400);
  };
  const pointFromSelection = () => {
    const selected = app.selection[0];
    if (!selected) {
      toast('Select an object or character first.', 'info');
      return null;
    }
    selected.updateWorldMatrix(true, false);
    const point = new THREE.Vector3();
    selected.getWorldPosition(point);
    return [point.x, point.y, point.z];
  };
  const pointFromView = () => {
    const target = view.controls?.target || new THREE.Vector3();
    return [target.x, target.y, target.z];
  };
  panel.appendChild(
    section(
      'Spawn points',
      [
        spawnSelect,
        h('div', { class: 'row gap wrap' }, [
          btn('Set from selection', () => {
            const point = pointFromSelection();
            if (point) storeSpawn(point);
          }, { icon: '⌖' }),
          btn('Set from view', () => storeSpawn(pointFromView()), { icon: '◎' }),
          btn('Add from view', () => storeSpawn(pointFromView(), { add: true }), { icon: '＋' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Rename', () => {
            const game = app.project?.game || {};
            const points = normaliseSpawnPoints(game.spawns);
            if (!points.length) return;
            const index = activeSpawnIndex(game);
            const name = prompt('Spawn point name', points[index].name);
            if (name == null) return;
            points[index] = { ...points[index], name: String(name).trim().slice(0, 40) || points[index].name };
            app.project.game = { ...game, spawns: points };
            commit('Rename spawn point');
            refreshSpawn();
          }, { icon: '✎' }),
          btn('Remove', () => {
            const game = { ...(app.project?.game || {}) };
            let points = normaliseSpawnPoints(game.spawns);
            const legacy = !points.length ? normaliseSpawn(game.spawn) : null;
            if (!points.length && !legacy) return;
            if (legacy) points = [{ name: 'Spawn 1', spawn: legacy }];
            points.splice(activeSpawnIndex(game), 1);
            if (!points.length) {
              delete game.spawns;
              delete game.spawn;
              delete game.spawnIndex;
            } else {
              game.spawns = points;
              game.spawnIndex = Math.min(activeSpawnIndex(game), points.length - 1);
              game.spawn = configuredSpawn(game) || undefined;
            }
            app.project.game = game;
            commit('Remove spawn point');
            refreshSpawn();
          }, { icon: '−' }),
          btn('Clear all', () => {
            const game = { ...(app.project?.game || {}) };
            if (!game.spawns?.length && !game.spawn) return;
            delete game.spawns;
            delete game.spawn;
            delete game.spawnIndex;
            app.project.game = game;
            commit('Clear spawn points');
            refreshSpawn();
            toast('Spawn reset to automatic.', 'info');
          }, { icon: '○' }),
        ]),
        h('p', { class: 'muted tiny' }, spawnReadout),
        h('p', { class: 'muted tiny', text: 'Play and the exported game use the active point. A marker shows it in this mode.' }),
      ],
      { open: true },
    ),
  );

  const storeGameSettings = (patch, label, commitChange = false) => {
    if (!app.project) return;
    const settings = normaliseGameSettings({ ...app.project.game?.settings, ...patch });
    app.project.game = { ...(app.project.game || {}), settings };
    if (commitChange) commit(label);
  };
  const gameSettings = normaliseGameSettings(app.project?.game?.settings);
  panel.appendChild(
    section(
      'Game settings',
      [
        slider({
          label: 'Look sensitivity',
          min: 0.4,
          max: 2,
          step: 0.05,
          value: gameSettings.lookSensitivity,
          format: (v) => `×${Number(v).toFixed(2)}`,
          onInput: (v) => storeGameSettings({ lookSensitivity: v }, 'Look sensitivity'),
          onChange: (v) => storeGameSettings({ lookSensitivity: v }, 'Look sensitivity', true),
        }),
        toggle({
          label: 'Show control hints',
          checked: gameSettings.showHints,
          onChange: (v) => storeGameSettings({ showHints: v }, 'Control hints', true),
        }),
        toggle({
          label: 'Sound cues',
          checked: gameSettings.sound,
          onChange: (v) => storeGameSettings({ sound: v }, 'Game sound', true),
        }),
        h('p', { class: 'muted tiny', text: 'These controls apply when Play starts and are baked into the next export.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Build a challenge',
      [
        h('label', { class: 'field compact' }, h('span', { class: 'field-label', text: 'Collectible type' }), h(
          'select',
          { class: 'select', id: 'collectible-type' },
          Object.values(COLLECTIBLE_TYPES).map((type) => h('option', { value: type.id, text: `${type.label} · ${type.score}` })),
        )),
        btn('Tag selection as collectible', () => {
          const type = document.querySelector('#collectible-type')?.value || 'signal';
          const res = tagSelectionAsPickup(true, type);
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '◇' }),
        btn('Untag selection', () => {
          const res = tagSelectionAsPickup(false);
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '○' }),
        btn('Spawn collectible ring', () => {
          const type = document.querySelector('#collectible-type')?.value || 'signal';
          const res = spawnPickupRing(6, 4.2, type);
          toast(res.message, 'success');
        }, { icon: '⟳' }),
        btn('Tag moving platform', () => {
          const res = tagSelectionAsMovingPlatform({ axis: 'x', amplitude: 2, speed: 0.35 });
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '↔' }),
        slider({
          label: 'Pickup radius',
          min: PICKUP_RADIUS_MIN,
          max: PICKUP_RADIUS_MAX,
          step: 0.05,
          value: pickupRadius(app.project?.game?.pickupRadius ?? PICKUP_RADIUS_DEFAULT),
          format: (v) => `${Number(v).toFixed(2)} m`,
          onInput: (v) => {
            if (!app.project) return;
            app.project.game = { ...(app.project.game || {}), pickupRadius: pickupRadius(v) };
          },
          onChange: (v) => {
            if (!app.project) return;
            app.project.game = { ...(app.project.game || {}), pickupRadius: pickupRadius(v) };
            commit('Pickup radius');
            toast(`Pickup radius ${pickupRadius(v).toFixed(2)} m.`, 'success', 1800);
          },
        }),
        h('p', { class: 'muted tiny', text: 'Any prop, crystal or scanned mesh can become a collectible. The radius applies to Play and the exported game.' }),
      ],
      { open: true },
    ),
  );

  const budgetLine = h('p', { class: 'muted tiny game-export-budget', text: 'No export budget checked yet.' });
  const runGameExport = async (offline = false) => {
    toast(offline ? 'Embedding the pinned runtime…' : 'Baking scene and controller…', 'info', 2600);
    try {
      const result = await exportGameHTML({
        filename: offline ? 'tgg-game-offline.html' : 'tgg-game.html',
        offline,
        confirmWarnings: (warnings, budget) => {
          const label = formatGameBudget(budget);
          budgetLine.textContent = label;
          return window.confirm(
            `${warnings.length} export warning${warnings.length === 1 ? '' : 's'}:\n\n${warnings.slice(0, 4).join('\n')}\n\n${label}\n\nContinue?`,
          );
        },
      });
      if (result.cancelled) {
        toast('Export cancelled.', 'info', 2500);
        return;
      }
      const warnings = result.warnings || [];
      budgetLine.textContent = formatGameBudget(result.budget);
      toast(
        offline
          ? `Offline game exported (${(result.size / 1e6).toFixed(1)} MB, runtime embedded).`
          : `Game exported (${result.pickups} collectibles, ${(result.size / 1e6).toFixed(1)} MB). ${formatExportReport(result)}`,
        warnings.length ? 'info' : 'success',
        warnings.length ? 10000 : 7000,
      );
    } catch (err) {
      toast(`Export failed: ${err.message}`, 'error', 6000);
    }
  };
  panel.appendChild(
    section(
      'Ship the game',
      [
        btn('Check export budget', async () => {
          toast('Building export budget…', 'info', 1800);
          try {
            const built = await buildGameGLB();
            const gate = gameExportGate(built);
            const label = formatGameBudget(gate.budget);
            budgetLine.textContent = gate.allowed ? label : `Blocked: ${gate.blockers[0]}`;
            toast(
              gate.allowed
                ? `${label}${gate.warnings.length ? ` · ${gate.warnings.length} warning(s)` : ''}`
                : gate.blockers[0],
              gate.allowed ? 'info' : 'error',
              7000,
            );
          } catch (err) {
            budgetLine.textContent = `Budget check failed: ${err.message}`;
            toast(`Budget check failed: ${err.message}`, 'error', 6000);
          }
        }, { icon: '▦' }),
        btn('Export standalone HTML', () => runGameExport(false), { icon: '⇩', variant: 'primary' }),
        btn('Export offline HTML', () => runGameExport(true), { icon: '⇩⛁' }),
        btn('Save game to library', async () => {
          try {
            const snapshot = serializeWorld();
            const asset = await saveAsset({
              kind: 'game',
              name: `${app.project?.name || 'TGG'} Game`,
              payload: { film: snapshot.film, env: snapshot.env, objects: snapshot.objects, camera: snapshot.camera },
              tags: ['game', `${countPickups()} pickups`],
            });
            toast(`Saved "${asset.name}".`, 'success');
          } catch (err) {
            toast(err.message, 'error');
          }
        }, { icon: '❒' }),
        budgetLine,
        h('p', { class: 'muted tiny', text: 'The exported HTML embeds your scene as GLB and a compact controller. It runs from any static host.' }),
      ],
      { open: true },
    ),
  );

  panel.appendChild(
    section(
      'Controls',
      [
        h('div', { class: 'shortcut-grid compact' }, [
          ['WASD / arrows', 'Move'],
          ['Shift', 'Run'],
          ['Space', 'Jump'],
          ['Drag', 'Orbit camera'],
          ['P', 'Pause / resume'],
          ['Esc', 'Exit play'],
        ].map(([key, label]) => h('div', { class: 'shortcut-row' }, h('kbd', { text: key }), h('span', { text: label })))),
      ],
      { open: false },
    ),
  );

  refreshSpawn();
  syncPlayState();
  const offSpawn = on('project:loaded', () => {
    refreshSpawn();
    syncPlayState();
  });
  const offStart = on('game:start', syncPlayState);
  const offStop = on('game:stop', syncPlayState);
  const offPause = on('game:pause', syncPlayState);
  const offCheckpoint = on('game:checkpoint', syncPlayState);
  const offWin = on('game:won', syncPlayState);
  return () => {
    offSpawn?.();
    offStart?.();
    offStop?.();
    offPause?.();
    offCheckpoint?.();
    offWin?.();
    detachSpawnMarker();
  };
}

/* ------------------------------------------------------------------ *
 * Library
 * ------------------------------------------------------------------ */

import { ASSET_SORTS, assetTagOptions, filterLibraryAssets, paginateLibraryAssets, sortLibraryAssets, thumbnailGlyph } from '../assets/catalog.js';
import { parseAssetTags } from '../assets/asset-metadata.js';
import { libraryQuotaReport } from '../assets/library-storage.js';

let refreshVfxProbes = () => {};
let vfxProbeListener = false;

function buildLibraryPanel(panel) {
  const grid = h('div', { class: 'library-grid' });
  const countEl = h('span', { class: 'muted tiny library-count', text: 'Loading assets…' });
  const quotaEl = h('span', { class: 'muted tiny library-quota', text: 'Storage…' });
  let query = '';
  let kind = '';
  let tag = '';
  let sort = 'newest';
  let page = 1;
  let loaded = [];
  const tagSelect = h('select', { class: 'select', 'aria-label': 'Filter assets by tag' });
  const refreshTags = () => {
    const tags = assetTagOptions(loaded);
    if (tag && !tags.includes(tag)) tag = '';
    clear(tagSelect);
    tagSelect.append(
      h('option', { value: '', selected: !tag, text: 'All tags' }),
      ...tags.map((value) => h('option', { value, selected: value === tag, text: value })),
    );
  };
  const searchInput = h('input', {
    type: 'search',
    class: 'input',
    placeholder: 'Search name, tag or project…',
    oninput: debounce((e) => {
      query = e.target.value;
      page = 1;
      load();
    }, 200),
  });
  const kindSelect = h(
    'select',
    { class: 'select', onchange: (e) => { kind = e.target.value; page = 1; load(); } },
    [
      { value: '', label: 'All kinds' },
      { value: 'character', label: 'Characters' },
      { value: 'pose', label: 'Poses' },
      { value: 'object', label: 'Objects' },
      { value: 'scan', label: 'Scans' },
      { value: 'clip', label: 'Clips' },
      { value: 'film', label: 'Films' },
      { value: 'video', label: 'Renders' },
    ].map((o) => h('option', { value: o.value }, o.label)),
  );
  const sortSelect = h(
    'select',
    {
      class: 'select',
      'aria-label': 'Sort assets',
      onchange: (e) => {
        sort = e.target.value;
        page = 1;
        applyFilters();
      },
    },
    ASSET_SORTS.map((option) => h('option', { value: option.value, text: option.label })),
  );
  const clearFilters = () => {
    query = '';
    kind = '';
    tag = '';
    sort = 'newest';
    page = 1;
    searchInput.value = '';
    kindSelect.value = '';
    tagSelect.value = '';
    sortSelect.value = 'newest';
    load();
  };
  const pageLabel = h('span', { class: 'library-page-label', text: '1 / 1' });
  const pagePrev = h('button', { type: 'button', class: 'btn ghost', onclick: () => { page = Math.max(1, page - 1); applyFilters(); } }, '‹ Previous');
  const pageNext = h('button', { type: 'button', class: 'btn ghost', onclick: () => { page += 1; applyFilters(); } }, 'Next ›');
  const pager = h('div', { class: 'library-pager', hidden: true }, pagePrev, pageLabel, pageNext);
  const renderItems = (items, filteredCount = items.length) => {
    clear(grid);
    if (!items.length) {
      const filtered = loaded.length > 0 && filteredCount === 0;
      const box = emptyState(
        filtered ? 'No assets match these filters.' : 'Nothing saved yet.',
        filtered ? 'Clear the filters or search for a different asset.' : 'Save characters, poses, props, clips, films and renders to reuse them across projects.',
      );
      if (filtered) box.append(h('button', { type: 'button', class: 'btn ghost', onclick: clearFilters }, 'Clear filters'));
      grid.appendChild(box);
      return;
    }
    items.forEach((asset) => {
      const thumb = h('div', { class: 'asset-thumb' });
      const glyph = () => h('span', { class: 'asset-glyph', text: thumbnailGlyph(asset) });
      if (asset.thumb) {
        const image = h('img', { src: asset.thumb, alt: asset.name });
        image.addEventListener('error', () => image.replaceWith(glyph()), { once: true });
        thumb.append(image);
      } else thumb.append(glyph());
      thumb.append(h('span', { class: 'asset-kind', text: asset.kind }));
      grid.appendChild(
        h(
          'div',
          { class: 'asset-card' },
          thumb,
          h(
            'div',
            { class: 'asset-meta' },
            h('strong', { text: asset.name }),
            h('span', { class: 'muted tiny', text: new Date(asset.createdAt).toLocaleDateString() }),
            h('span', { class: 'muted tiny', text: asset.provenance?.projectName ? `${asset.provenance.source} · ${asset.provenance.projectName}` : asset.provenance?.source || 'Unknown source' }),
          ),
          h(
            'div',
            { class: 'asset-actions' },
            h('button', {
              type: 'button',
              class: 'mini-btn',
              onclick: async () => {
                const res = await applyAsset(asset);
                toast(res.message, res.ok ? 'success' : 'error');
              },
            }, asset.kind === 'video' ? 'Download' : 'Insert'),
                          iconBtn('✎', 'Rename asset and edit tags', async () => {
                const name = prompt('Asset name', asset.name);
                if (name == null) return;
                const tags = prompt('Tags, separated by commas', (asset.tags || []).join(', '));
                if (tags == null) return;
                const res = await updateAssetMetadata(asset.id, { name, tags: parseAssetTags(tags) });
                toast(res.message, res.ok ? 'success' : 'error');
                if (res.ok) load();
              }),
              iconBtn('⧉', 'Duplicate asset', async () => {
                const res = await duplicateAsset(asset.id);
                toast(res.message, res.ok ? 'success' : 'error');
                if (res.ok) load();
              }),
              iconBtn('⌫', 'Delete asset', async () => {
                if (!confirm(`Delete "${asset.name}" from the library?`)) return;
                await deleteAsset(asset.id);
                toast('Asset deleted.', 'info');
                load();
              }),
          ),
        ),
      );
    });
  };

  const applyFilters = () => {
    const filtered = sortLibraryAssets(filterLibraryAssets(loaded, { query, kind, tag }), sort);
    const paged = paginateLibraryAssets(filtered, { page });
    page = paged.page;
    renderItems(paged.items, filtered.length);
    const noun = `asset${loaded.length === 1 ? '' : 's'}`;
    countEl.textContent = filtered.length
      ? `${paged.from}–${paged.to} of ${filtered.length}${filtered.length === loaded.length ? '' : ` (${loaded.length} total)`} ${noun}`
      : `0 of ${loaded.length} ${noun}`;
    pageLabel.textContent = `${paged.page} / ${paged.pages}`;
    pager.hidden = paged.pages <= 1;
    pagePrev.disabled = paged.page <= 1;
    pageNext.disabled = paged.page >= paged.pages;
  };

  tagSelect.addEventListener('change', () => {
    tag = tagSelect.value;
    page = 1;
    applyFilters();
  });

  const showLibraryError = (err) => {
    clear(grid);
    pager.hidden = true;
    grid.appendChild(
      h(
        'div',
        { class: 'empty library-error' },
        h('p', { text: 'Library unavailable.' }),
        h('span', { text: err?.message || 'The library could not be read.' }),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => load() }, 'Retry'),
      ),
    );
    countEl.textContent = 'Storage error';
    toast(`Library unavailable: ${err?.message || 'storage error'}`, 'error', 7000, { label: 'Retry', onClick: () => load() });
  };

  const load = async () => {
    countEl.textContent = 'Loading…';
    try {
      loaded = await listAssets();
      ui.library.items = loaded;
      refreshTags();
      applyFilters();
      try {
        const report = await libraryQuotaReport(loaded);
        if (panel.isConnected) quotaEl.textContent = report.label;
      } catch {
        if (panel.isConnected) quotaEl.textContent = 'Storage estimate unavailable';
      }
    } catch (err) {
      loaded = [];
      page = 1;
      showLibraryError(err);
    }
  };

  panel.appendChild(
    h(
      'div',
      { class: 'library-toolbar' },
      searchInput,
      kindSelect,
      tagSelect,
      sortSelect,
      h('div', { class: 'row gap wrap' }, [
        btn('Import pack', () => {
          const input = h('input', {
            type: 'file',
            accept: '.json,application/json',
            style: 'display:none',
            onchange: async (e) => {
              const [file] = e.target.files || [];
              if (!file) return;
              try {
                const res = await importLibraryPackJSON(await file.text());
                toast(res.message, res.ok ? 'success' : 'error', 6000);
                if (res.imported) load();
              } finally {
                e.target.value = '';
              }
            },
          });
          input.click();
        }, { icon: '⇪' }),
        btn('Export pack', async () => {
          const res = await exportLibraryJSON();
          toast(res.message || 'Library export failed.', res.ok ? 'success' : 'error', 5200);
        }, { icon: '⇩' }),
      ]),
    ),
  );

  panel.appendChild(
    section(
      'Save to library',
      [
        h('div', { class: 'row gap wrap' }, [
          btn('Current selection', async () => {
            const res = await saveSelectionAsAsset(currentCharacter() ? 'character' : 'object');
            toast(res.message, res.ok ? 'success' : 'error');
            if (res.ok) load();
          }, { icon: '＋' }),
          btn('Active clip', async () => {
            const res = await saveClipAsset();
            toast(res.message, res.ok ? 'success' : 'error');
            if (res.ok) load();
          }, { icon: '▶' }),
          btn('Film', async () => {
            const res = await saveFilmAsset();
            toast(res.message, res.ok ? 'success' : 'error');
            if (res.ok) load();
          }, { icon: '▤' }),
        ]),
      ],
      { open: true },
    ),
  );

  panel.appendChild(h('div', { class: 'library-meta' }, countEl, quotaEl, btn('Refresh', load, { icon: '↻' })));
  panel.appendChild(pager);
  panel.appendChild(grid);
  const offLibrary = on('library:changed', () => {
    if (panel.isConnected) load();
  });
  load();
  return offLibrary;
}

/* ------------------------------------------------------------------ *
 * AI
 * ------------------------------------------------------------------ */

function buildAiPanel(panel) {
  if (!ui.ai.messages.length) {
    ui.ai.messages.push({
      role: 'assistant',
      text: 'I am the TGG director. Describe a world, a character, a look, a shot or a game and I will build it in this scene. Try “a neon cyberpunk stage with a dancer and sparks”.',
      local: true,
    });
  }
  let pendingPlan = null;

  const chat = h('div', { class: 'ai-chat' });
  const statusRow = h(
    'div',
    { class: 'provider-row' },
    h('span', { class: `provider-dot ${providerReady() ? 'ready' : 'offline'}` }),
    h('span', { class: 'provider-label', text: providerStatus() }),
    iconBtn('⚙', 'AI settings', () => openSettings()),
  );
  const composer = h('textarea', {
    class: 'input textarea ai-input',
    rows: 2,
    placeholder: 'Describe what to build…',
    onkeydown: (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        submit();
      }
    },
  });
  const sendBtn = btn('Build', () => submit(), { icon: '✧', variant: 'primary' });
  const autoToggle = toggle({
    label: 'Auto-apply plans',
    checked: app.ai.autoApply !== false,
    onChange: (v) => {
      app.ai.autoApply = v;
      saveAiPrefs();
    },
  });

  function renderChat() {
    clear(chat);
    ui.ai.messages.forEach((msg) => {
      chat.appendChild(
        h(
          'div',
          { class: `ai-message ${msg.role === 'user' ? 'user' : 'assistant'}` },
          h('span', { class: 'ai-author', text: msg.role === 'user' ? 'YOU' : 'TGG DIRECTOR' }),
          h('p', { text: msg.text }),
          msg.meta ? h('span', { class: 'ai-meta', text: msg.meta }) : null,
        ),
      );
    });
    if (ui.ai.busy) {
      chat.appendChild(h('div', { class: 'ai-thinking' }, h('i'), h('i'), h('i'), h('span', { text: 'Directing…' })));
    }
    if (pendingPlan && !ui.ai.autoApply) {
      chat.appendChild(
        h(
          'div',
          { class: 'ai-pending' },
          h('strong', { text: `${pendingPlan.ops.length} operations ready` }),
          h('div', { class: 'row gap wrap' }, [
            btn('Apply plan', async () => {
              const result = await runOps(pendingPlan.ops, { source: 'AI' });
              ui.ai.messages.push({ role: 'assistant', text: `Applied ${result.applied} operations. ${result.messages.join(' · ')}`, meta: 'PLAN APPLIED' });
              pendingPlan = null;
              renderChat();
            }, { variant: 'primary', icon: '✓' }),
            btn('Discard', () => {
              pendingPlan = null;
              renderChat();
            }, { icon: '✕' }),
          ]),
        ),
      );
    }
    chat.scrollTop = chat.scrollHeight;
  }

  async function submit() {
    const prompt = composer.value.trim();
    if (!prompt || ui.ai.busy) return;
    composer.value = '';
    ui.ai.messages.push({ role: 'user', text: prompt });
    ui.ai.busy = true;
    renderChat();
    try {
      const plan = await planScene(prompt);
      if (app.ai.autoApply === false) {
        pendingPlan = plan;
        ui.ai.messages.push({
          role: 'assistant',
          text: plan.reply,
          meta: plan.local ? 'LOCAL DIRECTOR · PREVIEW' : 'AI DIRECTOR · PREVIEW',
        });
      } else {
        const result = await runOps(plan.ops || [], { source: 'AI' });
        ui.ai.messages.push({
          role: 'assistant',
          text: `${plan.reply}${result.messages.length ? `\n\n${result.messages.join(' · ')}` : ''}`,
          meta: `${plan.local ? 'LOCAL DIRECTOR' : 'AI DIRECTOR'} · ${result.applied} OPS APPLIED`,
        });
      }
    } catch (err) {
      ui.ai.messages.push({
        role: 'assistant',
        text: `The director hit a problem: ${err.message || err}. The local engine still works — check Settings if you expected a provider.`,
        meta: 'ERROR',
      });
    } finally {
      ui.ai.busy = false;
      renderChat();
    }
  }

  panel.appendChild(statusRow);
  panel.appendChild(h('div', { class: 'ai-context' }, h('span', { class: 'muted tiny', text: appContextSummary() })));
  panel.appendChild(chat);
  panel.appendChild(
    h('div', { class: 'ai-suggestions' },
      ['Neon cyberpunk stage with a dancer', 'A short film about a midnight chase', 'Set up a collectible game level', 'A desert photoshoot with embers']
        .map((s) => h('button', { type: 'button', class: 'suggestion-chip', text: s, onclick: () => {
          composer.value = s;
          submit();
        } })),
    ),
  );
  panel.appendChild(h('div', { class: 'ai-composer' }, composer, h('div', { class: 'ai-composer-actions' }, autoToggle, sendBtn)));
  panel.appendChild(
    h('div', { class: 'row gap wrap ai-footer' },
      btn('Clear chat', () => {
        ui.ai.messages = [];
        renderChat();
        mountModePanel(panel.closest('.mode-panel') || document.getElementById('mode-panel'), 'ai');
      }, { icon: '⌫' }),
      btn('New project', async () => {
        const { openProjectTemplates } = await import('./new-project.js');
        openProjectTemplates();
      }, { icon: '＋' }),
    ),
  );
  renderChat();
}

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */
