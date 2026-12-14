/**
 * Persistent panels: Universe outliner, context inspector, animation timeline
 * and the film strip. All panels read the live Three.js scene and app state.
 */
import * as THREE from 'three';
import { app, commit, emit, on, setSelection } from '../core/state.js';
import { view, frameObject } from '../core/scene.js';
import { addAudioCue } from '../anim/audio-cues.js';
import { motionTakeReceipt } from '../anim/motion-take-receipt.mjs';
import {
  alignSelection,
  applyModifier,
  createEmptyGroup,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  setObjectParent,
  ungroupSelection,
} from '../create/modeler.js';
import {
  DEFAULT_TERRAIN_LAYERS,
  isTerrain,
  optimizeTerrainForMobile,
  regenerateTerrain,
  sculptTerrain,
  setTerrainBrush,
  setTerrainLayers,
  setTerrainLayerTextures,
  setTerrainLodMode,
  setTerrainSculptActive,
  smoothTerrain,
  terrainBrush,
  terrainLodReport,
  terrainStats,
  TERRAIN_PRESETS,
} from '../create/terrain.js';
import {
  clearTerrainNormalMap,
  setTerrainNormalMap,
  setTerrainNormalScale,
  TERRAIN_NORMAL_RESOLUTIONS,
  terrainNormalReport,
} from '../create/terrain-normal.js';
import { setSculptActive } from '../create/sculpt.js';
import { applyLightSettings, clearSpotCookie, setSpotCookie, spotCookieInfo } from '../create/lights.js';
import { applyShadowSettings, cascadeSplits, shadowSettings } from '../create/shadow-settings.js';
import { activeCameraConfig, addCamera, captureCameraView, deleteCamera, listCameras, updateCamera } from '../core/cameras.js';
import {
  MATERIAL_PRESETS,
  TEXTURE_SLOTS,
  clearMaterialTextures,
  physicalMaterialFrom,
  presetMaterial,
  readTextureFile,
  setMaterialTexture,
  textureMemoryReport,
  updateMaterialFromDesc,
} from '../create/materials.js';
import { formatCompressionReport, textureCompressionReport } from '../create/texture-compression.js';
import { currentRenderProfile } from '../create/render-profiles.js';
import { buildTextureAtlas } from '../create/texture-atlas.js';
import { downloadBlob, downloadDataUrl } from '../scan/capture.js';
import { sanitizeFilename } from '../core/files.js';
import { exportCharacterGLB, exportGLB, formatExportReport } from '../assets/io.js';
import { formatValidation, validateObject3D } from '../assets/validate.js';
import { saveAsset, saveSelectionAsAsset, saveCharacterAsset, savePoseAsset } from '../assets/library.js';
import { createEffectAsset } from '../vfx/effect-assets.js';
import { createMaterialAsset, proceduralMaterial, proceduralStyleList } from '../create/material-assets.js';
import { updateVfx, VFX_PRESETS } from '../vfx/particles.js';
import { ENV_PRESETS } from '../vfx/environment.js';
import {
  player,
  addClipLayer,
  addPoseKeys,
  addTransformKeys,
  addMarker,
  applyAt,
  clearLoopRegion,
  clipLayers,
  clipMarkers,
  clipTrackGroups,
  copySelectedKeys,
  createEmptyClip,
  cameraShakeState,
  deleteKeyAt,
  deleteSelectedKeys,
  ensureProjectClips,
  isKeySelected,
  keyCameraTrack,
  keyShaderTrack,
  keyVfxTrack,
  KEY_EASINGS,
  loopRegion,
  mirrorBoneTracks,
  pasteKeys,
  removeClipLayer,
  toggleCameraShake,
  removeMarker,
  renameTrackGroup,
  sampleTrack,
  seek,
  shaderParamValue,
  selectTimelineKey,
  selectedKeyCount,
  setActiveClip,
  setClipDuration,
  setClipLayerMuted,
  setClipLayerMode,
  setClipLayerWeight,
  setLoopRegion,
  setSelectedKeyEasing,
  setTimelineSnap,
  stop as stopPlayback,
  syncClip,
  TIMELINE_SNAP_OPTIONS,
  togglePlay,
  vfxParamValue,
} from '../anim/timeline.js';
import { cameraTrackValue } from '../anim/camera-track.js';
import { SHADER_TRACK_PARAMS, SHADER_TRACK_RANGES } from '../anim/shader-track.js';
import { VFX_TRACK_PARAMS, VFX_TRACK_RANGES } from '../anim/vfx-track.js';
import {
  activeFilm,
  addShot,
  ensureFilm,
  filmDuration,
  moveShot,
} from '../film/storyboard.js';
import { director, initDirector, playShot, previewShot, stopFilm } from '../film/director.js';
import { recordFilm, saveRecording } from '../film/recorder.js';
import { ui } from './state.js';
import { toast } from './toast.js';
import {
  h,
  clear,
  btn,
  iconBtn,
  section,
  slider,
  colorField,
  selectField,
  textField,
  toggle,
  emptyState,
  formatTime,
  chip,
  debounce,
  openFilePicker,
} from './dom.js';
import { openMocapStudio } from './studios.js';

/* ------------------------------------------------------------------ *
 * Outliner
 * ------------------------------------------------------------------ */

const expandedOutliner = new Set();

function outlinerChildren(object) {
  return (object.children || []).filter((child) => !child.userData?.helper);
}

export function renderOutliner() {
  const el = document.getElementById('outliner');
  if (!el) return;
  const hadFocus = el.contains(document.activeElement);
  clear(el);
  const objects = view.world?.children.filter((o) => !o.userData?.helper) || [];
  if (!objects.length) {
    el.appendChild(emptyState('Your universe is empty.', 'Add a character or primitive to begin.'));
  } else {
    const list = h('div', { class: 'outliner-list' });
    const rows = [];
    const focusRow = (index) => {
      if (index < 0 || index >= rows.length) return;
      setSelection([rows[index].obj]);
    };
    const appendRow = (obj, depth = 0) => {
      const index = rows.length;
      const selected = app.selection.includes(obj);
      const type = objectType(obj);
      const children = outlinerChildren(obj);
      const expanded = expandedOutliner.has(obj.userData?.id);
      const row = h(
        'div',
        {
          class: `outliner-row ${selected ? 'selected' : ''}`,
          role: 'button',
          tabindex: '0',
          'data-object-id': obj.userData?.id || '',
          style: { paddingLeft: `${8 + depth * 14}px` },
          onclick: (event) => {
            if (event.shiftKey || event.metaKey || event.ctrlKey) {
              const exists = app.selection.includes(obj);
              setSelection(exists ? app.selection.filter((o) => o !== obj) : [...app.selection, obj]);
            } else setSelection([obj]);
          },
          ondblclick: () => frameObject(obj),
          onkeydown: (event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusRow(index + 1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              focusRow(index - 1);
            } else if (event.key === 'Home') {
              event.preventDefault();
              focusRow(0);
            } else if (event.key === 'End') {
              event.preventDefault();
              focusRow(rows.length - 1);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              frameObject(obj);
            }
          },
        },
        children.length
          ? h(
              'button',
              {
                type: 'button',
                class: 'outliner-twist',
                title: expanded ? 'Collapse' : 'Expand',
                onclick: (event) => {
                  event.stopPropagation();
                  if (expanded) expandedOutliner.delete(obj.userData.id);
                  else expandedOutliner.add(obj.userData.id);
                  renderOutliner();
                },
              },
              expanded ? '▾' : '▸',
            )
          : h('span', { class: 'outliner-twist-spacer' }),
        h('span', { class: `outliner-icon ${type.key}`, text: type.icon }),
        h('span', { class: 'outliner-name', text: obj.name || type.label }),
        type.badge ? h('span', { class: 'outliner-badge', text: type.badge }) : null,
        h(
          'button',
          {
            class: `outliner-eye ${obj.visible ? '' : 'off'}`,
            type: 'button',
            title: obj.visible ? 'Hide' : 'Show',
            onclick: (event) => {
              event.stopPropagation();
              obj.visible = !obj.visible;
              commit(obj.visible ? 'Show object' : 'Hide object');
              renderOutliner();
            },
          },
          obj.visible ? '◉' : '○',
        ),
      );
      list.appendChild(row);
      rows.push({ row, obj });
      if (children.length > 1) {
        row.appendChild(h('span', { class: 'outliner-count', text: String(children.length) }));
      }
      if (expanded) children.forEach((child) => appendRow(child, depth + 1));
    };
    objects.forEach((obj) => appendRow(obj, 0));
    el.appendChild(list);
    if (hadFocus) {
      const selectedId = app.selection[0]?.userData?.id;
      const rowsById = [...list.querySelectorAll('.outliner-row')];
      ((selectedId && rowsById.find((row) => row.dataset.objectId === selectedId)) || rowsById[0])?.focus({ preventScroll: true });
    }
  }
  const groupResult = (result) => {
    toast(result.message, result.ok ? 'success' : 'info', 1800);
    renderOutliner();
  };
  el.appendChild(
    h(
      'div',
      { class: 'outliner-foot outliner-foot-groups' },
      btn('Group', () => groupResult(groupSelection()), { icon: '▤', disabled: app.selection.length < 1 }),
      btn('Collection', () => {
        const group = createEmptyGroup();
        toast(`Created ${group.name}.`, 'success', 1600);
        renderOutliner();
      }, { icon: '▥' }),
      btn('Ungroup', () => groupResult(ungroupSelection()), { icon: '⇱', disabled: !app.selection.some((o) => o.isGroup) }),
    ),
  );
  el.appendChild(
    h(
      'div',
      { class: 'outliner-foot' },
      btn('Duplicate', () => {
        duplicateSelection();
        renderOutliner();
      }, { icon: '⧉', disabled: !app.selection.length }),
      btn('Delete', () => {
        const count = deleteSelection();
        if (count) toast(`${count} object${count === 1 ? '' : 's'} deleted.`, 'info', 1600);
      }, { icon: '⌫', disabled: !app.selection.length }),
    ),
  );
  el.appendChild(
    h('div', { class: 'outliner-summary' }, h('span', { text: `${objects.length} root objects` }), h('span', { text: `${app.characters.size} characters` })),
  );
}

function objectType(obj) {
  if (obj.userData?.characterInstance) return { key: 'character', icon: '☺', label: 'Character', badge: 'RIG' };
  if (obj.isPoints) return { key: 'vfx', icon: '✦', label: 'VFX', badge: 'FX' };
  if (obj.isLight) return { key: 'light', icon: '☀', label: 'Light' };
  if (obj.userData?.terrain) return { key: 'terrain', icon: '◒', label: 'Terrain', badge: 'TERRAIN' };
  if (obj.userData?.scan) return { key: 'scan', icon: '◎', label: 'Scan', badge: 'SCAN' };
  if (obj.userData?.prop) return { key: 'prop', icon: '❖', label: obj.userData.prop };
  if (obj.isMesh) return { key: 'mesh', icon: '◇', label: obj.name };
  if (obj.userData?.collection) return { key: 'group', icon: '▥', label: 'Collection', badge: 'GROUP' };
  return { key: 'group', icon: '▤', label: obj.name };
}

/* ------------------------------------------------------------------ *
 * Inspector
 * ------------------------------------------------------------------ */

