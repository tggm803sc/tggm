/**
 * Studio 2026 avatar creator.
 *
 * A live preview of the exact figure the street, venues and the van render.
 * The default body is the licensed Casual Man rig; its authored face, hair and
 * outfit are fixed, so those controls are disabled while it is selected. The
 * editable Studio 2026 procedural body remains as the fallback and writes the
 * same parameter save (face shape, eyes, brows, skin and finish, hair, facial
 * hair, body, height and wardrobe). There is no baked mesh and no second
 * character pipeline beyond those two documented sources.
 */
import * as THREE from 'three';
import { h } from '../../ui/dom.js';
import {
  APPEARANCE,
  STUDIO_OPTIONS,
  defaultAvatarConfig,
  resolveStudioLook,
  validateAvatarConfig,
} from '../avatar-config.js';
import { AVATAR_OUTFITS, avatarOutfitById } from '../game/character-catalog.js';
import { buildStudioCharacter } from '../game/character-2026.js';
import {
  PLAYER_IDENTITY,
  createPlayerIdentityFigure,
  loadPlayerIdentity,
} from '../game/player-identity.js';
import { animateAvatar } from '../game/meshes.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const PREVIEW_CLIPS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'talk', label: 'Talk' },
  { id: 'perform', label: 'Perform' },
];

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

