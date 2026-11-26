/**
 * Avatar creator.
 *
 * A live preview of the player's authored figure, built from the same modular
 * outfits and shared clip library the district cast uses. Nothing here invents
 * a look the street cannot render: the studio saves parameters, and the session
 * rebuilds the player from those parameters.
 *
 * The panel is deliberately flat: outfit, body, height/build and an animation
 * inspector. Save writes only `profile.avatar` (see `applyAvatarToSave`).
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { h } from '../../ui/dom.js';
import { APPEARANCE, defaultAvatarConfig, validateAvatarConfig } from '../avatar-config.js';
import { avatarOutfitById, AVATAR_OUTFITS, CAST_CLIP_LIBRARY } from '../game/character-catalog.js';
import { loadAuthoredCharacter } from '../game/characters.js';

const CLIP_ORDER = new Map(CAST_CLIP_LIBRARY.map((entry, index) => [entry.clip, index]));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function outfitFor(preview) {
  return avatarOutfitById(preview.castOutfit) || AVATAR_OUTFITS[0];
}

/**
 * Open the creator over the current screen. `onSave` receives a validated
 * avatar config; `onClose` runs after the panel is gone either way.
 */
export function openAvatarStudio({ avatar, onSave, onClose = () => {} } = {}) {
  const preview = { ...defaultAvatarConfig(), ...(avatar || {}) };
  let resource = null;
  let model = null;
  let mixer = null;
  let action = null;
  let selectedClip = 'Idle';
  let disposed = false;
  let loadToken = 0;
  let last = performance.now();

  const canvasHost = h('div', { class: 'w-studio-stage' });
  const status = h('p', { class: 'w-studio-status', text: 'Loading outfit…' });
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
  const clipRow = h('div', { class: 'w-studio-clips' });
  const bodyRow = h('div', { class: 'w-option-row' });

  const heightValue = h('span', { class: 'w-studio-value', text: `${Math.round(preview.heightScale * 100)}%` });
  const buildValue = h('span', { class: 'w-studio-value', text: `${Math.round(preview.buildScale * 100)}%` });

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
      applyPreviewScale();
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
      applyPreviewScale();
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
          h('span', { class: 'w-kicker', text: 'AVATAR CREATOR' }),
          h('h2', { text: 'Build the person Meridian sees' }),
        ),
        h('button', {
          class: 'w-icon-btn',
          type: 'button',
          text: '✕',
          'aria-label': 'Close avatar creator',
          onclick: () => close(),
        }),
      ),
      h(
        'div',
        { class: 'w-studio-body' },
        h('div', { class: 'w-studio-preview' }, canvasHost, status),
        h(
          'div',
          { class: 'w-studio-controls' },
          h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Name' }), nameInput),
          h('span', { class: 'w-label', text: 'Outfit' }),
          outfitRow,
          h('span', { class: 'w-label', text: 'Body' }),
          bodyRow,
          h(
            'div',
            { class: 'w-two-col' },
            h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Height' }), heightRange, heightValue),
            h('label', { class: 'w-field' }, h('span', { class: 'w-label', text: 'Build' }), buildRange, buildValue),
          ),
          h('span', { class: 'w-label', text: 'Animation' }),
          clipRow,
          errorLine,
        ),
      ),
      h(
        'footer',
        { class: 'w-studio-foot' },
        h('p', { class: 'w-fineprint', text: 'Saved with your career. Cash, reputation, bookings and progression are untouched.' }),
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

  let renderer = null;
  let scene = null;
  let camera = null;
  let turntable = null;
  let resizeObserver = null;

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasHost.appendChild(renderer.domElement);
  } catch (error) {
    console.warn('[avatar] WebGL unavailable', error);
    status.textContent = 'This device cannot render the 3D preview. The look still saves.';
  }

  if (renderer) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 24);
    camera.position.set(1.15, 1.42, 3.1);
    camera.lookAt(0, 0.95, 0);

    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x141a24, 1.35));
    const key = new THREE.DirectionalLight(0xfff1de, 2.1);
    key.position.set(2.4, 4.2, 3.2);
    scene.add(key);
    const rim = new THREE.PointLight(0x7cf6c9, 8, 7, 2);
    rim.position.set(-2.2, 1.9, -1.6);
    scene.add(rim);
    const fill = new THREE.PointLight(0x8fb6ff, 4, 6, 2);
    fill.position.set(-1.4, 1.1, 2.4);
    scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.92, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.001;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.02, 64),
      new THREE.MeshBasicMaterial({ color: 0x7cf6c9, transparent: true, opacity: 0.22 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    turntable = new THREE.Group();
    scene.add(turntable);

    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvasHost);
    resize();
    renderer.setAnimationLoop(tick);
  }

  function resize() {
    if (!renderer) return;
    const width = Math.max(1, canvasHost.clientWidth);
    const height = Math.max(1, canvasHost.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    if (disposed) return;
    const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    mixer?.update(delta);
    if (turntable) turntable.rotation.y += delta * 0.32;
    renderer.render(scene, camera);
  }

  // --------------------------------------------------------------- figure ---

  function applyPreviewScale() {
    const outfit = outfitFor(preview);
    if (!model) return;
    model.scale.set(
      clamp(Number(preview.buildScale) || 1, 0.85, 1.15),
      clamp(Number(preview.heightScale) || 1, 0.85, 1.15),
      clamp(Number(preview.buildScale) || 1, 0.85, 1.15),
    );
    const target = (Number(preview.heightScale) || 1) * (outfit.height || 1.76);
    camera.position.y = clamp(target * 0.82, 1.1, 1.7);
    camera.lookAt(0, target * 0.55, 0);
  }

  function playClip(name, { fade = 0.2 } = {}) {
    if (!resource || !mixer) return;
    const clip = resource.clip?.(name);
    if (!clip) return;
    const next = mixer.clipAction(clip);
    next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1).play();
    if (action && action !== next) action.crossFadeTo(next, fade, false);
    action = next;
    selectedClip = name;
    markClips();
  }

  function markClips() {
    clipRow.querySelectorAll('button').forEach((button) => {
      button.classList.toggle('active', button.dataset.clip === selectedClip);
    });
  }

  function showOutfit(id) {
    preview.castOutfit = id;
    outfitRow.querySelectorAll('button').forEach((button) => {
      button.classList.toggle('active', button.dataset.outfit === id);
    });
    const chosen = outfitFor(preview);
    status.textContent = `${chosen.label} · ${chosen.wear}`;
    loadOutfit(id);
  }

  async function loadOutfit(id) {
    const token = ++loadToken;
    status.textContent = 'Loading outfit…';
    let next;
    try {
      next = await loadAuthoredCharacter(id);
    } catch (error) {
      console.warn('[avatar] outfit load failed', id, error);
      if (token === loadToken) status.textContent = 'That outfit could not be loaded.';
      return;
    }
    if (token !== loadToken || disposed) return;
    if (!renderer) {
      resource = next;
      status.textContent = `${next.entry.label} · ${next.entry.wear}`;
      renderClips();
      return;
    }
    resource = next;
    if (model) {
      turntable.remove(model);
      mixer?.stopAllAction();
    }
    model = cloneSkinned(next.scene);
    model.position.y = next.groundOffset || 0;
    // The authored outfits face -Z; turn them to meet the camera on +Z.
    model.rotation.y = Math.PI;
    model.traverse((node) => {
      if (node.isMesh) node.frustumCulled = false;
    });
    applyScaleToModel();
    turntable.add(model);
    mixer = new THREE.AnimationMixer(model);
    action = null;
    const preferred = resource.clip(selectedClip) ? selectedClip : 'Idle';
    playClip(preferred, { fade: 0 });
    status.textContent = `${next.entry.label} · ${next.entry.wear}`;
    applyPreviewScale();
    renderClips();
  }

  function applyScaleToModel() {
    if (!model) return;
    model.scale.set(
      clamp(Number(preview.buildScale) || 1, 0.85, 1.15),
      clamp(Number(preview.heightScale) || 1, 0.85, 1.15),
      clamp(Number(preview.buildScale) || 1, 0.85, 1.15),
    );
  }

  // --------------------------------------------------------------- controls --

  function renderOutfits() {
    outfitRow.innerHTML = '';
    AVATAR_OUTFITS.forEach((outfit) => {
      outfitRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            class: `w-studio-outfit ${outfit.id === preview.castOutfit ? 'active' : ''}`,
            'data-outfit': outfit.id,
            onclick: () => showOutfit(outfit.id),
          },
          h('strong', { text: outfit.label }),
          h('span', { text: outfit.wear }),
        ),
      );
    });
  }

  function renderBodies() {
    bodyRow.innerHTML = '';
    APPEARANCE.bodyTypes.forEach((body) => {
      const outfit = outfitFor(preview);
      const active =
        Math.abs(Number(preview.buildScale) - clamp(body.build, 0.85, 1.15)) < 0.011 &&
        Math.abs(Number(preview.heightScale) - clamp(body.height / outfit.height, 0.88, 1.12)) < 0.011;
      bodyRow.appendChild(
        h('button', {
          type: 'button',
          class: `w-option ${active ? 'active' : ''}`,
          onclick: () => {
            preview.buildScale = Number(clamp(body.build, 0.85, 1.15).toFixed(2));
            preview.heightScale = Number(clamp(body.height / outfit.height, 0.88, 1.12).toFixed(2));
            buildRange.value = String(preview.buildScale);
            heightRange.value = String(preview.heightScale);
            buildValue.textContent = `${Math.round(preview.buildScale * 100)}%`;
            heightValue.textContent = `${Math.round(preview.heightScale * 100)}%`;
            applyScaleToModel();
            applyPreviewScale();
            renderBodies();
          },
          text: body.label,
        }),
      );
    });
  }

  function renderClips() {
    clipRow.innerHTML = '';
    if (!resource) return;
    const names = CAST_CLIP_LIBRARY.map((entry) => entry)
      .filter((entry) => resource.clip?.(entry.clip))
      .sort((a, b) => (CLIP_ORDER.get(a.clip) ?? 99) - (CLIP_ORDER.get(b.clip) ?? 99));
    names.forEach((entry) => {
      clipRow.appendChild(
        h('button', {
          type: 'button',
          class: `w-studio-clip ${entry.clip === selectedClip ? 'active' : ''}`,
          'data-clip': entry.clip,
          onclick: () => playClip(entry.clip),
          text: entry.label,
        }),
      );
    });
  }

  function save() {
    const check = validateAvatarConfig(preview);
    if (!check.ok) {
      errorLine.textContent = check.errors[0];
      errorLine.classList.remove('hidden');
      return;
    }
    onSave?.({ ...preview, castOutfit: outfitFor(preview).id, name: String(preview.name).trim() });
    close();
  }

  function close() {
    if (disposed) return;
    disposed = true;
    loadToken += 1;
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    }
    resizeObserver?.disconnect();
    mixer?.stopAllAction();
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
  renderBodies();
  applyPreviewScale();
  loadOutfit(outfitFor(preview).id);

  return { close };
}