export function renderInspector() {
  const el = document.getElementById('inspector');
  if (!el) return;
  clear(el);
  const selected = app.selection;
  el.appendChild(
    h(
      'div',
      { class: 'inspector-head' },
      h('span', { text: 'Inspector' }),
      h('span', { class: 'dock-badge', text: selected.length > 1 ? `${selected.length} SELECTED` : selected.length ? objectType(selected[0]).label.toUpperCase() : 'SCENE' }),
    ),
  );
  const body = h('div', { class: 'inspector-body' });
  el.appendChild(body);

  if (!selected.length) {
    buildSceneInspector(body);
    return;
  }
  if (selected.length > 1) {
    buildMultiInspector(body, selected);
    return;
  }
  const obj = selected[0];
  if (obj.userData?.characterInstance) buildCharacterInspector(body, obj.userData.characterInstance);
  else if (obj.isPoints) buildVfxInspector(body, obj);
  else if (obj.isLight) buildLightInspector(body, obj);
  else if (isTerrain(obj)) buildTerrainInspector(body, obj);
  else if (obj.isMesh) buildMeshInspector(body, obj);
  else buildGroupInspector(body, obj);
}

function buildSceneInspector(body) {
  const env = app.project?.env || {};
  body.appendChild(
    section(
      'Universe',
      [
        h('div', { class: 'stat-grid' }, [
          stat('Objects', String(view.world.children.length)),
          stat('Characters', String(app.characters.size)),
          stat('Clips', String(app.project?.clips?.length || 0)),
          stat('Shots', String(ensureFilm().shots.length)),
        ]),
        h('div', { class: 'row gap' }, [
          btn('Add character', async () => {
            const { addCharacter } = await import('../character/humanoid.js');
            addCharacter({});
            toast('New character cast.', 'success');
          }, { icon: '☺', variant: 'primary' }),
          btn('AI director', () => import('../core/state.js').then(({ setMode }) => setMode('ai')), { icon: '✧' }),
        ]),
      ],
      { open: true },
    ),
  );
  body.appendChild(
    section(
      'Environment',
      [
        h('div', { class: 'preset-name', text: ENV_PRESETS[env.preset]?.label || 'Studio' }),
        h('div', { class: 'swatch-row' }, [
          h('span', { class: 'swatch', style: { background: env.top || '#0d1219' }, title: 'Sky top' }),
          h('span', { class: 'swatch', style: { background: env.horizon || '#2a3340' }, title: 'Horizon' }),
          h('span', { class: 'swatch', style: { background: env.ground || '#1a1f28' }, title: 'Ground' }),
        ]),
        btn('Open VFX & lighting', () => import('../core/state.js').then(({ setMode }) => setMode('vfx')), { icon: '✦' }),
      ],
      { open: false },
    ),
  );
  body.appendChild(
    section(
      'Quick actions',
      [
        btn('Save project', async () => {
          const { saveLocal } = await import('../core/project.js');
          const res = saveLocal();
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '◉' }),
        btn('Save a still', async () => {
          const { exportPNG } = await import('../assets/io.js');
          exportPNG({ filename: `tgg-${Date.now()}.png`, width: 2560, height: 1440 });
          toast('Still exported.', 'success');
        }, { icon: '▣' }),
      ],
      { open: false },
    ),
  );
}

