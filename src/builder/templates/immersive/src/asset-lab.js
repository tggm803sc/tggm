import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { GLTFExporter } from '../vendor/exporters/GLTFExporter.js';
import {
  assetFilesFromInput,
  assetStorageKey,
  bundleBytes,
  encodeBase64,
  makeBundle,
  readBundle,
  validateAssetFiles,
  writeBundle,
} from './asset-store.js';

const PROJECT_SLUG = '__PROJECT_SLUG__';
const STORAGE_KEY = assetStorageKey(PROJECT_SLUG);
const canvas = document.getElementById('asset-canvas');
const statusEl = document.getElementById('asset-status');
const errorEl = document.getElementById('asset-error');
const statsEl = document.getElementById('asset-stats');
const hierarchyEl = document.getElementById('hierarchy');
const objectCountEl = document.getElementById('object-count');
const selectionLabel = document.getElementById('selection-label');
const selectedType = document.getElementById('selected-type');
const fileInput = document.getElementById('asset-file');
const dropZone = document.getElementById('drop-zone');
const loadSavedButton = document.getElementById('load-saved');
const animationSelect = document.getElementById('animation-select');
const animationPlay = document.getElementById('animation-play');
const animationTime = document.getElementById('animation-time');
const animationDuration = document.getElementById('animation-duration');

function fail(message) {
  statusEl.textContent = 'ASSET ERROR';
  errorEl.textContent = String(message || 'Unknown asset error.');
  console.error('TGG asset lab:', message);
}

function setBusy(message = 'LOADING…') {
  statusEl.textContent = message;
  errorEl.textContent = '';
}

