/**
 * Studio 2026 avatar creator.
 *
 * A live preview of the exact figure the street, venues and the van render.
 * The studio writes parameters only: face shape, eyes, brows, skin and finish,
 * hair, facial hair, body, height and wardrobe. There is no baked mesh and no
 * second character pipeline, so what is saved here is what Meridian sees.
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
            text: 'Sculpted face and body geometry, layered hair and PBR fabric. One identity across the creator, the street and every room.',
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
          h('span', { class: 'w-label', text: 'Wardrobe' }),
          outfitRow,
          h('span', { class: 'w-label', text: 'Colourway' }),
          h(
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
          ),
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
          text: 'Saved with your career. Cash, reputation, bookings, missions and relationships are untouched. Old saves load with the 2026 defaults.',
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
    if (character) {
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
    const rig = character.userData.rig;
    if (portrait) {
      camera.position.set(0, rig.headGroup.position.y + rig.height * 0.012, 0.8);
      camera.lookAt(0, rig.headGroup.position.y + rig.height * 0.012, 0);
      camera.fov = 26;
    } else {
      camera.position.set(0, Math.max(1.05, rig.height * 0.64), 4.25);
      camera.lookAt(0, rig.height * 0.5, 0);
      camera.fov = 30;
    }
    camera.updateProjectionMatrix();
  }

  function rebuildFigure() {
    if (!renderer) return;
    if (character) {
      turntable.remove(character);
      character.traverse((node) => {
        if (node.isMesh) node.geometry?.dispose?.();
      });
    }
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
    status.textContent = `${outfit.label} · ${outfit.wear} · Studio 2026`;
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
    if (character) {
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

  renderOutfits();
  renderBody();
  renderFace();
  renderClips();
  if (renderer) rebuildFigure();

  return { close };
}