function buildMultiInspector(body, selected) {
  body.appendChild(
    section(
      'Selection',
      [
        h('p', { class: 'muted', text: `${selected.length} objects selected.` }),
        h('div', { class: 'row gap wrap' }, [
          btn('Frame', () => selected.forEach((o, i) => i === 0 && frameObject(o)), { icon: '⤢' }),
          btn('Group', () => {
            const result = groupSelection();
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '▤' }),
          btn('Duplicate', () => duplicateSelection(), { icon: '⧉' }),
          btn('Delete', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
        ]),
        h('div', { class: 'row gap wrap' }, [
          ...['x', 'y', 'z'].map((axis) => btn(`Align ${axis.toUpperCase()}`, () => {
            const result = alignSelection(axis, 'center');
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '↔' })),
        ]),
        materialEditor(selected).element,
      ],
      { open: true },
    ),
  );
}

function buildMeshInspector(body, mesh) {
  body.appendChild(transformSection(mesh));
  body.appendChild(
    section(
      'Object',
      [
        textField({
          label: 'Name',
          value: mesh.name,
          onChange: (value) => {
            mesh.name = value || mesh.name;
            commit('Rename');
            renderOutliner();
          },
        }),
        parentField(mesh),
        h('div', { class: 'row gap wrap' }, [
          btn('Frame', () => frameObject(mesh), { icon: '⤢' }),
          btn('Duplicate', () => duplicateSelection(), { icon: '⧉' }),
          btn('Delete', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
        ]),
      ],
      { open: true },
    ),
  );
  body.appendChild(materialEditor([mesh]).element);
  body.appendChild(
    section(
      'Geometry',
      [
        h('div', { class: 'stat-grid small' }, [
          stat('Vertices', mesh.geometry?.attributes?.position?.count?.toLocaleString() || '0'),
          stat('Triangles', mesh.geometry?.index ? Math.round(mesh.geometry.index.count / 3).toLocaleString() : Math.round((mesh.geometry?.attributes?.position?.count || 0) / 3).toLocaleString()),
          stat('Type', mesh.isSkinnedMesh ? 'Skinned' : 'Static'),
          stat('Scan', mesh.userData?.scan ? 'Yes' : 'No'),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Tessellate', () => handleModifier('subdivide'), { icon: '▦' }),
          btn('Simplify', () => handleModifier('simplify'), { icon: '◫' }),
          btn('Relax', () => handleModifier('smooth'), { icon: '≈' }),
        ]),
      ],
      { open: false },
    ),
  );
  body.appendChild(
    section(
      'Assets',
      [
        btn('Save to library', async () => {
          const res = await saveSelectionAsAsset('object');
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '❒' }),
        btn('Validate asset', () => {
          const report = validateObject3D(mesh);
          toast(formatValidation(report), report.ok ? 'success' : 'error', 5200);
        }, { icon: '✓' }),
        btn('Export selection (GLB)', async () => {
          const result = await exportGLB({ objects: mesh, filename: `${mesh.name.replace(/\s+/g, '-').toLowerCase() || 'object'}.glb` });
          toast(
            result.ok ? `Exported · ${formatExportReport(result)}` : result.message || 'Export failed.',
            result.ok ? (result.warnings?.length ? 'info' : 'success') : 'error',
            result.warnings?.length ? 9000 : 5200,
          );
        }, { icon: '⇩' }),
      ],
      { open: false },
    ),
  );
}

function isDescendant(node, possibleAncestor) {
  let cursor = node;
  while (cursor) {
    if (cursor === possibleAncestor) return true;
    cursor = cursor.parent;
  }
  return false;
}

function parentField(object) {
  const options = [{ value: '', label: 'Scene root' }];
  view.world.traverse((node) => {
    if (node.isGroup && !node.userData?.characterInstance && node !== object && !isDescendant(node, object)) {
      options.push({ value: node.userData?.id || '', label: node.name || 'Group' });
    }
  });
  const select = h(
    'select',
    {
      class: 'select',
      'aria-label': 'Parent',
      onchange: (event) => {
        let resolved = null;
        if (event.target.value) {
          view.world.traverse((node) => {
            if (!resolved && node.userData?.id === event.target.value) resolved = node;
          });
        }
        const result = setObjectParent(object, resolved);
        toast(result.message, result.ok ? 'success' : 'error', 2000);
        renderOutliner();
        renderInspector();
      },
    },
    options.map((option) => h('option', {
      value: option.value,
      selected: option.value === (object.parent && object.parent !== view.world ? object.parent.userData?.id : ''),
      text: option.label,
    })),
  );
  return h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Parent' }), select);
}

function buildGroupInspector(body, group) {
  body.appendChild(transformSection(group));
  body.appendChild(
    section(
      'Group / collection',
      [
        textField({
          label: 'Name',
          value: group.name,
          onChange: (value) => {
            group.name = value || group.name;
            commit('Rename');
            renderOutliner();
          },
        }),
        parentField(group),
        h('div', { class: 'row gap wrap' }, [
          btn('Frame', () => frameObject(group), { icon: '⤢' }),
          btn('Ungroup', () => {
            const result = ungroupSelection();
            toast(result.message, result.ok ? 'success' : 'info');
          }, { icon: '⇱' }),
          btn('Duplicate', () => duplicateSelection(), { icon: '⧉' }),
          btn('Delete', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
        ]),
        btn('Save as reusable template', async () => {
          const result = await saveSelectionAsAsset('object', `${group.name} template`);
          toast(result.message, result.ok ? 'success' : 'error');
        }, { icon: '❒' }),
        materialEditor(group.children.filter((c) => c.isMesh)).element,
      ],
      { open: true },
    ),
  );
}

function buildCharacterInspector(body, char) {
  body.appendChild(transformSection(char.group));
  body.appendChild(
    section(
      'Character',
      [
        textField({
          label: 'Name',
          value: char.params.name,
          onChange: (value) => {
            char.params.name = value;
            char.group.name = value;
            char.group.userData.character.params.name = value;
            commit('Rename character');
            renderOutliner();
          },
        }),
        h('div', { class: 'character-summary' }, [
          chip(`${char.params.height.toFixed(2)} m`),
          chip(char.params.hairStyle),
          chip(`${char.boneList.length} bones`),
        ]),
        h('div', { class: 'row gap wrap' }, [
          btn('Reset pose', () => {
            char.resetPose();
            commit('Reset pose');
          }, { icon: '↺' }),
          btn('Save pose', async () => {
            const res = await savePoseAsset(char, `${char.params.name} pose`);
            toast(res.message, res.ok ? 'success' : 'error');
          }, { icon: '❒', title: 'Save this pose and expression to the library' }),
          btn('Mocap', () => openMocapStudio(), { icon: '◉', variant: 'primary' }),
          btn('Export rigged GLB', async () => {
            const result = await exportCharacterGLB({ char, clip: player.clip, filename: `${char.params.name.toLowerCase()}.glb` });
            toast(
              result.ok
                ? `Character exported${result.animationName ? ` with "${result.animationName}"` : ' (no active clip)'} · ${formatExportReport(result)}`
                : result.message || 'Export failed.',
              result.ok ? (result.warnings?.length ? 'info' : 'success') : 'error',
              result.warnings?.length ? 9000 : 5200,
            );
          }, { icon: '⇩' }),
        ]),
        btn('Save character to library', async () => {
          const res = await saveCharacterAsset(char);
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '❒' }),
      ],
      { open: true },
    ),
  );
  body.appendChild(
    section(
      'Expression',
      [
        slider({
          label: 'Smile',
          value: char.expression.smile ?? 0,
          onInput: (v) => char.setExpression({ smile: v }),
          onChange: () => commit('Expression'),
        }),
        slider({
          label: 'Jaw open',
          value: char.expression.jaw ?? 0,
          onInput: (v) => char.setExpression({ jaw: v }),
          onChange: () => commit('Expression'),
        }),
        slider({
          label: 'Brow raise',
          value: char.expression.browRaise ?? 0,
          onInput: (v) => char.setExpression({ browRaise: v }),
          onChange: () => commit('Expression'),
        }),
        slider({
          label: 'Blink',
          value: char.expression.blink ?? 0,
          onInput: (v) => char.setExpression({ blink: v }),
          onChange: () => commit('Expression'),
        }),
        slider({
          label: 'Pucker',
          value: char.expression.pucker ?? 0,
          onInput: (v) => char.setExpression({ pucker: v }),
          onChange: () => commit('Expression'),
        }),
        slider({
          label: 'Frown',
          value: char.expression.frown ?? 0,
          onInput: (v) => char.setExpression({ frown: v }),
          onChange: () => commit('Expression'),
        }),
        h('div', { class: 'row gap' }, [
          btn('Key expression', () => {
            addPoseKeys();
            toast('Pose + expression keyed.', 'success');
          }, { icon: '◆' }),
        ]),
      ],
      { open: true },
    ),
  );
  body.appendChild(
    section(
      'Rig',
      [
        h('p', { class: 'muted tiny', text: 'Pose bones directly with the sliders below, or drive the rig with motion capture.' }),
        bonePoseSliders(char),
      ],
      { open: false },
    ),
  );
}

function bonePoseSliders(char) {
  const boneNameEl = h('div', { class: 'selected-bone', text: 'Head' });
  const controls = h('div', { class: 'bone-controls' });
  let activeBone = 'Head';
  const rebuild = () => {
    boneNameEl.textContent = activeBone;
    clear(controls);
    const bone = char.bones[activeBone];
    const euler = new THREE.Euler().setFromQuaternion(bone.quaternion);
    [
      ['Pitch', 'x', euler.x],
      ['Yaw', 'y', euler.y],
      ['Roll', 'z', euler.z],
    ].forEach(([label, axis, value]) => {
      controls.appendChild(
        slider({
          label,
          min: -Math.PI,
          max: Math.PI,
          step: 0.01,
          value,
          format: (v) => `${Math.round(THREE.MathUtils.radToDeg(Number(v)))}°`,
          onInput: (v) => {
            const q = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(
                axis === 'x' ? v : 0,
                axis === 'y' ? v : 0,
                axis === 'z' ? v : 0,
              ),
            );
            bone.quaternion.copy(char.rest[activeBone]).multiply(q);
            char.group.updateMatrixWorld(true);
          },
          onChange: () => commit('Pose bone'),
        }),
      );
    });
    controls.appendChild(
      btn('Reset this bone', () => {
        bone.quaternion.copy(char.rest[activeBone]);
        char.group.updateMatrixWorld(true);
        rebuild();
        commit('Reset bone');
      }, { icon: '↺' }),
    );
  };
  const boneSelect = h(
    'select',
    {
      class: 'select',
      onchange: (e) => {
        activeBone = e.target.value;
        rebuild();
      },
    },
    char.boneList.map((b) => h('option', { value: b.name }, b.name)),
  );
  rebuild();
  return h('div', { class: 'bone-panel' }, boneNameEl, boneSelect, controls);
}

function buildVfxInspector(body, points) {
  body.appendChild(transformSection(points));
  const params = { ...(VFX_PRESETS[points.userData?.vfx?.preset] || {}), ...(points.userData?.vfx?.params || {}) };
  const preview = (key, value) => {
    const u = points.material.uniforms;
    const map = {
      size: 'uSize',
      speed: 'uSpeed',
      spread: 'uSpread',
      gravity: 'uGravity',
      turbulence: 'uTurbulence',
      opacity: 'uOpacity',
      rise: 'uRise',
    };
    if (map[key]) u[map[key]].value = value;
    if (key === 'colorA') u.uColorA.value.set(value);
    if (key === 'colorB') u.uColorB.value.set(value);
  };
  const shell = section(
    'Particles',
    [
      h('p', { class: 'muted tiny', text: params.label || points.userData?.vfx?.preset || 'Particles' }),
      ...[
        ['size', 'Size', 0.5, 40, 0.5],
        ['speed', 'Speed', 0.02, 2, 0.01],
        ['spread', 'Spread', 0.2, 8, 0.1],
        ['gravity', 'Gravity', -2, 3, 0.05],
        ['turbulence', 'Turbulence', 0, 2, 0.02],
        ['opacity', 'Opacity', 0.02, 1, 0.01],
      ].map(([key, label, min, max, step]) =>
        slider({
          label,
          min,
          max,
          step,
          value: params[key] ?? 0,
          onInput: (v) => preview(key, v),
          onChange: (v) => updateVfx(points, { [key]: v }),
        }),
      ),
      colorField({
        label: 'Color A',
        value: params.colorA,
        onInput: (v) => preview('colorA', v),
        onChange: (v) => updateVfx(points, { colorA: v }),
      }),
      colorField({
        label: 'Color B',
        value: params.colorB,
        onInput: (v) => preview('colorB', v),
        onChange: (v) => updateVfx(points, { colorB: v }),
      }),
      btn('Save effect to library', async () => {
        const result = createEffectAsset(points, { name: `${params.label || 'Particle'} effect` });
        if (!result.ok) {
          toast(result.message, 'error');
          return;
        }
        const saved = await saveAsset({ kind: 'effect', name: result.payload.name, payload: result.payload, tags: result.payload.tags });
        toast(`Saved “${saved.name}” — insert it from the Library workspace.`, 'success', 4200);
      }, { icon: '❒' }),
      btn('Delete effect', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
    ],
    { open: true },
  );
  body.appendChild(shell);
}

function buildLightInspector(body, light) {
  body.appendChild(transformSection(light));
  const isSpot = light.isSpotLight;
  const isPoint = light.isPointLight;
  const isHemi = light.isHemisphereLight;
  const isArea = light.isRectAreaLight;
  const isDirectional = light.isDirectionalLight;
  const shadow = shadowSettings(light);
  const cookie = spotCookieInfo(light);
  const updateShadow = (patch, label) => {
    applyShadowSettings(light, { ...shadowSettings(light), ...patch });
    commit(label);
  };
  body.appendChild(
    section(
      'Light',
      [
        textField({
          label: 'Name',
          value: light.name,
          onChange: (value) => {
            light.name = value || light.name;
            commit('Rename light');
            renderOutliner();
          },
        }),
        h('div', { class: 'stat-grid small' }, [stat('Type', light.type.replace('Light', '')), stat('Shadows', light.castShadow ? 'On' : 'Off')]),
        colorField({
          label: 'Color',
          value: `#${light.color.getHexString()}`,
          onInput: (v) => light.color.set(v),
          onChange: () => commit('Light color'),
        }),
        isHemi
          ? colorField({
              label: 'Ground color',
              value: `#${light.groundColor.getHexString()}`,
              onInput: (v) => light.groundColor.set(v),
              onChange: () => commit('Light ground color'),
            })
          : null,
        slider({
          label: 'Intensity',
          min: 0,
          max: isPoint || isSpot ? 100 : 8,
          step: 0.1,
          value: light.intensity,
          onInput: (v) => light.intensity = v,
          onChange: (v) => {
            applyLightSettings(light, { intensity: v });
            commit('Light intensity');
          },
        }),
        isPoint || isSpot
          ? slider({
              label: 'Distance (0 = infinite)',
              min: 0,
              max: 60,
              step: 0.5,
              value: light.distance || 0,
              onInput: (v) => light.distance = v,
              onChange: (v) => {
                applyLightSettings(light, { distance: v });
                commit('Light distance');
              },
            })
          : null,
        isSpot
          ? slider({
              label: 'Cone angle',
              min: 0.08,
              max: 1.4,
              step: 0.01,
              value: light.angle,
              format: (v) => `${Math.round(THREE.MathUtils.radToDeg(Number(v)))}°`,
              onInput: (v) => light.angle = v,
              onChange: (v) => {
                applyLightSettings(light, { angle: v });
                commit('Spot angle');
              },
            })
          : null,
        isSpot
          ? slider({
              label: 'Penumbra',
              min: 0,
              max: 1,
              step: 0.02,
              value: light.penumbra,
              onInput: (v) => light.penumbra = v,
              onChange: (v) => {
                applyLightSettings(light, { penumbra: v });
                commit('Spot penumbra');
              },
            })
          : null,
        !light.isAmbientLight && !isHemi && !isArea
          ? toggle({
              label: 'Cast shadows',
              checked: !!light.castShadow,
              onChange: (v) => {
                applyLightSettings(light, { castShadow: v });
                commit('Light shadows');
              },
            })
          : null,
        light.shadow
          ? selectField({
              label: 'Shadow map',
              value: String(light.shadow.mapSize?.x || 1024),
              options: [512, 1024, 2048, 4096].map((size) => ({ value: String(size), label: `${size} × ${size}` })),
              onChange: (value) => {
                applyLightSettings(light, { shadowMapSize: Number(value) });
                commit('Shadow quality');
              },
            })
          : null,
        shadow
          ? slider({
              label: 'Shadow bias',
              min: -0.01,
              max: 0.01,
              step: 0.0002,
              value: shadow.bias,
              format: (v) => Number(v).toFixed(4),
              onInput: (v) => applyShadowSettings(light, { ...shadow, bias: v }),
              onChange: (v) => updateShadow({ bias: v }, 'Shadow bias'),
            })
          : null,
        shadow
          ? slider({
              label: 'Normal bias',
              min: 0,
              max: 1,
              step: 0.01,
              value: shadow.normalBias,
              onInput: (v) => applyShadowSettings(light, { ...shadow, normalBias: v }),
              onChange: (v) => updateShadow({ normalBias: v }, 'Shadow normal bias'),
            })
          : null,
        shadow
          ? slider({
              label: 'Shadow radius',
              min: 0,
              max: 10,
              step: 0.1,
              value: shadow.radius,
              format: (v) => Number(v).toFixed(1),
              onInput: (v) => applyShadowSettings(light, { ...shadow, radius: v }),
              onChange: (v) => updateShadow({ radius: v }, 'Shadow radius'),
            })
          : null,
        shadow && isDirectional
          ? selectField({
              label: 'Cascades (export)',
              value: String(shadow.cascades),
              options: [1, 2, 3, 4].map((count) => ({ value: String(count), label: `${count} cascade${count === 1 ? '' : 's'}` })),
              onChange: (value) => {
                const cascades = Number(value);
                applyShadowSettings(light, { ...shadowSettings(light), cascades });
                commit('Shadow cascades');
                renderInspector();
              },
            })
          : null,
        shadow && isDirectional && shadow.cascades > 1
          ? slider({
              label: 'Cascade split',
              min: 0,
              max: 1,
              step: 0.05,
              value: shadow.splitLambda,
              format: (v) => `${Math.round(Number(v) * 100)}% log`,
              onInput: (v) => applyShadowSettings(light, { ...shadow, splitLambda: v }),
              onChange: (v) => updateShadow({ splitLambda: v }, 'Cascade split'),
            })
          : null,
        shadow && light.shadow?.camera?.isOrthographicCamera
          ? slider({
              label: 'Shadow extent',
              min: 1,
              max: 60,
              step: 0.5,
              value: shadow.extent,
              format: (v) => `${Number(v).toFixed(1)} m`,
              onInput: (v) => applyShadowSettings(light, { ...shadow, extent: v }),
              onChange: (v) => updateShadow({ extent: v }, 'Shadow extent'),
            })
          : null,
        shadow && isDirectional
          ? h('p', { class: 'muted tiny', text: `splits: ${cascadeSplits(shadowSettings(light)).map((value) => `${value.toFixed(1)} m`).join(' · ')} — the viewport renders one map; splits are saved for exporters.` })
          : null,
        isArea
          ? slider({
              label: 'Area width',
              min: 0.1,
              max: 20,
              step: 0.1,
              value: light.width ?? 2,
              format: (v) => `${Number(v).toFixed(1)} m`,
              onInput: (v) => applyLightSettings(light, { width: v }),
              onChange: (v) => {
                applyLightSettings(light, { width: v });
                commit('Area light width');
              },
            })
          : null,
        isArea
          ? slider({
              label: 'Area height',
              min: 0.1,
              max: 20,
              step: 0.1,
              value: light.height ?? 1,
              format: (v) => `${Number(v).toFixed(1)} m`,
              onInput: (v) => applyLightSettings(light, { height: v }),
              onChange: (v) => {
                applyLightSettings(light, { height: v });
                commit('Area light height');
              },
            })
          : null,
        isArea ? h('p', { class: 'muted tiny', text: 'Area lights illuminate standard/physical materials and cast no shadows. Aim them with the rotate tool.' }) : null,
        isSpot
          ? h('div', { class: 'texture-head' }, h('span', { class: 'field-label', text: 'Projected cookie' }), h('span', { class: 'muted tiny', text: cookie.hasCookie ? `${cookie.width || '?'}×${cookie.height || '?'}` : 'PNG / JPG' }))
          : null,
        isSpot
          ? btn(cookie.hasCookie ? 'Replace cookie' : 'Add cookie', () => openFilePicker({
              accept: 'image/png,image/jpeg,image/webp',
              onFiles: async (files) => {
                try {
                  const dataUrl = await readTextureFile(files[0]);
                  const result = setSpotCookie(light, dataUrl, { name: files[0].name || 'Spot cookie' });
                  toast(result.message, result.ok ? 'success' : 'error', 3600);
                  if (result.ok) {
                    commit('Spot cookie');
                    renderInspector();
                  }
                } catch (err) {
                  toast(`Cookie upload failed: ${err.message}`, 'error', 5000);
                }
              },
            }), { icon: '▦' })
          : null,
        isSpot && cookie.hasCookie
          ? btn('Clear cookie', () => {
              const result = clearSpotCookie(light);
              toast(result.message, result.ok ? 'success' : 'error', 3000);
              if (result.ok) {
                commit('Clear spot cookie');
                renderInspector();
              }
            }, { icon: '⌫' })
          : null,
        btn('Delete light', () => deleteSelection(), { icon: '⌫', variant: 'danger' }),
      ],
      { open: true },
    ),
  );
}

function buildTerrainInspector(body, terrain) {
  body.appendChild(transformSection(terrain));
  const stats = terrainStats(terrain);
  const meta = terrain.userData.terrain;
  const presetSelect = h(
    'select',
    { class: 'select', 'aria-label': 'Terrain preset' },
    Object.entries(TERRAIN_PRESETS).map(([id, preset]) =>
      h('option', { value: id, selected: id === meta.preset, text: preset.label }),
    ),
  );
  const lod = terrainLodReport(terrain);
  const normal = terrainNormalReport(terrain);
  const lodSelect = h(
    'select',
    { class: 'select', 'aria-label': 'Terrain level of detail' },
    [['auto', 'Auto (camera distance)'], ['0', 'High'], ['1', 'Medium'], ['2', 'Low']].map(([value, label]) =>
      h('option', { value, selected: value === (lod?.auto ? 'auto' : String(lod?.active ?? 0)), text: label }),
    ),
  );
  lodSelect.addEventListener('change', () => {
    const report = setTerrainLodMode(terrain, lodSelect.value);
    commit('Terrain LOD');
    renderInspector();
    toast(`Terrain LOD: ${report?.level || 'High'} · ${Math.round(report?.triangles || 0).toLocaleString()} triangles.`, 'success');
  });
  const modeButtons = ['raise', 'lower', 'smooth', 'flatten', 'noise'].map((mode) =>
    btn(mode.charAt(0).toUpperCase() + mode.slice(1), () => {
      setTerrainBrush({ mode });
      renderInspector();
    }, { icon: '•', variant: terrainBrush.mode === mode ? 'primary' : 'ghost' }),
  );
  body.appendChild(
    section(
      'Terrain',
      [
        textField({
          label: 'Name',
          value: terrain.name,
          onChange: (value) => {
            terrain.name = value || terrain.name;
            commit('Rename terrain');
            renderOutliner();
          },
        }),
        h('div', { class: 'stat-grid small' }, [
          stat('Vertices', stats?.vertices?.toLocaleString() || '0'),
          stat('Triangles', Math.round(stats?.triangles || 0).toLocaleString()),
          stat('Grid', `${meta.segments}×${meta.segments}`),
          stat('Size', `${meta.size} m`),
          stat('Maps', String(stats?.textures || 0)),
          stat('Normal', normal.active ? (normal.stale ? 'stale' : `${normal.resolution}²`) : 'none'),
        ]),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Level of detail' }), lodSelect),
        h('p', {
          class: 'muted tiny lod-reading',
          text: lod
            ? `LOD ${lod.level}: ${Math.round(lod.triangles).toLocaleString()} triangles at ${lod.distance} m · ${lod.chain.map((entry) => `${entry.segments}²`).join(' / ')}${lod.savings ? ` · ${Math.round(lod.savings * 100)}% fewer` : ''}`
            : 'Level of detail needs a terrain mesh.',
        }),
        parentField(terrain),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Procedural preset' }), presetSelect),
        h('div', { class: 'row gap wrap' }, [
          btn('Regenerate', () => {
            regenerateTerrain(terrain, { preset: presetSelect.value });
            commit('Regenerate terrain');
            renderInspector();
            toast(`Terrain regenerated as ${TERRAIN_PRESETS[presetSelect.value]?.label}.`, 'success');
          }, { icon: '↻', variant: 'primary' }),
          btn('Smooth all', () => {
            const changed = smoothTerrain(terrain, 2);
            commit('Smooth terrain');
            renderInspector();
            toast(`${changed} vertices smoothed.`, 'success');
          }, { icon: '≈' }),
          btn('Mobile reduce', () => {
            const result = optimizeTerrainForMobile(terrain);
            if (result.ok) commit('Optimize terrain');
            renderInspector();
            toast(result.message, result.ok ? 'success' : 'error');
          }, { icon: '▤' }),
        ]),
      ],
      { open: true },
    ),
  );
  body.appendChild(
    section(
      'Sculpt',
      [
        btn(terrainBrush.active ? 'Terrain brush active' : 'Enable terrain brush', () => {
          setSculptActive(false);
          setTerrainSculptActive(!terrainBrush.active);
          renderInspector();
          toast(terrainBrush.active ? 'Drag on the selected terrain to sculpt.' : 'Terrain brush off.', 'info', 2600);
        }, { icon: '✎', variant: terrainBrush.active ? 'primary' : 'ghost' }),
        h('div', { class: 'row gap wrap' }, modeButtons),
        slider({
          label: 'Radius',
          min: 0.4,
          max: 10,
          step: 0.1,
          value: terrainBrush.radius,
          format: (v) => `${Number(v).toFixed(1)} m`,
          onInput: (v) => setTerrainBrush({ radius: v }),
        }),
        slider({
          label: 'Strength',
          min: 0.05,
          max: 1,
          step: 0.01,
          value: terrainBrush.strength,
          onInput: (v) => setTerrainBrush({ strength: v }),
        }),
        h('p', { class: 'muted tiny', text: 'Raise/lower change height, smooth relaxes neighbours, flatten levels to the brush centre, noise adds deterministic detail.' }),
      ],
      { open: true },
    ),
  );
  const layers = meta.layers || DEFAULT_TERRAIN_LAYERS;
  const layerMaps = terrain.material.userData.terrainTextures || {};
  const layerTextureRows = [
    ['low', 'Base map'],
    ['mid', 'Vegetation map'],
    ['high', 'High map'],
    ['rock', 'Rock map'],
  ].map(([id, label]) => {
    const dataUrl = layerMaps[id];
    return h('div', { class: 'row gap terrain-layer-map' }, [
      h('span', { class: 'field-label', text: label }),
      dataUrl
        ? h('img', { class: 'texture-thumb', src: dataUrl, alt: `${label} preview` })
        : h('span', { class: 'muted tiny', text: 'colour only' }),
      btn(dataUrl ? 'Replace' : 'Add map', () => openFilePicker({
        accept: 'image/png,image/jpeg,image/webp',
        onFiles: async (files) => {
          try {
            const dataUrl = await readTextureFile(files[0]);
            setTerrainLayerTextures(terrain, { maps: { [id]: dataUrl } });
            commit(`Terrain ${label}`);
            renderInspector();
            toast(`${label} applied.`, 'success');
          } catch (err) {
            toast(`Texture upload failed: ${err.message}`, 'error', 5000);
          }
        },
      }), { icon: '▣' }),
      dataUrl
        ? btn('Clear', () => {
            setTerrainLayerTextures(terrain, { maps: { [id]: null } });
            commit('Clear terrain map');
            renderInspector();
          }, { icon: '⌫' })
        : null,
    ]);
  });
  const layerRepeat = terrain.material.userData.terrainTiling?.low ?? 1;
  const layerColors = ['low', 'mid', 'high', 'rock'].map((key) =>
    colorField({
      label: key === 'low' ? 'Base layer' : key === 'mid' ? 'Vegetation layer' : key === 'high' ? 'High layer' : 'Rock layer',
      value: layers[key],
      onChange: (value) => {
        setTerrainLayers(terrain, { [key]: value });
        commit('Terrain layers');
      },
    }),
  );
  body.appendChild(
    section(
      'Material layers',
      [
        ...layerTextureRows,
        slider({
          label: 'Texture repeat',
          min: 0.25,
          max: 8,
          step: 0.25,
          value: layerRepeat,
          onInput: (v) => setTerrainLayerTextures(terrain, { tiling: { low: v, mid: v, high: v, rock: v } }),
          onChange: () => commit('Terrain map tiling'),
        }),
        ...layerColors,
        slider({
          label: 'Vegetation start',
          min: 0,
          max: 0.8,
          step: 0.01,
          value: layers.lowEnd,
          onInput: (v) => setTerrainLayers(terrain, { lowEnd: v, lowStart: Math.max(0, v - 0.2) }),
          onChange: () => commit('Terrain layer heights'),
        }),
        slider({
          label: 'Rock height',
          min: 0.2,
          max: 1,
          step: 0.01,
          value: layers.highStart,
          onInput: (v) => setTerrainLayers(terrain, { highStart: v, highEnd: Math.min(1, v + 0.2) }),
          onChange: () => commit('Terrain layer heights'),
        }),
        slider({
          label: 'Rock slope',
          min: 0.05,
          max: 0.9,
          step: 0.01,
          value: layers.rockSlope,
          onInput: (v) => setTerrainLayers(terrain, { rockSlope: v }),
          onChange: () => commit('Terrain layer slope'),
        }),
        h('p', { class: 'muted tiny', text: 'Colour layers bake a vertex tint; optional image maps blend base, vegetation, high and rock by height and slope using the same thresholds.' }),
        btn('Save as reusable template', async () => {
          const result = await saveSelectionAsAsset('object', `${terrain.name} terrain`);
          toast(result.message, result.ok ? 'success' : 'error');
        }, { icon: '❒' }),
      ],
      { open: false },
    ),
  );
  const normalResSelect = h(
    'select',
    { class: 'select', 'aria-label': 'Terrain normal map resolution' },
    TERRAIN_NORMAL_RESOLUTIONS.map((size) =>
      h('option', { value: String(size), selected: size === (normal.resolution || 128), text: `${size} × ${size}` }),
    ),
  );
  body.appendChild(
    section(
      'Normal map',
      [
        h('p', {
          class: 'muted tiny',
          text: 'Bake a tangent-space normal map from the heightfield so sculpted detail catches light without extra geometry.',
        }),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Resolution' }), normalResSelect),
        slider({
          label: 'Strength',
          min: 0,
          max: 3,
          step: 0.05,
          value: normal.strength ?? 1,
          format: (v) => `${Number(v).toFixed(2)}×`,
          onInput: (v) => setTerrainNormalScale(terrain, v),
          onChange: (v) => {
            setTerrainNormalScale(terrain, v);
            commit('Terrain normal strength');
          },
        }),
        h('p', {
          class: 'muted tiny terrain-normal-reading',
          text: normal.active
            ? `Normal map: ${normal.resolution}² · ${Math.max(1, Math.round(normal.bytes / 1024))} KiB · ${normal.strength.toFixed(2)}×`
            : 'No normal map baked; the terrain shades from vertex normals.',
        }),
        normal.stale
          ? h('p', { class: 'muted tiny', text: 'Heights changed since this map was baked — regenerate to update the shading.' })
          : null,
        h('div', { class: 'row gap wrap' }, [
          btn(normal.active ? 'Regenerate' : 'Generate', () => {
            const result = setTerrainNormalMap(terrain, {
              resolution: Number(normalResSelect.value),
              strength: normal.strength ?? 1,
            });
            if (result.ok) commit('Terrain normal map');
            renderInspector();
            toast(result.message, result.ok ? 'success' : 'error');
          }, { icon: '▦', variant: 'primary' }),
          normal.active
            ? btn('Clear', () => {
                clearTerrainNormalMap(terrain);
                commit('Clear terrain normal map');
                renderInspector();
                toast('Terrain normal map cleared.', 'info');
              }, { icon: '⌫' })
            : null,
        ]),
      ],
      { open: false },
    ),
  );
}

function transformSection(object) {
  const position = vectorRow('Position', object.position, (axis, value) => {
    object.position[axis] = value;
    view.selectionBox && commit('Move');
  });
  const rotation = vectorRow(
    'Rotation',
    { x: THREE.MathUtils.radToDeg(object.rotation.x), y: THREE.MathUtils.radToDeg(object.rotation.y), z: THREE.MathUtils.radToDeg(object.rotation.z) },
    (axis, value) => {
      object.rotation[axis] = THREE.MathUtils.degToRad(value);
      commit('Rotate');
    },
    '°',
  );
  const scale = vectorRow('Scale', object.scale, (axis, value) => {
    object.scale[axis] = Math.max(0.001, value);
    commit('Scale');
  });
  return section('Transform', [position, rotation, scale], { open: true, key: 'transform' });
}

function vectorRow(label, vec, onChange, suffix = '') {
  const axisEls = ['x', 'y', 'z'].map((axis) =>
    h('input', {
      type: 'number',
      class: 'input mono axis-input',
      step: 0.01,
      value: Number(vec[axis] ?? 0).toFixed(2),
      onchange: (e) => {
        onChange(axis, Number(e.target.value));
      },
    }),
  );
  return h(
    'div',
    { class: 'vector-row' },
    h('span', { class: 'field-label', text: label }),
    h('div', { class: 'axis-grid' }, axisEls.map((input, i) => h('label', { class: `axis ${['x', 'y', 'z'][i]}` }, h('span', { text: ['X', 'Y', 'Z'][i] }), input))),
  );
}

function materialEditor(meshes) {
  const targets = meshes?.filter((o) => o?.isMesh) || [];
  const first = Array.isArray(targets[0]?.material) ? targets[0].material[0] : targets[0]?.material;
  if (!targets.length || !first) {
    return {
      element: section('Material', [h('p', { class: 'muted', text: 'Select a mesh to edit its material.' })], { open: false }),
    };
  }
  const apply = (patch, label = 'Material') => {
    targets.forEach((mesh) => {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => mat && updateMaterialFromDesc(mat, patch));
    });
  };
  // Clearcoat, anisotropy and transmission only exist on MeshPhysicalMaterial,
  // so the first edit promotes each target instead of silently doing nothing.
  const applyPhysical = (patch) => {
    targets.forEach((mesh) => {
      const wasArray = Array.isArray(mesh.material);
      const next = (wasArray ? mesh.material : [mesh.material]).map((mat) => (mat ? physicalMaterialFrom(mat) : mat));
      next.forEach((mat) => mat && updateMaterialFromDesc(mat, patch));
      mesh.material = wasArray ? next : next[0];
    });
  };
  const textureHost = h('div', { class: 'texture-grid' });
  const compressionLine = h('p', { class: 'muted tiny texture-compression' });
  const refreshCompression = () => {
    const current = Array.isArray(targets[0]?.material) ? targets[0].material[0] : targets[0]?.material;
    const memory = textureMemoryReport(current?.userData?.textures || {});
    const report = textureCompressionReport(memory.slots, { profile: currentRenderProfile().id });
    compressionLine.textContent = report.count
      ? `${formatCompressionReport(report)}${report.warnings.length ? ` · ${report.warnings[0]}` : ''}`
      : 'Texture compression: no maps to advise on.';
  };
  const refreshTextures = () => {
    clear(textureHost);
    const current = Array.isArray(targets[0]?.material) ? targets[0].material[0] : targets[0]?.material;
    TEXTURE_SLOTS.forEach((slot) => {
      const dataUrl = current?.userData?.textures?.[slot.id] || current?.[slot.id]?.userData?.dataUrl;
      textureHost.appendChild(
        h(
          'button',
          {
            type: 'button',
            class: `texture-slot ${dataUrl ? 'active' : ''}`,
            dataset: { textureSlot: slot.id },
            title: `${dataUrl ? 'Replace' : 'Upload'} ${slot.label} map`,
            onclick: () => openFilePicker({
              accept: 'image/png,image/jpeg,image/webp',
              onFiles: async (files) => {
                try {
                  const dataUrl = await readTextureFile(files[0]);
                  targets.forEach((mesh) => {
                    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                    mats.forEach((mat) => mat && setMaterialTexture(mat, slot.id, dataUrl));
                  });
                  commit(`Texture: ${slot.label}`);
                  refreshTextures();
                  toast(`${slot.label} map applied to ${targets.length} mesh${targets.length === 1 ? '' : 'es'}.`, 'success');
                } catch (err) {
                  toast(`Texture upload failed: ${err.message}`, 'error', 5000);
                }
              },
            }),
          },
          h('span', { class: 'texture-thumb' }, dataUrl ? h('img', { src: dataUrl, alt: '' }) : h('span', { text: slot.short })),
          h('small', { text: slot.label }),
        ),
      );
    });
    refreshCompression();
  };
  refreshTextures();
  const element = section(
    'Material',
    [
      selectField({
        label: 'Preset',
        value: 'custom',
        options: [{ value: 'custom', label: 'Custom' }, ...Object.entries(MATERIAL_PRESETS).map(([id, p]) => ({ value: id, label: p.label }))],
        onChange: (value) => {
          if (value === 'custom') return;
          targets.forEach((mesh) => {
            const preset = presetMaterial(value);
            if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(() => preset.clone());
            else mesh.material = preset;
          });
          commit('Material preset');
          renderInspector();
        },
      }),
      colorField({
        label: 'Base color',
        value: `#${first.color?.getHexString?.() || 'c8c2b6'}`,
        onInput: (v) => apply({ color: v }),
        onChange: () => commit('Material color'),
      }),
      slider({
        label: 'Roughness',
        value: first.roughness ?? 0.7,
        onInput: (v) => apply({ roughness: v }),
        onChange: () => commit('Material roughness'),
      }),
      slider({
        label: 'Metalness',
        value: first.metalness ?? 0.02,
        onInput: (v) => apply({ metalness: v }),
        onChange: () => commit('Material metalness'),
      }),
      colorField({
        label: 'Emissive',
        value: `#${first.emissive?.getHexString?.() || '000000'}`,
        onInput: (v) => apply({ emissive: v }),
        onChange: () => commit('Material emissive'),
      }),
      slider({
        label: 'Emissive strength',
        min: 0,
        max: 6,
        step: 0.05,
        value: first.emissiveIntensity ?? 1,
        onInput: (v) => apply({ emissiveIntensity: v }),
        onChange: () => commit('Emissive strength'),
      }),
      slider({
        label: 'Opacity',
        min: 0.02,
        max: 1,
        step: 0.01,
        value: first.opacity ?? 1,
        onInput: (v) => apply({ opacity: v }),
        onChange: () => commit('Opacity'),
      }),
      h('div', { class: 'texture-head' }, h('span', { class: 'field-label', text: 'PBR extensions' }), h('span', { class: 'muted tiny', text: 'Physical material' })),
      slider({
        label: 'Anisotropy',
        value: first.anisotropy ?? 0,
        onInput: (v) => applyPhysical({ anisotropy: v }),
        onChange: () => commit('Anisotropy'),
      }),
      slider({
        label: 'Anisotropy angle',
        min: -180,
        max: 180,
        step: 1,
        value: Math.round(THREE.MathUtils.radToDeg(first.anisotropyRotation ?? 0)),
        format: (v) => `${Math.round(v)}°`,
        onInput: (v) => applyPhysical({ anisotropyRotation: THREE.MathUtils.degToRad(v) }),
        onChange: () => commit('Anisotropy angle'),
      }),
      slider({
        label: 'Clearcoat',
        value: first.clearcoat ?? 0,
        onInput: (v) => applyPhysical({ clearcoat: v }),
        onChange: () => commit('Clearcoat'),
      }),
      slider({
        label: 'Clearcoat roughness',
        value: first.clearcoatRoughness ?? 0,
        onInput: (v) => applyPhysical({ clearcoatRoughness: v }),
        onChange: () => commit('Clearcoat roughness'),
      }),
      slider({
        label: 'Transmission',
        value: first.transmission ?? 0,
        onInput: (v) => applyPhysical({ transmission: v }),
        onChange: () => commit('Transmission'),
      }),
      slider({
        label: 'Thickness',
        min: 0,
        max: 10,
        step: 0.05,
        value: first.thickness ?? 0,
        onInput: (v) => applyPhysical({ thickness: v }),
        onChange: () => commit('Thickness'),
      }),
      slider({
        label: 'IOR',
        min: 1,
        max: 2.333,
        step: 0.01,
        value: first.ior ?? 1.5,
        onInput: (v) => applyPhysical({ ior: v }),
        onChange: () => commit('IOR'),
      }),
      toggle({
        label: 'Wireframe',
        checked: !!first.wireframe,
        onChange: (v) => {
          apply({ wireframe: v });
          commit('Wireframe');
        },
      }),
      h('div', { class: 'texture-head' }, h('span', { class: 'field-label', text: 'PBR texture maps' }), h('span', { class: 'muted tiny', text: 'PNG / JPG / WebP' })),
      h('div', { class: 'texture-head' }, h('span', { class: 'field-label', text: 'Reusable material asset' }), h('span', { class: 'muted tiny', text: 'Shared catalog' })),
      h('div', { class: 'row gap wrap' }, [
        btn('Save to library', async () => {
          const material = Array.isArray(first) ? first[0] : first;
          const result = createMaterialAsset({ material, name: `${targets[0].name || 'Object'} material` });
          if (!result.ok) {
            toast(result.message, 'error', 4200);
            return;
          }
          const saved = await saveAsset({ kind: 'material', name: result.payload.name, payload: result.payload, tags: result.payload.tags });
          toast(`Saved “${saved.name}” — apply it from the Library workspace.`, 'success', 4200);
        }, { icon: '❒' }),
        btn('Export atlas', async () => {
          const materials = targets.flatMap((mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])).filter(Boolean);
          const result = await buildTextureAtlas(materials, { name: `${targets[0].name || 'Material'} atlas` });
          if (!result.ok) {
            toast(result.message, 'error', 4600);
            return;
          }
          const stem = sanitizeFilename(`${targets[0].name || 'material'}-atlas`, { fallback: 'tgg-atlas' });
          const saved = downloadDataUrl(result.dataUrl, `${stem}.png`);
          if (!saved.ok) {
            toast(saved.message || 'The atlas could not be downloaded.', 'error', 5000);
            return;
          }
          downloadBlob(new Blob([JSON.stringify(result.manifest, null, 2)], { type: 'application/json' }), `${stem}.json`);
          const skipped = result.skipped.length ? ` ${result.skipped.length} unreadable map${result.skipped.length === 1 ? '' : 's'} skipped.` : '';
          toast(`${result.message}${skipped}`, 'success', 4200);
        }, { icon: '▤', title: 'Pack texture maps into one PNG plus a JSON manifest' }),
      ]),
      selectField({
        label: 'Procedural material',
        value: '',
        options: [{ value: '', label: 'Generate…' }, ...proceduralStyleList().map((style) => ({ value: style.id, label: style.label }))],
        onChange: (style) => {
          if (!style) return;
          const desc = proceduralMaterial({ style, seed: Math.floor(Math.random() * 9000) + 100 });
          targets.forEach((mesh) => {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((mat) => {
              if (!mat) return;
              updateMaterialFromDesc(mat, desc);
              mat.userData.procedural = { ...desc.procedural };
            });
          });
          commit('Procedural material');
          refreshTextures();
          toast(`${desc.name} generated.`, 'success');
        },
      }),
      textureHost,
      compressionLine,
      btn('Clear texture maps', () => {
        targets.forEach((mesh) => {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((mat) => mat && clearMaterialTextures(mat));
        });
        commit('Clear texture maps');
        refreshTextures();
        toast('Texture maps cleared.', 'success');
      }, { icon: '⌫' }),
    ],
    { open: true },
  );
  return { element };
}

function handleModifier(kind) {
  const result = applyModifier(kind);
  toast(result.message, result.ok ? 'success' : 'error');
  if (result.ok) renderInspector();
}

function stat(label, value) {
  return h('div', { class: 'stat' }, h('span', { text: label }), h('strong', { text: String(value) }));
}

/* ------------------------------------------------------------------ *
 * Timeline
 * ------------------------------------------------------------------ */

let timelineEl = null;
let trackViewport = null;
let playhead = null;
let timeLabel = null;
let rulerEl = null;
let refreshQueued = false;
const collapsedGroups = new Set();

function showMotionTakeReceipt(clip) {
  try {
    const receipt = JSON.stringify(motionTakeReceipt(clip), null, 2);
    const input = h('textarea', { class: 'input mono', readonly: true, rows: 12, 'aria-label': 'Motion take metadata JSON' });
    input.value = receipt;
    const dialog = h('dialog', { 'aria-label': 'Motion take receipt' },
      h('h3', { text: 'Motion take receipt' }),
      h('p', { text: 'Select and copy the metadata to the Motion Take Library in Animators Supervisor. No footage, names, facial data or keyframes are included.' }),
      input,
      h('div', { class: 'dialog-actions' },
        btn('Select receipt', () => { input.focus(); input.select(); }),
        btn('Close', () => dialog.close())));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
    input.select();
  } catch (error) {
    toast(error.message, 'info');
  }
}

export function renderTimeline(container) {
  container.innerHTML = '';
  container.classList.add('timeline');
  ensureProjectClips();
  timelineEl = container;
  const clip = player.clip;
  const header = h('div', { class: 'timeline-head' });
  const transport = h(
    'div',
    { class: 'transport' },
    iconBtn(player.playing ? '⏸' : '▶', player.playing ? 'Pause' : 'Play', () => {
      togglePlay();
      renderTimeline(container);
    }, { active: player.playing }),
    iconBtn('■', 'Stop', () => {
      stopPlayback();
      renderTimeline(container);
    }),
    h('span', { class: 'time-display mono', text: formatTime(player.time) }),
    h('span', { class: 'time-total mono', text: `/ ${formatTime(player.clip?.duration || 0)}` }),
    h('span', { class: 'tool-divider' }),
    h(
      'label',
      { class: 'loop-toggle' },
      h('input', {
        type: 'checkbox',
        checked: player.clip?.loop !== false,
        onchange: (e) => {
          if (player.clip) {
            player.clip.loop = e.target.checked;
            commit('Loop');
          }
        },
      }),
      h('span', { text: 'LOOP' }),
    ),
    h(
      'label',
      { class: 'region-control', title: 'Loop region inside the clip' },
      h('span', { text: 'IN' }),
      h('input', {
        type: 'number',
        class: 'input mono tiny',
        min: 0,
        step: 0.1,
        value: loopRegion().start.toFixed(1),
        onchange: (e) => applyLoopRegion(container, e.target.value, loopRegion().end),
      }),
      h('span', { text: 'OUT' }),
      h('input', {
        type: 'number',
        class: 'input mono tiny',
        min: 0,
        step: 0.1,
        value: loopRegion().end.toFixed(1),
        onchange: (e) => applyLoopRegion(container, loopRegion().start, e.target.value),
      }),
      iconBtn('⌫', 'Clear the loop region', () => {
        const result = clearLoopRegion();
        toast(result.message, result.ok ? 'success' : 'error', 1800);
        renderTimeline(container);
      }),
    ),
    h('label', { class: 'speed-control' }, h('span', { text: 'SPEED' }), h('input', {
      type: 'number',
      class: 'input mono tiny',
      min: 0.1,
      max: 4,
      step: 0.1,
      value: player.speed,
      onchange: (e) => {
        player.speed = Math.max(0.1, Number(e.target.value) || 1);
      },
    })),
  );

  const clipSelect = h(
    'select',
    {
      class: 'select clip-select',
      onchange: (e) => setActiveClip(e.target.value),
    },
    (app.project?.clips || []).map((c) => h('option', { value: c.id, selected: c.id === player.clip?.id }, c.name)),
  );
  header.append(
    h('div', { class: 'timeline-title' }, h('span', { class: 'dock-badge', text: 'ANIMATION' }), clipSelect),
    transport,
    h(
      'div',
      { class: 'timeline-actions' },
      clip
        ? [
            btn('Key transform', () => {
              const res = addTransformKeys();
              toast(res.message, res.ok ? 'success' : 'error');
            }, { icon: '◆' }),
            btn('Pose + face', () => {
              const res = addPoseKeys();
              toast(res.message, res.ok ? 'success' : 'error');
            }, { icon: '☺' }),
            btn('Copy keys', () => {
              const result = copySelectedKeys();
              toast(result.message, result.ok ? 'success' : 'error', 2000);
            }, { icon: '⧉' }),
            btn('Paste keys', () => {
              const result = pasteKeys();
              toast(result.message, result.ok ? 'success' : 'error', 2000);
            }, { icon: '⇩' }),
            btn('Mirror', () => {
              const result = mirrorBoneTracks(player.clip);
              toast(result.message, result.ok ? 'success' : 'error', 2600);
              if (result.ok) renderTimeline(container);
            }, { icon: '⇋', title: 'Copy left bone keys onto the right bones, and right onto left' }),
            ...(['mocap', 'imported-video'].includes(clip.source) ? [
              btn('Motion take receipt', () => showMotionTakeReceipt(player.clip), {
                icon: '▤',
                title: 'Show metadata only for Animators Supervisor; no footage or keyframes',
              }),
            ] : []),
            btn('Marker', () => {
              const result = addMarker();
              toast(result.message, result.ok ? 'success' : 'error', 1800);
            }, { icon: '⚑', title: 'Add a marker at the playhead' }),
            btn('Audio cue', () => {
              const source = prompt('Audio cue source (HTTPS, relative path or data:audio)');
              if (!source) return;
              const label = prompt('Audio cue label', 'Audio cue') || '';
              const result = addAudioCue({ source, label });
              toast(result.message, result.ok ? 'success' : 'error', 2600);
              if (result.ok) renderTimeline(container);
            }, { icon: '♪', title: 'Add an audio cue at the playhead' }),
            iconBtn('⌫', 'Delete selected keys, or the keys at the playhead', () => {
              if (selectedKeyCount()) {
                const result = deleteSelectedKeys();
                toast(result.message, result.ok ? 'success' : 'error', 2000);
                return;
              }
              const count = deleteKeyAt(player.time);
              toast(`${count} key${count === 1 ? '' : 's'} removed.`, 'info', 1600);
            }),
            btn('New clip', () => {
              createEmptyClip(`Clip ${(app.project?.clips?.length || 0) + 1}`);
              toast('Clip created.', 'success');
            }, { icon: '＋' }),
          ]
        : btn('New clip', () => {
            createEmptyClip();
            toast('Clip created. Add a character and capture a pose.', 'success');
          }, { icon: '＋', variant: 'primary' }),
    ),
  );
  container.appendChild(header);
  appendVfxTimelineControl(header, clip, container);
  appendShaderTimelineControl(header, clip, container);
  appendCameraTimelineControl(header, clip, container);

  const layerBar = buildBlendLayers(container, clip);
  if (layerBar) container.appendChild(layerBar);

  const body = h('div', { class: 'timeline-body' });
  container.appendChild(body);
  if (!clip) {
    body.appendChild(emptyState('No clip loaded.', 'Create a clip, then use "Pose + face" to capture a keyframe.'));
    return;
  }
  const duration = Math.max(clip.duration || 1, 0.1);
  rulerEl = h(
    'div',
    { class: 'timeline-ruler', role: 'slider' },
    buildRulerTicks(duration),
    ...clipMarkers(clip).map((marker) =>
      h(
        'button',
        {
          type: 'button',
          class: `timeline-marker${marker.kind === 'audio' ? ' audio' : ''}`,
          style: { left: `${(marker.t / duration) * 100}%` },
          title: `${marker.kind === 'audio' ? 'Audio cue · ' : ''}${marker.label} · ${marker.t.toFixed(2)}s — click to seek, shift-click to remove`,
          'data-marker-id': marker.id,
          onclick: (event) => {
            event.stopPropagation();
            if (event.shiftKey || event.metaKey || event.ctrlKey) {
              const result = removeMarker(marker.id);
              toast(result.message, result.ok ? 'success' : 'error', 1600);
              return;
            }
            seek(marker.t);
            updatePlayhead();
          },
        },
        h('span', { class: 'timeline-marker-flag' }),
      ),
    ),
  );
  playhead = h('div', { class: 'playhead' });
  const scrub = (event) => {
    const rect = trackViewport.getBoundingClientRect();
    const x = THREE.MathUtils.clamp(event.clientX - rect.left, 0, rect.width);
    seek((x / rect.width) * duration);
    updatePlayhead();
  };
  trackViewport = h('div', { class: 'timeline-tracks' }, rulerEl);
  trackViewport.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.track-key, .timeline-marker')) return;
    trackViewport.setPointerCapture(event.pointerId);
    scrub(event);
    const move = (ev) => scrub(ev);
    const up = () => {
      trackViewport.removeEventListener('pointermove', move);
      trackViewport.removeEventListener('pointerup', up);
    };
    trackViewport.addEventListener('pointermove', move);
    trackViewport.addEventListener('pointerup', up);
  });

  const tracks = clip.tracks || [];
  if (!tracks.length) {
    trackViewport.appendChild(emptyState('No tracks yet.', 'Select a character and press "Pose + face", or select a prop and press "Key transform".'));
  } else {
    clipTrackGroups(clip).forEach((group) => {
      const collapsed = collapsedGroups.has(group.id);
      const groupHead = h(
        'button',
        {
          type: 'button',
          class: 'track-group-label',
          'aria-expanded': String(!collapsed),
          title: `${group.label} · ${group.tracks.length} track${group.tracks.length === 1 ? '' : 's'} — click to collapse, double-click to rename`,
          onclick: () => {
            if (collapsedGroups.has(group.id)) collapsedGroups.delete(group.id);
            else collapsedGroups.add(group.id);
            renderTimeline(container);
          },
          ondblclick: () => {
            const next = window.prompt('Track group name', group.label);
            if (!next) return;
            const result = renameTrackGroup(clip, group.id, next);
            toast(result.message, result.ok ? 'success' : 'error', 2600);
            if (result.ok) renderTimeline(container);
          },
        },
        h('span', { text: collapsed ? '▸' : '▾' }),
        h('span', { text: group.label }),
        h('span', { class: 'track-group-count', text: String(group.tracks.length) }),
      );
      trackViewport.appendChild(h('div', { class: 'track-group' }, groupHead));
      if (collapsed) return;
      group.tracks.forEach((track, trackOffset) => {
        const trackIndex = group.indexes[trackOffset];
        const row = h(
          'div',
          { class: 'track-row' },
          h('span', { class: 'track-label', text: trackLabelShort(track), title: trackLabelShort(track) }),
          h('div', { class: 'track-lane' }),
        );
        const lane = row.querySelector('.track-lane');
        (track.keys || []).forEach((key) => {
          lane.appendChild(
            h('button', {
              type: 'button',
              class: `track-key ${isKeySelected(trackIndex, key.t) ? 'selected' : ''}`,
              style: { left: `${(key.t / duration) * 100}%` },
              'data-track-index': String(trackIndex),
              'data-key-time': String(key.t),
              title: `${key.t.toFixed(2)}s — click to jump, shift-click to add to the selection`,
              onclick: (event) => {
                event.stopPropagation();
                const additive = event.shiftKey || event.metaKey || event.ctrlKey;
                selectTimelineKey(trackIndex, key.t, { additive });
                syncKeySelection(trackViewport);
                if (!additive) {
                  seek(key.t);
                  updatePlayhead();
                }
              },
            }),
          );
        });
        trackViewport.appendChild(row);
      });
    });
  }
  trackViewport.appendChild(playhead);
  body.append(
    h('div', { class: 'timeline-side' }, h('div', { class: 'timeline-side-head', text: 'TRACKS' }), groupedTrackLabels(clip)),
    trackViewport,
  );
  updatePlayhead();

  // Timeline snapping
  header.querySelector('.timeline-actions')?.appendChild(
    h(
      'label',
      { class: 'snap-control' },
      h('span', { text: 'SNAP' }),
      h(
        'select',
        {
          class: 'select tiny',
          onchange: (event) => {
            const option = setTimelineSnap(event.target.value);
            toast(option.id === 'off' ? 'Timeline snapping off.' : `Snapping keys and playhead to ${option.label}.`, 'info', 1800);
          },
        },
        TIMELINE_SNAP_OPTIONS.map((option) =>
          h('option', { value: option.id, selected: player.snap === option.id, text: option.label }),
        ),
      ),
    ),
  );

  // Key easing for the selected keys
  header.querySelector('.timeline-actions')?.appendChild(
    h(
      'label',
      { class: 'ease-control' },
      h('span', { text: 'EASE' }),
      h(
        'select',
        {
          class: 'select tiny',
          onchange: (event) => {
            const result = setSelectedKeyEasing(event.target.value);
            toast(result.message, result.ok ? 'success' : 'error', 1800);
          },
        },
        KEY_EASINGS.map((ease) => h('option', { value: ease, text: ease })),
      ),
    ),
  );

  // Clip duration field
  header.querySelector('.timeline-actions')?.appendChild(
    h(
      'label',
      { class: 'duration-field' },
      h('span', { text: 'DUR' }),
      h('input', {
        type: 'number',
        class: 'input mono tiny',
        step: 0.1,
        min: 0.2,
        value: duration.toFixed(1),
        onchange: (e) => {
          setClipDuration(Number(e.target.value));
          renderTimeline(container);
        },
      }),
    ),
  );
}