let gl = null;
try {
  gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
} catch {
  gl = null;
}
if (!gl) {
  document.body.classList.add('webgl-unavailable');
  fail('WebGL is unavailable. Asset Lab needs a real WebGL context.');
} else {
  start();
}

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081017);
  scene.fog = new THREE.Fog(0x081017, 26, 80);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.01, 300);
  const hemi = new THREE.HemisphereLight(0xb9dcff, 0x111820, 0.75);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe4c2, 2.2);
  key.position.set(7, 12, 9);
  scene.add(key);
  const fill = new THREE.PointLight(0x8db9ff, 12, 35);
  fill.position.set(-6, 4, 7);
  scene.add(fill);
  const grid = new THREE.GridHelper(40, 40, 0x2d5360, 0x17252e);
  grid.position.y = -0.005;
  scene.add(grid);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0x0b141b, roughness: 0.94 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const root = new THREE.Group();
  root.name = 'Edited scene';
  scene.add(root);
  const helper = new THREE.BoxHelper(new THREE.Object3D(), 0x7cf6c9);
  helper.visible = false;
  scene.add(helper);

  let selected = null;
  let entries = [];
  let mixer = null;
  let clips = [];
  let action = null;
  let playing = false;
  let currentBundle = null;
  const hierarchyObjects = new Map();

  const orbit = { theta: 0.72, phi: 0.28, radius: 8, target: new THREE.Vector3(0, 1, 0), dragging: false, x: 0, y: 0 };
  function updateCamera() {
    const radius = Math.max(0.8, orbit.radius);
    camera.position.set(
      orbit.target.x + radius * Math.sin(orbit.theta) * Math.cos(orbit.phi),
      orbit.target.y + radius * Math.sin(orbit.phi),
      orbit.target.z + radius * Math.cos(orbit.theta) * Math.cos(orbit.phi),
    );
    camera.lookAt(orbit.target);
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  updateCamera();

  function boundsOf(object) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return { center: new THREE.Vector3(), size: new THREE.Vector3(1, 1, 1) };
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    return { center, size };
  }

  function frameObject(object = root) {
    const { center, size } = boundsOf(object);
    orbit.target.copy(center);
    orbit.radius = Math.max(2.2, size.length() * 1.35);
    updateCamera();
  }

  function materialOf(object) {
    if (!object?.isMesh) return null;
    return Array.isArray(object.material) ? object.material[0] || null : object.material || null;
  }

  function textureInfo(material) {
    if (!material) return [];
    const slots = [['map', 'base color'], ['normalMap', 'normal'], ['roughnessMap', 'roughness'], ['metalnessMap', 'metalness'], ['emissiveMap', 'emissive']];
    return slots
      .filter(([slot]) => material[slot])
      .map(([slot, label]) => {
        const texture = material[slot];
        const image = texture.image;
        const dimensions = image?.width && image?.height ? ` ${image.width}×${image.height}` : '';
        return `${label}: ${texture.name || `${slot} texture`}${dimensions}`;
      });
  }

  function stats() {
    let meshes = 0;
    let triangles = 0;
    const materials = new Set();
    const textures = new Set();
    root.traverse((object) => {
      if (!object.isMesh) return;
      meshes += 1;
      const geometry = object.geometry;
      const count = geometry?.index ? geometry.index.count : geometry?.attributes?.position?.count || 0;
      triangles += Math.floor(count / 3);
      const material = materialOf(object);
      if (material) {
        materials.add(material.uuid);
        for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          if (material[slot]) textures.add(material[slot].uuid);
        }
      }
    });
    return { meshes, triangles, materials: materials.size, textures: textures.size, animations: clips.length };
  }

  function refreshStats() {
    const value = stats();
    statsEl.textContent = `${value.meshes} mesh${value.meshes === 1 ? '' : 'es'} · ${value.triangles} triangles · ${value.materials} materials · ${value.textures} textures · ${value.animations} clips`;
    objectCountEl.textContent = `${hierarchyObjects.size}`;
    window.__TGG_ASSET_LAB__ = {
      stats: value,
      animations: clips.map((clip) => ({ name: clip.name, duration: clip.duration, tracks: clip.tracks.length })),
      hierarchy: [...hierarchyObjects.values()].map((object) => ({ name: object.name || object.type, type: object.type, isMesh: Boolean(object.isMesh) })),
      selected: selectionLabel.textContent,
      placed: Boolean(currentBundle),
      export: () => exportScene(true),
    };
  }

  function select(object) {
    selected = object || root;
    helper.setFromObject(selected);
    helper.visible = selected !== root && selected.type !== 'Scene';
    selectionLabel.textContent = selected.name || selected.type;
    selectedType.textContent = selected.type;
    document.getElementById('field-name').value = selected.name || '';
    document.getElementById('field-type').value = selected.type;
    document.getElementById('field-name').disabled = selected === root;
    fillTransformFields();
    fillMaterialFields();
    renderHierarchy();
  }

  function fillTransformFields() {
    if (!selected) return;
    const values = {
      'pos-x': selected.position.x,
      'pos-y': selected.position.y,
      'pos-z': selected.position.z,
      'rot-x': THREE.MathUtils.radToDeg(selected.rotation.x),
      'rot-y': THREE.MathUtils.radToDeg(selected.rotation.y),
      'rot-z': THREE.MathUtils.radToDeg(selected.rotation.z),
      'scale-x': selected.scale.x,
      'scale-y': selected.scale.y,
      'scale-z': selected.scale.z,
    };
    for (const [id, value] of Object.entries(values)) {
      const field = document.getElementById(id);
      if (document.activeElement !== field) field.value = Number(value.toFixed(3));
    }
  }

  function fillMaterialFields() {
    const material = materialOf(selected);
    const colorInput = document.getElementById('mat-color');
    const note = document.getElementById('material-note');
    const list = document.getElementById('texture-list');
    const fields = ['mat-rough', 'mat-metal', 'mat-opacity'];
    if (!material) {
      note.textContent = selected?.isMesh ? 'This mesh has no editable material.' : 'Select a mesh to edit its material.';
      colorInput.disabled = true;
      fields.forEach((id) => { document.getElementById(id).disabled = true; });
      list.textContent = 'No texture maps.';
      return;
    }
    note.textContent = `${material.type} · ${material.name || 'unnamed material'}`;
    colorInput.disabled = false;
    colorInput.value = `#${material.color?.getHexString?.() || '7cf6c9'}`;
    const values = {
      'mat-rough': material.roughness ?? 0.5,
      'mat-metal': material.metalness ?? 0,
      'mat-opacity': material.opacity ?? 1,
    };
    for (const [id, value] of Object.entries(values)) {
      const field = document.getElementById(id);
      field.disabled = false;
      if (document.activeElement !== field) field.value = Number(Number(value).toFixed(3));
    }
    const info = textureInfo(material);
    list.textContent = info.length ? info.join(' · ') : 'No texture maps.';
  }

  function renderHierarchy() {
    hierarchyEl.replaceChildren();
    hierarchyObjects.clear();
    const rows = [];
    const walk = (object, depth) => {
      hierarchyObjects.set(object.uuid, object);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `hierarchy-row${object === selected ? ' selected' : ''}`;
      row.style.paddingLeft = `${7 + depth * 12}px`;
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = object.isMesh ? 'MESH' : object.isLight ? 'LIGHT' : object.isGroup ? 'GROUP' : object.type.toUpperCase().slice(0, 6);
      row.append(kind, document.createTextNode(object.name || object.type));
      row.title = object.name || object.type;
      row.addEventListener('click', () => select(object));
      rows.push(row);
      for (const child of object.children) walk(child, depth + 1);
    };
    walk(root, 0);
    if (!rows.length) hierarchyEl.innerHTML = '<p class="muted">No asset loaded. Import a model or add a primitive.</p>';
    rows.forEach((row) => hierarchyEl.append(row));
    objectCountEl.textContent = String(hierarchyObjects.size);
    selectedType.textContent = selected?.type || '—';
  }

  function clearRoot() {
    for (const child of [...root.children]) root.remove(child);
    mixer = null;
    clips = [];
    action = null;
    playing = false;
    currentBundle = null;
    animationSelect.replaceChildren(new Option('No clips loaded', ''));
    animationSelect.disabled = true;
    animationPlay.disabled = true;
    animationTime.max = '0';
    animationTime.value = '0';
    animationDuration.textContent = '0.00s';
    helper.visible = false;
  }

  function setupAnimations(gltfScene, animations) {
    clips = animations || [];
    mixer = clips.length ? new THREE.AnimationMixer(gltfScene) : null;
    action = null;
    playing = false;
    animationSelect.replaceChildren();
    if (!clips.length) {
      animationSelect.append(new Option('No clips loaded', ''));
      animationSelect.disabled = true;
      animationPlay.disabled = true;
      animationTime.max = '0';
      animationDuration.textContent = '0.00s';
      return;
    }
    animationSelect.disabled = false;
    animationPlay.disabled = false;
    clips.forEach((clip, index) => animationSelect.append(new Option(`${clip.name || `Clip ${index + 1}`} · ${clip.duration.toFixed(2)}s`, String(index))));
    selectClip(0);
  }

  function selectClip(index) {
    if (!mixer || !clips[index]) return;
    action?.stop();
    action = mixer.clipAction(clips[index]);
    action.reset();
    action.play();
    action.paused = true;
    playing = false;
    animationPlay.textContent = 'PLAY';
    animationTime.max = String(clips[index].duration);
    animationTime.value = '0';
    animationDuration.textContent = `${clips[index].duration.toFixed(2)}s`;
  }

  function applyLoaded(gltf, sourceName) {
    clearRoot();
    if (!gltf?.scene) throw new Error('The loader returned no scene.');
    root.add(gltf.scene);
    setupAnimations(gltf.scene, gltf.animations || []);
    root.name = sourceName || gltf.scene.name || 'Imported asset';
    select(gltf.scene);
    frameObject(root);
    refreshStats();
    document.getElementById('export-glb').disabled = false;
    document.getElementById('export-gltf').disabled = false;
    document.getElementById('place-world').disabled = false;
    loadSavedButton.hidden = !readBundle(localStorage, STORAGE_KEY);
    statusEl.textContent = `LOADED · ${sourceName || root.name}`;
    errorEl.textContent = '';
  }

  function resourceManager(fileEntries) {
    const resources = new Map();
    for (const file of fileEntries) resources.set(file.name, file);
    const urls = new Map();
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
      const name = decodeURIComponent(String(url).split('/').pop());
      const file = resources.get(name) || resources.get(name.replace(/^\.\//, ''));
      if (!file) return url;
      if (!urls.has(name)) urls.set(name, URL.createObjectURL(new Blob([file.bytes], { type: file.type || 'application/octet-stream' })));
      return urls.get(name);
    });
    return { manager, cleanup: () => { for (const url of urls.values()) URL.revokeObjectURL(url); } };
  }

  async function loadEntries(fileEntries) {
    const validation = validateAssetFiles(fileEntries);
    if (!validation.ok) {
      fail(validation.error);
      return null;
    }
    setBusy(`PARSING ${validation.kind.toUpperCase()}…`);
    entries = fileEntries;
    const { manager, cleanup } = resourceManager(fileEntries);
    const loader = new GLTFLoader(manager);
    try {
      let gltf;
      if (validation.kind === 'glb') {
        const bytes = validation.main.bytes;
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        gltf = await loader.parseAsync(buffer, '');
      } else {
        const text = new TextDecoder().decode(validation.main.bytes);
        gltf = await loader.parseAsync(text, '');
      }
      applyLoaded(gltf, validation.main.name);
      currentBundle = readBundle(localStorage, STORAGE_KEY);
      return gltf;
    } catch (error) {
      fail(`Could not load ${validation.main.name}: ${error?.message || error}`);
      return null;
    } finally {
      cleanup();
    }
  }

  async function importFiles(fileList) {
    const files = [...(fileList || [])];
    if (!files.length) return;
    try {
      const entriesFromDisk = await assetFilesFromInput(files);
      await loadEntries(entriesFromDisk);
    } catch (error) {
      fail(`File read failed: ${error?.message || error}`);
    }
  }

  async function loadSample(kind) {
    const names = kind === 'gltf' ? ['Box.gltf', 'Box0.bin'] : ['BoxAnimated.glb'];
    try {
      setBusy(`FETCHING SAMPLE ${kind.toUpperCase()}…`);
      const sampleEntries = [];
      for (const name of names) {
        const response = await fetch(`./assets/samples/${name}`);
        if (!response.ok) throw new Error(`${name} returned HTTP ${response.status}`);
        sampleEntries.push({ name, type: name.endsWith('.glb') ? 'model/gltf-binary' : 'application/octet-stream', bytes: new Uint8Array(await response.arrayBuffer()) });
      }
      await loadEntries(sampleEntries);
    } catch (error) {
      fail(`Sample load failed: ${error?.message || error}. Generate assets/samples or import your own file.`);
    }
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportScene(binary = true) {
    if (!root.children.length) {
      fail('Nothing to export. Import an asset first.');
      return null;
    }
    setBusy('EXPORTING…');
    const exporter = new GLTFExporter();
    try {
      const result = await exporter.parseAsync(root, { binary, embedImages: true, animations: clips });
      if (binary) {
        download(new Blob([result], { type: 'model/gltf-binary' }), `${PROJECT_SLUG}-edited.glb`);
        statusEl.textContent = `EXPORTED · ${PROJECT_SLUG}-edited.glb`;
        return result;
      }
      const text = JSON.stringify(result, null, 2);
      download(new Blob([text], { type: 'model/gltf+json' }), `${PROJECT_SLUG}-edited.gltf`);
      statusEl.textContent = `EXPORTED · ${PROJECT_SLUG}-edited.gltf`;
      return text;
    } catch (error) {
      fail(`Export failed: ${error?.message || error}`);
      return null;
    }
  }

  async function placeInWorld() {
    setBusy('PLACING EDITED GLB IN THE GENERATED WORLD…');
    const result = await exportScene(true);
    if (!result) return;
    const bytes = new Uint8Array(result);
    const bundle = makeBundle({
      name: root.name || 'Placed asset',
      kind: 'glb',
      main: `${PROJECT_SLUG}-placed.glb`,
      files: [{ name: `${PROJECT_SLUG}-placed.glb`, type: 'model/gltf-binary', base64: encodeBase64(bytes) }],
    });
    if (!writeBundle(localStorage, STORAGE_KEY, bundle)) {
      fail('This asset is too large for localStorage. Export the GLB and use it as a static asset instead.');
      return;
    }
    currentBundle = bundle;
    loadSavedButton.hidden = false;
    statusEl.textContent = 'PLACED · reload preview.html to see it in the world';
    errorEl.textContent = '';
    window.__TGG_ASSET_LAB__.placed = true;
  }

  async function loadSaved() {
    const bundle = readBundle(localStorage, STORAGE_KEY);
    if (!bundle) {
      fail('No placed asset is saved for this project.');
      return;
    }
    const loaded = await loadEntries(bundleBytes(bundle));
    if (loaded) {
      currentBundle = bundle;
      statusEl.textContent = `RESTORED · ${bundle.name || bundle.main}`;
    }
  }

  /* ------------------------------------------------------------- controls --- */
  document.getElementById('import-button').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => { importFiles(fileInput.files); fileInput.value = ''; });
  document.getElementById('sample-glb').addEventListener('click', () => loadSample('glb'));
  document.getElementById('sample-gltf').addEventListener('click', () => loadSample('gltf'));
  document.getElementById('export-glb').addEventListener('click', () => exportScene(true));
  document.getElementById('export-gltf').addEventListener('click', () => exportScene(false));
  document.getElementById('place-world').addEventListener('click', placeInWorld);
  loadSavedButton.addEventListener('click', loadSaved);
  document.getElementById('frame-selection').addEventListener('click', () => frameObject(selected === root ? root : selected));
  document.getElementById('reset-camera').addEventListener('click', () => { orbit.theta = 0.72; orbit.phi = 0.28; orbit.radius = 8; orbit.target.set(0, 1, 0); updateCamera(); });

  const addPrimitive = (geometry, name) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x7cf6c9, roughness: 0.42, metalness: 0.15 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(0, 1, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    select(mesh);
    refreshStats();
    statusEl.textContent = `ADDED · ${name}`;
  };
  document.getElementById('add-box').addEventListener('click', () => addPrimitive(new THREE.BoxGeometry(1.4, 1.4, 1.4), 'Box primitive'));
  document.getElementById('add-sphere').addEventListener('click', () => addPrimitive(new THREE.SphereGeometry(0.9, 24, 16), 'Sphere primitive'));
  document.getElementById('add-cylinder').addEventListener('click', () => addPrimitive(new THREE.CylinderGeometry(0.8, 0.8, 1.6, 24), 'Cylinder primitive'));

  const transformMap = [
    ['pos-x', 'position', 'x', 1], ['pos-y', 'position', 'y', 1], ['pos-z', 'position', 'z', 1],
    ['rot-x', 'rotation', 'x', Math.PI / 180], ['rot-y', 'rotation', 'y', Math.PI / 180], ['rot-z', 'rotation', 'z', Math.PI / 180],
    ['scale-x', 'scale', 'x', 1], ['scale-y', 'scale', 'y', 1], ['scale-z', 'scale', 'z', 1],
  ];
  for (const [id, property, axis, multiplier] of transformMap) {
    document.getElementById(id).addEventListener('input', (event) => {
      if (!selected) return;
      const raw = Number(event.target.value);
      if (!Number.isFinite(raw)) return;
      if (property === 'scale') selected[property][axis] = Math.max(0.01, raw);
      else selected[property][axis] = raw * multiplier;
      helper.setFromObject(selected);
      helper.visible = selected !== root;
      refreshStats();
    });
  }

  document.getElementById('field-name').addEventListener('input', (event) => {
    if (!selected || selected === root) return;
    selected.name = event.target.value.slice(0, 80);
    select(selected);
  });

  document.getElementById('delete-object').addEventListener('click', () => {
    if (!selected || selected === root) {
      fail('Select a child object to delete; the scene root cannot be deleted.');
      return;
    }
    const parent = selected.parent;
    selected.removeFromParent();
    helper.visible = false;
    select(parent || root);
    refreshStats();
    statusEl.textContent = 'OBJECT DELETED';
  });

  document.getElementById('duplicate-object').addEventListener('click', () => {
    if (!selected || selected === root) {
      fail('Select a child object to duplicate.');
      return;
    }
    const copy = selected.clone(true);
    copy.name = `${selected.name || 'Object'} copy`;
    copy.position.x += 1.1;
    (selected.parent || root).add(copy);
    select(copy);
    refreshStats();
    statusEl.textContent = 'OBJECT DUPLICATED';
  });

  document.getElementById('mat-color').addEventListener('input', (event) => {
    const material = materialOf(selected);
    if (!material?.color) return;
    material.color.set(event.target.value);
    material.needsUpdate = true;
    refreshStats();
  });
  for (const [id, property] of [['mat-rough', 'roughness'], ['mat-metal', 'metalness'], ['mat-opacity', 'opacity']]) {
    document.getElementById(id).addEventListener('input', (event) => {
      const material = materialOf(selected);
      if (!material) return;
      const value = Math.max(0, Math.min(1, Number(event.target.value)));
      material[property] = value;
      if (property === 'opacity') material.transparent = value < 1;
      material.needsUpdate = true;
      refreshStats();
    });
  }

  document.getElementById('light-key').addEventListener('input', (event) => { key.intensity = Number(event.target.value); });
  document.getElementById('light-fill').addEventListener('input', (event) => { fill.intensity = Number(event.target.value); });
  document.getElementById('light-hemi').addEventListener('input', (event) => { hemi.intensity = Number(event.target.value); });

  animationSelect.addEventListener('change', () => selectClip(Number(animationSelect.value)));
  animationPlay.addEventListener('click', () => {
    if (!action) return;
    playing = !playing;
    action.paused = !playing;
    animationPlay.textContent = playing ? 'PAUSE' : 'PLAY';
  });
  animationTime.addEventListener('input', () => {
    if (!mixer || !action) return;
    const time = Number(animationTime.value);
    mixer.setTime(time);
    action.time = time;
    playing = false;
    action.paused = true;
    animationPlay.textContent = 'PLAY';
  });

  /* --------------------------------------------------------------- pointer --- */
  canvas.addEventListener('pointerdown', (event) => {
    orbit.dragging = true;
    orbit.x = event.clientX;
    orbit.y = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!orbit.dragging) return;
    orbit.theta -= (event.clientX - orbit.x) * 0.007;
    orbit.phi = Math.max(-1.25, Math.min(1.25, orbit.phi + (event.clientY - orbit.y) * 0.006));
    orbit.x = event.clientX;
    orbit.y = event.clientY;
    updateCamera();
  });
  canvas.addEventListener('pointerup', () => { orbit.dragging = false; });
  canvas.addEventListener('pointercancel', () => { orbit.dragging = false; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    orbit.radius = Math.max(0.8, Math.min(80, orbit.radius * (1 + Math.sign(event.deltaY) * 0.08)));
    updateCamera();
  }, { passive: false });

  for (const eventName of ['dragenter', 'dragover']) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add('dragging');
    });
  }
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
    importFiles(event.dataTransfer?.files);
  });

  let last = performance.now();
  function loop(now) {
    const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (mixer) mixer.update(delta);
    if (playing && action) animationTime.value = String(action.time.toFixed(2));
    if (helper.visible) helper.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  select(root);
  refreshStats();
  if (readBundle(localStorage, STORAGE_KEY)) loadSavedButton.hidden = false;
  statusEl.textContent = 'READY · import a GLB/glTF or load a sample';
}