export function openAvatarStudio({ avatar, onSave, onClose = () => {} } = {}) {
  const preview = { ...defaultAvatarConfig(), ...(avatar || {}) };
  let character = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let turntable = null;
  let resizeObserver = null;
  let disposed = false;
  let rebuildTimer = null;
  let clip = 'idle';
  let drag = null;
  let spin = 0.25;
  let portrait = false;
  let identityResource = null;
  let identityFigure = null;
  let figureToken = 0;
  preview.bodySource = preview.bodySource === 'procedural' ? 'procedural' : 'licensed';

  const canvasHost = h('div', { class: 'w-studio-stage' });
  const status = h('p', { class: 'w-studio-status', text: 'Sculpting figure…' });
  const errorLine = h('p', { class: 'w-error hidden', text: '' });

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
  const clipRow = h('div', { class: 'w-studio-clips' });
  const colorwaySelect = h(
    'select',
    {
      class: 'w-select',
      'aria-label': 'Colourway',
      onchange: (event) => {
        preview.outfit = event.target.value;
        rebuildFigure();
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

  const overlay = h(
    'div',
    { class: 'w-avatar-studio', role: 'dialog', 'aria-label': 'Avatar creator' },
    h(
      'div',
      { class: 'w-studio-shell' },
      h(
        'header',
        { class: 'w-studio-head' },
        h(
          'div',
          {},
          h('span', { class: 'w-kicker', text: 'CHARACTER STUDIO 2026' }),
          h('h2', { text: 'Build the person Meridian sees' }),
          h('p', {
            class: 'w-fineprint',
            text: 'A licensed CC0 rig is the default identity. The Studio 2026 procedural body is the editable fallback; both use the same save.',
          }),
        ),
        h(
          'div',
          { class: 'w-studio-head-actions' },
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
            text: 'Face detail',
            onclick: (event) => {
              portrait = !portrait;
              event.currentTarget.textContent = portrait ? 'Full body' : 'Face detail';
              spin = portrait ? 0 : 0.25;
              if (character) rebuildCamera();
            },
          }),
          h('button', {
            class: 'w-icon-btn',
            type: 'button',
            text: '✕',
            'aria-label': 'Close avatar creator',
            onclick: () => close(),
          }),
        ),
      ),
      h(
        'div',
        { class: 'w-studio-body' },
        h('div', { class: 'w-studio-preview' }, canvasHost, status),
        h(
          'div',
          { class: 'w-studio-controls' },
          h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
          h('span', { class: 'w-label', text: 'Body source' }),
          sourceRow,
          sourceNote,
          h('span', { class: 'w-label', text: 'Wardrobe' }),
          outfitRow,
          h('span', { class: 'w-label', text: 'Colourway' }),
          colorwaySelect,
          h('span', { class: 'w-label', text: 'Body' }),
          bodyRow,
          h(
            'div',
            { class: 'w-two-col' },
            h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Height' }), heightRange, heightValue),
            h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Build' }), buildRange, buildValue),
          ),
          h('span', { class: 'w-label', text: 'Face' }),
          faceRow,
          h('span', { class: 'w-label', text: 'Eyes' }),
          eyeRow,
          h('span', { class: 'w-label', text: 'Brows' }),
          browRow,
          h('span', { class: 'w-label', text: 'Skin' }),
          skinRow,
          h('span', { class: 'w-label', text: 'Skin finish' }),
          finishRow,
          h('span', { class: 'w-label', text: 'Hair' }),
          hairRow,
          h('span', { class: 'w-label', text: 'Hair colour' }),
          hairColorRow,
          h('span', { class: 'w-label', text: 'Facial hair' }),
          beardRow,
          h('span', { class: 'w-label', text: 'Animation' }),
          clipRow,
          errorLine,
        ),
      ),
      h(
        'footer',
        { class: 'w-studio-foot' },
        h('p', {
          class: 'w-fineprint',
          text: 'Saved with your career. Cash, reputation, bookings, missions and relationships are untouched. Existing saves keep their career and move to the licensed identity unless you choose the Studio 2026 fallback.',
        }),
        h(
          'div',
          { class: 'w-studio-actions' },
          h('button', { class: 'w-btn', type: 'button', text: 'Cancel', onclick: () => close() }),
          h('button', { class: 'w-btn primary', type: 'button', text: 'Save look', onclick: () => save() }),
        ),
      ),
    ),
  );

  document.body.appendChild(overlay);
  document.body.classList.add('w-studio-open');

  // ------------------------------------------------------------- renderer ---

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvasHost.appendChild(renderer.domElement);
  } catch (error) {
    console.warn('[studio] WebGL unavailable', error);
    status.textContent = 'This device cannot render the 3D preview. The look still saves.';
  }

  if (renderer) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    camera.position.set(0, 1.15, 4.25);
    camera.lookAt(0, 0.98, 0);

    scene.add(new THREE.HemisphereLight('#c9d8ee', '#241a14', 1.6));
    const key = new THREE.DirectionalLight('#fff0dd', 3.1);
    key.position.set(1.6, 3.4, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0008;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#7cf6c9', 1.9);
    rim.position.set(-2.4, 2.1, -1.4);
    scene.add(rim);
    const fill = new THREE.PointLight('#9fc0ff', 7, 6, 2);
    fill.position.set(-1.6, 1.2, 2.2);
    scene.add(fill);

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

    // Drag to inspect the profile; otherwise the figure turns slowly.
    renderer.domElement.addEventListener('pointerdown', (event) => {
      drag = { x: event.clientX, yaw: turntable.rotation.y };
      renderer.domElement.setPointerCapture?.(event.pointerId);
    });
    renderer.domElement.addEventListener('pointermove', (event) => {
      if (!drag) return;
      turntable.rotation.y = drag.yaw + (event.clientX - drag.x) * 0.01;
      spin = 0;
    });
    renderer.domElement.addEventListener('pointerup', () => {
      drag = null;
      spin = 0.25;
    });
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
    // Portrait panels need a slightly wider lens to keep the figure whole.
    camera.fov = height > width ? 38 : 30;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    if (disposed) return;
    const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    clock += delta;
    if (turntable && !drag) turntable.rotation.y += delta * spin;
    if (identityFigure) {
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
    }
    renderer.render(scene, camera);
  }

  // --------------------------------------------------------------- figure ---

  function rebuildCamera() {
    if (!character) return;
    const licensed = !!identityFigure;
    const height = licensed
      ? PLAYER_IDENTITY.height * Math.min(1.15, Math.max(0.85, Number(preview.heightScale) || 1))
      : character.userData.rig.height;
    if (portrait) {
      const focusY = licensed ? height * 0.92 : character.userData.rig.headGroup.position.y + height * 0.012;
      camera.position.set(0, focusY, licensed ? 0.78 : 0.8);
      camera.lookAt(0, focusY, 0);
      camera.fov = 26;
    } else {
      camera.position.set(0, Math.max(1.05, height * 0.64), licensed ? 4.6 : 4.25);
      camera.lookAt(0, height * 0.5, 0);
      camera.fov = 30;
    }
    camera.updateProjectionMatrix();
  }

  function clearFigure() {
    const token = ++figureToken;
    if (identityFigure) {
      turntable.remove(identityFigure.lod);
      identityFigure.dispose();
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

  function addProceduralFigure() {
    character = buildStudioCharacter(preview, { detail: 'hero' });
    character.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.frustumCulled = false;
      }
    });
    turntable.add(character);
    rebuildCamera();
    const outfit = avatarOutfitById(preview.castOutfit) || AVATAR_OUTFITS[0];
    status.textContent = `${outfit.label} · ${outfit.wear} · Studio 2026 fallback`;
  }

  async function rebuildFigure() {
    if (!renderer) return;
    const token = clearFigure();
    errorLine.classList.add('hidden');
    if (preview.bodySource === 'procedural') {
      addProceduralFigure();
      return;
    }
    status.textContent = 'Loading licensed identity…';
    try {
      identityResource ||= await loadPlayerIdentity();
      if (disposed || token !== figureToken) return;
      identityFigure = createPlayerIdentityFigure({ resource: identityResource, role: clip });
      character = identityFigure.lod;
      const clamp = (value) => Math.min(1.15, Math.max(0.85, Number(value) || 1));
      character.scale.set(clamp(preview.buildScale), clamp(preview.heightScale), clamp(preview.buildScale));
      character.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.frustumCulled = false;
        }
      });
      turntable.add(character);
      rebuildCamera();
      status.textContent = `${PLAYER_IDENTITY.label} · ${PLAYER_IDENTITY.license} · 54-joint rig`;
    } catch (error) {
      if (disposed || token !== figureToken) return;
      preview.bodySource = 'procedural';
      renderSource();
      errorLine.textContent = `Licensed identity unavailable (${error.message}); showing the Studio 2026 fallback.`;
      errorLine.classList.remove('hidden');
      await rebuildFigure();
    }
  }

  function setRowEnabled(row, enabled) {
    row.querySelectorAll('button').forEach((button) => {
      button.disabled = !enabled;
    });
    row.classList.toggle('is-locked', !enabled);
  }

  function syncControlState() {
    const licensed = preview.bodySource !== 'procedural';
    [outfitRow, bodyRow, faceRow, eyeRow, browRow, skinRow, finishRow, hairRow, hairColorRow, beardRow].forEach((row) => {
      setRowEnabled(row, !licensed);
    });
    colorwaySelect.disabled = licensed;
    sourceNote.textContent = licensed
      ? 'The licensed rig has a fixed authored face, hair and outfit. Switch to the Studio 2026 fallback to edit them.'
      : 'Editable procedural fallback. The licensed rig is still the default in the world.';
  }

  function renderSource() {
    preview.bodySource = preview.bodySource === 'procedural' ? 'procedural' : 'licensed';
    optionButtons(
      sourceRow,
      [
        { id: 'licensed', label: `Licensed · ${PLAYER_IDENTITY.label} (CC0)` },
        { id: 'procedural', label: 'Studio 2026 fallback' },
      ],
      preview.bodySource,
      (id) => {
        if (id === preview.bodySource) return;
        preview.bodySource = id;
        renderSource();
        rebuildFigure();
      },
    );
    syncControlState();
  }

  // --------------------------------------------------------------- controls --

  function renderOutfits() {
    optionButtons(
      outfitRow,
      AVATAR_OUTFITS,
      preview.castOutfit,
      (id) => {
        preview.castOutfit = id;
        renderOutfits();
        rebuildFigure();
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
    });
    syncControlState();
  }

  function renderFace() {
    const look = resolveStudioLook(preview);
    optionButtons(faceRow, STUDIO_OPTIONS.face, look.face, (id) => {
      preview.face = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(eyeRow, STUDIO_OPTIONS.eyes, look.eyes, (id) => {
      preview.eyes = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(browRow, STUDIO_OPTIONS.brow, look.brow, (id) => {
      preview.brow = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(skinRow, APPEARANCE.skinTones, preview.skin, (id) => {
      preview.skin = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(finishRow, STUDIO_OPTIONS.skinFinish, look.skinFinish, (id) => {
      preview.skinFinish = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(hairRow, APPEARANCE.hairStyles, preview.hair, (id) => {
      preview.hair = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(hairColorRow, APPEARANCE.hairColors, preview.hairColor, (id) => {
      preview.hairColor = id;
      renderFace();
      rebuildFigure();
    });
    optionButtons(beardRow, STUDIO_OPTIONS.facialHair, look.facialHair, (id) => {
      preview.facialHair = id;
      renderFace();
      rebuildFigure();
    });
    syncControlState();
  }

  function renderClips() {
    optionButtons(clipRow, PREVIEW_CLIPS, clip, (id) => {
      clip = id;
      renderClips();
    }, 'w-studio-clip');
  }

  function save() {
    const check = validateAvatarConfig(preview);
    if (!check.ok) {
      errorLine.textContent = check.errors[0];
      errorLine.classList.remove('hidden');
      return;
    }
    onSave?.({ ...preview, name: String(preview.name).trim() });
    close();
  }

  function close() {
    if (disposed) return;
    disposed = true;
    if (rebuildTimer) clearTimeout(rebuildTimer);
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    }
    resizeObserver?.disconnect();
    if (identityFigure) {
      identityFigure.dispose();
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

  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  document.addEventListener('keydown', onKey);

  renderSource();
  renderOutfits();
  renderBody();
  renderFace();
  renderClips();
  if (renderer) rebuildFigure();

  return { close };
}