function buildBlendLayers(container, clip) {
  const layers = clipLayers(clip);
  const allClips = app.project?.clips || [];
  const sources = allClips.filter((entry) => entry.id !== clip.id);
  if (!layers.length && !sources.length) return null;
  const sourceSelect = h(
    'select',
    { class: 'select tiny', 'aria-label': 'Blend source clip' },
    sources.map((entry) => h('option', { value: entry.id, text: entry.name })),
  );
  const applyLayerChange = (result, kind = 'success') => {
    toast(result.message, result.ok ? kind : 'error', 1600);
    applyAt(player.time);
  };
  const rows = layers.map((layer) => {
    const source = allClips.find((entry) => entry.id === layer.clipId);
    const additive = layer.mode === 'additive';
    const percent = h('span', { class: 'timeline-layer-weight', text: `${Math.round(layer.weight * 100)}%` });
    return h(
      'div',
      { class: `timeline-layer-row ${layer.muted ? 'muted' : ''} ${additive ? 'additive' : ''}`.trim() },
      h('span', { class: 'timeline-layer-name', text: layer.name || source?.name || 'Layer', title: source ? `${additive ? 'Adds' : 'Blends'} “${source.name}”` : 'Source clip is missing' }),
      h('input', {
        type: 'range',
        class: 'range',
        min: 0,
        max: 1,
        step: 0.05,
        value: layer.weight,
        'aria-label': `Blend weight for ${layer.name}`,
        oninput: (event) => {
          const value = Number(event.target.value);
          percent.textContent = `${Math.round(value * 100)}%`;
          setClipLayerWeight(clip, layer.id, value, { commitChange: false });
          applyAt(player.time);
        },
        onchange: (event) => applyLayerChange(setClipLayerWeight(clip, layer.id, Number(event.target.value))),
      }),
      percent,
      iconBtn(layer.muted ? '○' : '◉', layer.muted ? 'Unmute blend layer' : 'Mute blend layer', () => {
        applyLayerChange(setClipLayerMuted(clip, layer.id, !layer.muted));
      }),
      iconBtn(additive ? '≈' : '◐', additive ? 'Switch to blend mode' : 'Switch to additive mode', () => {
        applyLayerChange(setClipLayerMode(clip, layer.id, additive ? 'blend' : 'additive'));
      }),
      iconBtn('⌫', 'Remove blend layer', () => {
        applyLayerChange(removeClipLayer(clip, layer.id), 'info');
      }),
    );
  });
  return h(
    'div',
    { class: 'timeline-layers' },
    h('span', { class: 'timeline-layers-title', text: `BLEND ${layers.length}` }),
    ...rows,
    h(
      'div',
      { class: 'timeline-layer-add' },
      sources.length ? sourceSelect : null,
      btn('Add blend', () => {
        const result = addClipLayer(clip, { clipId: sourceSelect.value });
        toast(result.message, result.ok ? 'success' : 'error', 2200);
        if (result.ok) renderTimeline(container);
        applyAt(player.time);
      }, { icon: '＋', disabled: !sources.length, title: sources.length ? 'Blend another clip over this one' : 'Create a second clip to blend' }),
    ),
  );
}

function applyLoopRegion(container, start, end) {
  const result = setLoopRegion(Number(start), Number(end));
  toast(result.message, result.ok ? 'success' : 'error', 1800);
  renderTimeline(container);
}

function syncKeySelection(scope) {
  scope.querySelectorAll('.track-key').forEach((element) => {
    element.classList.toggle(
      'selected',
      isKeySelected(Number(element.dataset.trackIndex), Number(element.dataset.keyTime)),
    );
  });
}

function updatePlayhead() {
  if (!playhead || !timelineEl || !trackViewport) return;
  const duration = Math.max(player.clip?.duration || 1, 0.1);
  const pct = THREE.MathUtils.clamp(player.time / duration, 0, 1);
  playhead.style.left = `${pct * 100}%`;
  const timeEl = timelineEl.querySelector('.time-display');
  if (timeEl) timeEl.textContent = formatTime(player.time);
  const totalEl = timelineEl.querySelector('.time-total');
  if (totalEl) totalEl.textContent = `/ ${formatTime(duration)}`;
}

function groupedTrackLabels(clip) {
  const groups = clipTrackGroups(clip).length;
  const count = clip.tracks?.length || 0;
  return h('div', { class: 'track-side-list' }, [
    h('span', { text: `${groups} group${groups === 1 ? '' : 's'} · ${count} tracks` }),
    h('span', { class: 'muted tiny', text: `${player.clip?.source || 'manual'}` }),
  ]);
}

function trackLabelShort(track) {
  if (track.path?.startsWith('expr:')) return `face · ${track.path.slice(5)}`;
  if (track.path?.startsWith('vfx:')) return `VFX · ${track.path.slice(4)}`;
  if (track.path?.startsWith('shader:')) return `Shader · ${track.path.slice(7)}`;
  if (track.bone) return track.bone;
  return track.path;
}

/** Compact VFX key control for the selected particle system. */
let vfxControlParam = 'opacity';

function appendVfxTimelineControl(header, clip, container) {
  const target = app.selection.find((object) => object.isPoints && object.userData?.id);
  const actions = header.querySelector('.timeline-actions');
  if (!clip || !target || !actions) return;
  let param = VFX_TRACK_PARAMS.includes(vfxControlParam) ? vfxControlParam : 'opacity';
  const seedValue = () => {
    const track = clip.tracks?.find((entry) => entry.targetId === target.userData.id && entry.path === `vfx:${param}`);
    const sampled = track ? sampleTrack(track, player.time, clip) : null;
    return Number.isFinite(Number(sampled)) ? Number(sampled) : vfxParamValue(target, param);
  };
  const initial = VFX_TRACK_RANGES[param];
  const value = h('input', {
    type: 'number',
    class: 'input mono tiny vfx-value',
    min: initial.min,
    max: initial.max,
    step: initial.step,
    value: seedValue().toFixed(2),
    'aria-label': 'VFX value',
  });
  const paramSelect = h(
    'select',
    { class: 'select tiny vfx-param', 'aria-label': 'VFX parameter' },
    VFX_TRACK_PARAMS.map((entry) => h('option', { value: entry, selected: entry === param, text: entry })),
  );
  const syncRange = () => {
    const range = VFX_TRACK_RANGES[param];
    value.min = String(range.min);
    value.max = String(range.max);
    value.step = String(range.step);
    value.value = seedValue().toFixed(2);
  };
  paramSelect.addEventListener('change', () => {
    param = paramSelect.value;
    vfxControlParam = param;
    syncRange();
  });
  const apply = (remove) => {
    const result = keyVfxTrack({ target, param, value: Number(value.value), remove });
    toast(result.message, result.ok ? 'success' : 'error', 2200);
    if (result.ok) renderTimeline(container);
  };
  actions.appendChild(
    h(
      'div',
      { class: 'vfx-key-control', title: 'Key the selected particle system at the playhead' },
      h('span', { class: 'vfx-key-label', text: 'VFX' }),
      paramSelect,
      value,
      btn('Key', () => apply(false), { icon: '◆', title: 'Create or update this VFX key at the playhead' }),
      iconBtn('⌫', 'Remove the VFX key at the playhead', () => apply(true)),
    ),
  );
}

let shaderControlParam = 'opacity';

function appendShaderTimelineControl(header, clip, container) {
  const target = app.selection.find((object) => object.isMesh && object.material?.userData?.shaderGraph);
  const actions = header.querySelector('.timeline-actions');
  if (!clip || !target || !actions) return;
  let param = SHADER_TRACK_PARAMS.includes(shaderControlParam) ? shaderControlParam : 'opacity';
  const seedValue = () => {
    const track = clip.tracks?.find((entry) => entry.targetId === target.userData.id && entry.path === `shader:${param}`);
    const sampled = track ? sampleTrack(track, player.time, clip) : null;
    return Number.isFinite(Number(sampled)) ? Number(sampled) : shaderParamValue(target, param);
  };
  const initial = SHADER_TRACK_RANGES[param];
  const value = h('input', {
    type: 'number',
    class: 'input mono tiny vfx-value',
    min: initial.min,
    max: initial.max,
    step: initial.step,
    value: seedValue().toFixed(2),
    'aria-label': 'Shader parameter value',
  });
  const paramSelect = h(
    'select',
    { class: 'select tiny vfx-param', 'aria-label': 'Shader parameter' },
    SHADER_TRACK_PARAMS.map((entry) => h('option', { value: entry, selected: entry === param, text: entry })),
  );
  const syncRange = () => {
    const range = SHADER_TRACK_RANGES[param];
    value.min = String(range.min);
    value.max = String(range.max);
    value.step = String(range.step);
    value.value = seedValue().toFixed(2);
  };
  paramSelect.addEventListener('change', () => {
    param = paramSelect.value;
    shaderControlParam = param;
    syncRange();
  });
  const apply = (remove) => {
    const result = keyShaderTrack({ target, param, value: Number(value.value), remove });
    toast(result.message, result.ok ? 'success' : 'error', 2200);
    if (result.ok) renderTimeline(container);
  };
  actions.appendChild(
    h(
      'div',
      { class: 'vfx-key-control', title: 'Key the selected shader graph at the playhead' },
      h('span', { class: 'vfx-key-label', text: 'SHADER' }),
      paramSelect,
      value,
      btn('Key', () => apply(false), { icon: '◆', title: 'Create or update this shader key at the playhead' }),
      iconBtn('⌫', 'Remove the shader key at the playhead', () => apply(true)),
    ),
  );
}

let cameraControlWhich = 'position';

function appendCameraTimelineControl(header, clip, container) {
  const actions = header.querySelector('.timeline-actions');
  if (!clip || !actions) return;
  const paramSelect = h(
    'select',
    { class: 'select tiny vfx-param', 'aria-label': 'Camera track' },
    ['position', 'target'].map((entry) => h('option', { value: entry, selected: entry === cameraControlWhich, text: entry })),
  );
  paramSelect.addEventListener('change', () => {
    cameraControlWhich = paramSelect.value;
  });
  const apply = (remove) => {
    const value = remove ? null : cameraTrackValue(cameraControlWhich);
    const result = keyCameraTrack({ which: cameraControlWhich, value, remove });
    toast(result.message, result.ok ? 'success' : 'error', 2200);
    if (result.ok) renderTimeline(container);
  };
  actions.appendChild(
    h(
      'div',
      { class: 'vfx-key-control', title: 'Key the editor camera at the playhead' },
      h('span', { class: 'vfx-key-label', text: 'CAMERA' }),
      paramSelect,
      btn('Key', () => apply(false), { icon: '◆', title: 'Create or update this camera key at the playhead' }),
      iconBtn('⌫', 'Remove the camera key at the playhead', () => apply(true)),
      btn(cameraShakeState(clip).enabled ? 'Shake off' : 'Shake', () => {
        const result = toggleCameraShake();
        toast(result.message, result.ok ? 'success' : 'error', 2200);
        if (result.ok) renderTimeline(container);
      }, { title: 'Toggle deterministic handheld shake on this clip' }),
    ),
  );
}

function buildRulerTicks(duration) {
  const ticks = [];
  const steps = Math.min(12, Math.max(4, Math.round(duration * 2)));
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * duration;
    ticks.push(h('span', { class: 'ruler-tick', style: { left: `${(i / steps) * 100}%` }, text: `${t.toFixed(t < 10 ? 1 : 0)}s` }));
  }
  return ticks;
}

/* ------------------------------------------------------------------ *
 * Film strip
 * ------------------------------------------------------------------ */

let filmEl = null;

export function renderFilmStrip(container) {
  container.innerHTML = '';
  container.classList.add('filmstrip');
  filmEl = container;
  let film;
  try {
    film = ensureFilm();
  } catch {
    return;
  }
  const total = filmDuration(film);
  const head = h(
    'div',
    { class: 'filmstrip-head' },
    h('div', { class: 'filmstrip-title' }, h('span', { class: 'dock-badge', text: 'STORYBOARD' }), h('strong', { text: film.title })),
    h('span', { class: 'muted mono', text: `${film.shots.length} SHOTS · ${total.toFixed(1)}s` }),
    h(
      'div',
      { class: 'filmstrip-actions' },
      btn('+ Shot', () => {
        addShot({});
        renderFilmStrip(container);
      }, { icon: '＋' }),
      btn(director.active ? 'Stop' : 'Play film', () => {
        if (director.active) stopFilm();
        else playFilmFromStrip();
      }, { icon: director.active ? '■' : '▶', variant: 'primary' }),
      btn('Record', () => recordFilmFromStrip(), { icon: '◉' }),
    ),
  );
  container.appendChild(head);
  const track = h('div', { class: 'shot-strip' });
  if (!film.shots.length) {
    track.appendChild(emptyState('No shots yet.', 'Open Film and generate a storyboard.'));
  }
  film.shots.forEach((shot, index) => {
    const selected = ui.activeShotId === shot.id;
    track.appendChild(
      h(
        'div',
        {
          class: `shot-card ${selected ? 'selected' : ''}`,
          role: 'button',
          tabindex: '0',
          onclick: () => {
            ui.activeShotId = shot.id;
            previewShot(shot);
            emit('film:shot-selected', { shot });
            renderFilmStrip(container);
            renderInspector();
          },
          ondblclick: () => playShot(shot),
        },
        h('div', { class: 'shot-card-top' }, h('span', { text: String(index + 1).padStart(2, '0') }), h('span', { class: 'shot-duration', text: `${shot.duration.toFixed(1)}s` })),
        h('strong', { text: shot.name }),
        h('span', { class: 'shot-action', text: shot.action || 'Idle' }),
        h('div', { class: 'shot-mini-actions' }, [
          iconBtn('▶', 'Play shot', (e) => {
            e.stopPropagation();
            playShot(shot);
          }),
          iconBtn('←', 'Move earlier', (e) => {
            e.stopPropagation();
            moveShot(shot.id, -1);
          }),
          iconBtn('→', 'Move later', (e) => {
            e.stopPropagation();
            moveShot(shot.id, 1);
          }),
        ]),
      ),
    );
  });
  container.appendChild(track);
}

async function playFilmFromStrip() {
  const { startFilm } = await import('../film/director.js');
  const film = activeFilm();
  if (!film.shots.length) {
    toast('Generate a storyboard first.', 'info');
    return;
  }
  document.body.classList.add('directing');
  startFilm(film).then((result) => {
    document.body.classList.remove('directing');
    if (result.ok) toast(`Film played: ${result.shots} shots.`, 'success');
  });
}

async function recordFilmFromStrip() {
  const film = activeFilm();
  if (!film.shots.length) {
    toast('Generate a storyboard first.', 'info');
    return;
  }
  toast('Recording film to WebM…', 'info', 2400);
  const result = await recordFilm({});
  if (result.ok && result.blob) {
    ui.lastRecording = result;
    saveRecording(result.blob, result.filename);
    toast(`Film recorded (${(result.blob.size / 1e6).toFixed(1)} MB).`, 'success', 4600);
    emit('film:recorded', result);
  } else {
    toast('Recording failed or was cancelled.', 'error');
  }
}

/* ------------------------------------------------------------------ *
 * Initialisation
 * ------------------------------------------------------------------ */

export function initPanels() {
  initDirector();
  const refreshOutliner = debounce(renderOutliner, 120);
  const refreshInspector = debounce(renderInspector, 60);
  const refreshTimelineSelection = debounce(() => {
    if (timelineEl?.isConnected) renderTimeline(timelineEl);
  }, 80);
  on('selection:changed', () => {
    refreshOutliner();
    refreshInspector();
    refreshTimelineSelection();
  });
  on('project:changed', refreshOutliner);
  on('history:changed', refreshOutliner);
  on('project:loaded', () => {
    refreshOutliner();
    refreshInspector();
    if (timelineEl?.isConnected) renderTimeline(timelineEl);
    if (filmEl?.isConnected) renderFilmStrip(filmEl);
  });
  on('timeline:changed', () => {
    if (timelineEl?.isConnected) renderTimeline(timelineEl);
    refreshInspector();
  });
  on('timeline:tick', () => updatePlayhead());
  on('timeline:clip', () => {
    if (timelineEl?.isConnected) renderTimeline(timelineEl);
  });
  on('timeline:transport', () => {
    if (timelineEl?.isConnected) renderTimeline(timelineEl);
  });
  on('film:changed', () => {
    if (filmEl?.isConnected) renderFilmStrip(filmEl);
  });
  on('film:recorded', () => {
    if (filmEl?.isConnected) renderFilmStrip(filmEl);
  });
  renderOutliner();
  renderInspector();
  ensureProjectClips();
  if (!player.clip && app.project?.clips?.length) {
    app.project.activeClipId = app.project.clips[0].id;
    syncClip();
  }
  on('film:shot-selected', () => {
    if (filmEl?.isConnected) renderFilmStrip(filmEl);
  });
}
