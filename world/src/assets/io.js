/**
 * Import and export. glTF/GLB for interchange, OBJ for classic pipelines,
 * project JSON for the full editable universe. Every exchange is validated
 * before it reaches the scene or the download.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { commit, newId, registerObject, setSelection } from '../core/state.js';
import { view, screenshot } from '../core/scene.js';
import { applyWorld, exportProjectJSON } from '../core/project.js';
import { documentToLibraryAsset, exportDocument, importDocument } from '../integrations/adapters.js';
import { withIntegrity } from '../integrations/integrity.js';
import { importLibraryPack, saveAsset } from './library.js';
import { downloadBlob, downloadDataUrl } from '../scan/capture.js';
import { sanitizeFilename } from '../core/files.js';
import { fetchRemoteAsset } from '../integrations/remote.js';
import { formatValidation, validateGLBBuffer, validateGLTF, validateObject3D } from './validate.js';
import { buildFallbackReport, formatFallbackReport } from './glb-report.js';
import { formatEmbeddedTextureReport, glbTextureReport } from './glb-texture-limits.js';
import { currentRenderProfile } from '../create/render-profiles.js';
import { checkImportFile } from './import-guard.js';

function download(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const safe = sanitizeFilename(filename);
  const saved = downloadBlob(blob, safe);
  return saved.ok ? { ...saved, filename: safe, size: blob.size } : saved;
}

function assignIds(root) {
  root.traverse((o) => {
    if (!o.userData) o.userData = {};
    if (o === root || o.isMesh || o.isGroup || o.isPoints) o.userData.id = newId('imported');
  });
  return root;
}

/**
 * glTF has no custom-shader material. Build a deterministic PBR stand-in from
 * the graph's colour and opacity so the mesh still exports with geometry.
 */
function shaderGraphFallback(material) {
  const graph = material.userData?.shaderGraph;
  const colorNode = (graph?.nodes || []).find((node) => node.type === 'color' && node.params?.color);
  const color = colorNode?.params?.color || '#b8c2cc';
  const opacity = Math.min(1, Math.max(0.05, Number(graph?.opacity ?? 1)));
  const fallback = new THREE.MeshStandardMaterial({
    name: `${material.name || graph?.name || 'Shader'} (PBR fallback)`,
    color,
    roughness: 0.5,
    metalness: 0.1,
    transparent: opacity < 1,
    opacity,
    side: material.side,
    depthWrite: material.depthWrite,
  });
  return { fallback, color: `#${fallback.color.getHexString()}`, opacity };
}

function applyShaderGraphFallbacks(root) {
  const changed = [];
  const conversions = [];
  root?.traverse?.((object) => {
    if (!object.isMesh || !object.material || !object.visible || object.userData?.helper) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    let replaced = false;
    const next = materials.map((material) => {
      if (!material?.isShaderMaterial || !material.userData?.shaderGraph) return material;
      const { fallback, color, opacity } = shaderGraphFallback(material);
      replaced = true;
      conversions.push({
        object: object.name || 'unnamed object',
        graph: material.userData.shaderGraph.name || 'Shader graph',
        color,
        roughness: 0.5,
        metalness: 0.1,
        opacity,
      });
      return fallback;
    });
    if (!replaced) return;
    const original = object.material;
    object.material = Array.isArray(original) ? next : next[0];
    changed.push({ object, original });
  });
  return {
    conversions,
    restore: () => changed.forEach(({ object, original }) => { object.material = original; }),
  };
}

function shaderFallbackWarnings(conversions) {
  return conversions.map((entry) =>
    `“${entry.object}” uses shader graph “${entry.graph}”, which cannot be represented in glTF; exported a PBR fallback (${entry.color}, roughness ${entry.roughness}, metalness ${entry.metalness}${entry.opacity < 1 ? `, opacity ${entry.opacity}` : ''}).`,
  );
}

function skippedWarnings(skipped) {
  return [
    ...skipped.shaderMeshes.map((entry) => `“${entry.object}” uses the custom shader “${entry.material}” without a shader graph; skipped from GLB export.`),
    ...skipped.points.map((entry) => `“${entry.object}” is a Points object; point geometry is not exported to GLB.`),
  ];
}

/** Layered terrain maps that glTF cannot carry; base layer survives as `map`. */
function terrainLayerFallbacks(root) {
  const entries = [];
  root?.traverse?.((object) => {
    const maps = object.material?.userData?.terrainTextures;
    const ids = maps ? Object.keys(maps) : [];
    if (!ids.length) return;
    const carrier = object.material.map?.userData?.dataUrl;
    const exported = carrier ? ids.find((id) => maps[id] === carrier) || null : null;
    const dropped = ids.filter((id) => id !== exported);
    if (!dropped.length) return;
    entries.push({ object: object.name || 'Terrain', exported, dropped, count: ids.length });
  });
  return entries;
}

function terrainLayerWarnings(entries) {
  return entries.map(
    (entry) =>
      `“${entry.object}” has ${entry.count} layered terrain maps but glTF exports one base colour; ${entry.dropped.join(', ')} map${entry.dropped.length === 1 ? '' : 's'} ${entry.dropped.length === 1 ? 'is' : 'are'} not exported.`,
  );
}

/** Swap distance LOD meshes to their full-resolution geometry for export. */
function swapTerrainLodToFull(root) {
  const swapped = [];
  root?.traverse?.((object) => {
    const base = object.userData?.terrainLod?.base;
    if (!base || object.geometry === base) return;
    swapped.push({ object, geometry: object.geometry });
    object.geometry = base;
  });
  return () => {
    swapped.forEach(({ object, geometry }) => {
      object.geometry = geometry;
    });
  };
}

function hideUnsupported(target, runtimePoints = null) {
  const recreated = runtimePoints instanceof Set ? runtimePoints : new Set(runtimePoints || []);
  const hidden = [];
  const skipped = { shaderMeshes: [], points: [] };
  const runtime = [];
  target.traverse?.((o) => {
    if (!o.visible) return;
    if (o.userData?.helper) {
      hidden.push(o);
      o.visible = false;
      return;
    }
    if (o.isPoints) {
      hidden.push(o);
      o.visible = false;
      const entry = { object: o.name || 'unnamed points' };
      if (recreated.has(o)) runtime.push(entry);
      else skipped.points.push(entry);
      return;
    }
    if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.isShaderMaterial) {
      hidden.push(o);
      o.visible = false;
      skipped.shaderMeshes.push({ object: o.name || 'unnamed mesh', material: o.material.name || 'custom shader' });
    }
  });
  return { hidden, skipped, runtime };
}

/**
 * GLTF materials multiply base-colour textures by COLOR_0. Scans carry
 * vertex colours as a fallback, so keeping them in a textured export tints the
 * baked atlas. Temporarily remove COLOR_0 from textured meshes and restore the
 * live scene afterwards. Exported for the regression test.
 */
export function stripTexturedVertexColors(root) {
  const changed = [];
  root?.traverse?.((object) => {
    if (!object.isMesh || !object.geometry?.getAttribute?.('color')) return;
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    const textured = materials.some((material) => !!material?.map);
    if (!textured) return;
    const color = object.geometry.getAttribute('color');
    const vertexColors = materials.map((material) => material.vertexColors);
    object.geometry.deleteAttribute('color');
    materials.forEach((material) => {
      material.vertexColors = false;
      material.needsUpdate = true;
    });
    changed.push({ object, color, materials, vertexColors });
  });
  return () => {
    changed.forEach(({ object, color, materials, vertexColors }) => {
      object.geometry.setAttribute('color', color);
      materials.forEach((material, index) => {
        material.vertexColors = vertexColors[index];
        material.needsUpdate = true;
      });
    });
  };
}

/**
 * Produce validated GLB bytes without downloading. This is the production path
 * used by exportGLB and by the Node round-trip regression test.
 */
export async function buildObjectGLB({
  objects,
  binary = true,
  animations = [],
  runtimePoints = [],
  profile = 'desktop',
  textureLimits = null,
} = {}) {
  const target = objects || view.world;
  const restoreTerrainGeometry = swapTerrainLodToFull(target);
  const objectValidation = validateObject3D(target);
  const extensions = objectValidation.extensions;
  const textureReport = glbTextureReport(target, { profile, limits: textureLimits });
  if (!objectValidation.ok) {
    restoreTerrainGeometry();
    return {
      ok: false,
      message: objectValidation.errors[0] || 'The selection is not valid for export.',
      validation: objectValidation,
      extensions,
      textureReport,
    };
  }
  if (!textureReport.ok) {
    restoreTerrainGeometry();
    return {
      ok: false,
      message: textureReport.warnings[0] || 'The GLB texture budget was exceeded.',
      validation: objectValidation,
      extensions,
      textureReport,
    };
  }

  let fallbacks = null;
  let restoreColors = () => {};
  let hidden = [];
  let warnings = [];
  let materialReport = { shaderFallbacks: [], skipped: { shaderMeshes: [], points: [] }, terrainLayers: [], runtimePoints: [] };
  try {
    const terrainLayers = terrainLayerFallbacks(target);
    fallbacks = applyShaderGraphFallbacks(target);
    const hiddenResult = hideUnsupported(target, runtimePoints);
    hidden = hiddenResult.hidden;
    warnings = [
      ...shaderFallbackWarnings(fallbacks.conversions),
      ...skippedWarnings(hiddenResult.skipped),
      ...terrainLayerWarnings(terrainLayers),
    ];
    materialReport = {
      shaderFallbacks: fallbacks.conversions,
      skipped: hiddenResult.skipped,
      terrainLayers,
      runtimePoints: hiddenResult.runtime,
    };
    restoreColors = stripTexturedVertexColors(target);
    const exporter = new GLTFExporter();
    const data = await new Promise((resolve, reject) => {
      exporter.parse(
        target,
        (result) => resolve(result),
        (error) => reject(error),
        {
          binary,
          onlyVisible: true,
          includeCustomExtensions: false,
          animations,
          maxTextureSize: textureReport.limits.maxTextureSize,
        },
      );
    });
    const validation = binary ? validateGLBBuffer(data) : validateGLTF(data);
    if (!validation.ok) {
      return {
        ok: false,
        message: validation.errors[0] || 'The exported glTF failed validation.',
        validation,
        objectValidation,
        extensions,
        textureReport,
        warnings,
        materialReport,
        fallbackReport: buildFallbackReport(materialReport),
      };
    }
    return {
      ok: true,
      data,
      validation,
      objectValidation,
      extensions,
      textureReport,
      warnings,
      materialReport,
      fallbackReport: buildFallbackReport(materialReport),
    };
  } catch (err) {
    return {
      ok: false,
      message: err.message || String(err),
      validation: objectValidation,
      extensions,
      textureReport,
      warnings,
      materialReport,
      fallbackReport: buildFallbackReport(materialReport),
    };
  } finally {
    fallbacks?.restore();
    restoreColors();
    restoreTerrainGeometry();
    hidden.forEach((o) => {
      o.visible = true;
    });
  }
}

const MORPH_CHANNELS = ['smile', 'jaw', 'pucker', 'frown'];

/**
 * Convert the active editable clip into a THREE.AnimationClip whose tracks
 * address real bones by name for GLTFExporter. Expression channels that map to
 * mouth blendshapes become morph-weight tracks so facial motion survives GLB.
 */
export function characterAnimationClip(char, clip) {
  if (!char?.group || !clip?.tracks?.length) return null;
  const tracks = [];
  const names = new Set();
  const morphTracks = new Map();
  clip.tracks.forEach((track) => {
    if (track.targetId !== char.id) return;
    const keys = (track.keys || [])
      .filter((key) => Number.isFinite(key?.t) && key.v != null)
      .slice()
      .sort((a, b) => a.t - b.t);
    if (!keys.length) return;
    if (track.path?.startsWith('expr:')) {
      const channel = track.path.slice(5);
      if (!MORPH_CHANNELS.includes(channel)) return;
      const name = `Mouth.morphTargetInfluences[${channel}]`;
      if (names.has(name)) return;
      const values = keys.map((key) => Number(key.v));
      if (values.some((value) => !Number.isFinite(value))) return;
      names.add(name);
      morphTracks.set(channel, new THREE.NumberKeyframeTrack(name, keys.map((key) => key.t), values));
      return;
    }
    if (!['position', 'quaternion', 'scale'].includes(track.path)) return;
    const name = `${track.bone || char.group.name}.${track.path}`;
    if (names.has(name)) return;
    const stride = track.path === 'quaternion' ? 4 : 3;
    const values = keys.flatMap((key) => (Array.isArray(key.v) ? key.v : [key.v]));
    if (values.length !== keys.length * stride || values.some((value) => !Number.isFinite(value))) return;
    names.add(name);
    const times = keys.map((key) => key.t);
    if (track.path === 'quaternion') tracks.push(new THREE.QuaternionKeyframeTrack(name, times, values));
    else tracks.push(new THREE.VectorKeyframeTrack(name, times, values));
  });
  if (morphTracks.size) {
    const mouth = char.parts?.mouth;
    MORPH_CHANNELS.forEach((channel, index) => {
      const track = morphTracks.get(channel);
      if (track) tracks.push(track);
      else if (mouth?.morphTargetInfluences) {
        tracks.push(new THREE.NumberKeyframeTrack(
          `Mouth.morphTargetInfluences[${channel}]`,
          [0],
          [mouth.morphTargetInfluences[index] ?? 0],
        ));
      }
    });
  }
  if (!tracks.length) return null;
  const duration = Math.max(clip.duration || 0, ...tracks.map((track) => track.times[track.times.length - 1] || 0));
  return new THREE.AnimationClip(clip.name || 'TGG Animation', duration, tracks);
}

export async function exportCharacterGLB({ char, clip, filename = 'tgg-character.glb' } = {}) {
  if (!char?.group) return { ok: false, message: 'Select a character to export.' };
  const animation = characterAnimationClip(char, clip);
  const result = await exportGLB({
    objects: char.group,
    filename,
    animations: animation ? [animation] : [],
  });
  return { ...result, animation, animationName: animation?.name || null };
}

export async function exportGLB({ objects, filename = 'tgg-scene.glb', binary = true, animations = [], profile } = {}) {
  const built = await buildObjectGLB({
    objects,
    binary,
    animations,
    profile: profile || currentRenderProfile().id,
  });
  if (!built.ok) return built;
  const saved = download(filename, built.data, binary ? 'model/gltf-binary' : 'model/gltf+json');
  return {
    ...saved,
    validation: built.validation,
    objectValidation: built.objectValidation,
    extensions: built.extensions,
    textureReport: built.textureReport,
    warnings: built.warnings,
    materialReport: built.materialReport,
    fallbackReport: built.fallbackReport,
  };
}

/** Human-readable export summary including any material fallbacks. */
export function formatExportReport(result) {
  const parts = [];
  if (result?.validation) parts.push(formatValidation(result.validation));
  if (result?.extensions?.count) parts.push(`Extensions: ${result.extensions.required.join(', ')}.`);
  if (result?.textureReport?.count) parts.push(formatEmbeddedTextureReport(result.textureReport));
  if (result?.warnings?.length) parts.push(...result.warnings);
  if (result?.fallbackReport?.total) parts.push(formatFallbackReport(result.fallbackReport));
  return parts.join(' ');
}

export function exportOBJ({ object, filename = 'tgg-model.obj' } = {}) {
  const target = object || view.world;
  const exporter = new OBJExporter();
  const text = exporter.parse(target);
  return download(filename, text, 'text/plain');
}

export function exportPNG({ filename = 'tgg-render.png', width, height } = {}) {
  const data = screenshot({ width, height });
  const safe = sanitizeFilename(filename);
  const saved = downloadDataUrl(data, safe);
  return saved.ok ? { ...saved, filename: safe } : saved;
}

export async function exportProjectFile({ filename } = {}) {
  const exported = exportDocument('project', JSON.parse(exportProjectJSON()));
  if (!exported.ok) return { ok: false, message: exported.message };
  const name = filename || 'tgg-universe.tggcu.json';
  let document;
  try {
    document = await withIntegrity(exported.document);
  } catch (err) {
    return { ok: false, message: `Project export integrity check failed: ${err.message}` };
  }
  const saved = download(name, JSON.stringify(document, null, 2), 'application/json');
  return { ...saved, filename: name, integrity: document.integrity };
}

function prepareImported(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.geometry) o.userData.geo = { kind: 'raw' };
    }
  });
}

function countMeshes(root) {
  let count = 0;
  root.traverse((o) => {
    if (o.isMesh) count += 1;
  });
  return count;
}

const importedMixers = new Set();
let mixerHookAttached = false;

function ensureImportedMixerHook() {
  if (mixerHookAttached) return;
  mixerHookAttached = true;
  view.frameCallbacks?.add?.((delta) => {
    importedMixers.forEach((entry) => {
      if (!entry.root.parent) {
        importedMixers.delete(entry);
        return;
      }
      entry.mixer.update(delta);
    });
  });
}

function attachImportedAnimationPreview(root, animations) {
  if (!animations?.length) return null;
  ensureImportedMixerHook();
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(animations[0]);
  action.play();
  Object.defineProperty(root, 'gltfMixer', { value: mixer, enumerable: false, configurable: true });
  importedMixers.add({ root, mixer });
  if (root.userData.animationInfo) root.userData.animationInfo.playing = true;
  return mixer;
}

/**
 * Parse a real .glb buffer or .gltf JSON string after structural validation.
 * External .bin/image references are rejected because this importer is
 * intentionally single-file.
 */
export async function parseGLTFAsset(input, { name = 'Imported Model', attach = true, commitChange = true } = {}) {
  const binary = input instanceof ArrayBuffer || ArrayBuffer.isView(input);
  const binaryData = input instanceof ArrayBuffer
    ? input
    : ArrayBuffer.isView(input)
      ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
      : input;
  const validation = binary ? validateGLBBuffer(input) : validateGLTF(input);
  if (!validation.ok) {
    return { ok: false, validation, message: validation.errors[0] || 'The glTF asset is invalid.' };
  }
  if (validation.external?.length) {
    return {
      ok: false,
      validation,
      message: `External glTF resources are not imported: ${validation.external.slice(0, 3).join(', ')}. Use a self-contained GLB.`,
    };
  }

  try {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(binary ? binaryData : input, '');
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) return { ok: false, validation, message: 'The glTF contains no scene root.' };
    const animations = gltf.animations || [];
    root.name = name.replace(/\.[^.]+$/, '') || 'Imported Model';
    assignIds(root);
    prepareImported(root);
    if (animations.length) {
      Object.defineProperty(root, 'gltfAnimations', { value: animations, enumerable: false, configurable: true });
      root.userData.animationInfo = {
        count: animations.length,
        names: animations.map((clip) => clip.name),
        durations: animations.map((clip) => clip.duration),
      };
    }
    const objectValidation = validateObject3D(root);
    if (!objectValidation.ok) {
      return { ok: false, validation, objectValidation, message: objectValidation.errors[0] || 'Imported scene is empty.' };
    }
    if (attach) {
      attachImportedAnimationPreview(root, animations);
      view.world.add(root);
      registerObject(root);
      setSelection([root]);
      if (commitChange) commit('Import assets');
    }
    const animationSummary = animations.length
      ? ` · ${animations.length} animation${animations.length === 1 ? '' : 's'}`
      : '';
    return {
      ok: true,
      root,
      animations,
      animationInfo: root.userData.animationInfo || null,
      validation,
      objectValidation,
      meshes: countMeshes(root),
      message: `${name}: ${countMeshes(root)} meshes${animationSummary} · ${formatValidation(validation)}`,
    };
  } catch (err) {
    return { ok: false, validation, message: err.message || String(err) };
  }
}

export async function importFiles(files) {
  const results = [];
  let imported = false;
  for (const file of [...files]) {
    const lower = file.name.toLowerCase();
    const guard = checkImportFile(file);
    if (!guard.ok) {
      results.push(`${file.name}: ${guard.message}`);
      continue;
    }
    try {
      if (lower.endsWith('.json')) {
        const incoming = importDocument(await file.text());
        if (!incoming.ok) {
          results.push(`${file.name}: ${incoming.message}`);
          continue;
        }
        if (incoming.service === 'project') {
          applyWorld(incoming.document, { preserveCamera: false });
          results.push(`${file.name}: project loaded`);
          continue;
        }
        if (incoming.service === 'asset-library') {
          const pack = await importLibraryPack(incoming.document);
          results.push(`${file.name}: ${pack.message}`);
          continue;
        }
        const mapped = documentToLibraryAsset(incoming.document);
        if (mapped.ok) {
          await saveAsset(mapped.asset);
          results.push(`${file.name}: saved ${mapped.asset.kind} “${mapped.asset.name}” to the shared library`);
        } else {
          results.push(`${file.name}: ${mapped.message}`);
        }
        continue;
      }
      if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
        const input = lower.endsWith('.glb') ? await file.arrayBuffer() : await file.text();
        const result = await parseGLTFAsset(input, { name: file.name, commitChange: false });
        if (result.ok) {
          imported = true;
          const warnings = result.validation.warnings?.length ? ` · ${result.validation.warnings[0]}` : '';
          const animationSummary = result.animations?.length ? ` · ${result.animations.length} animation${result.animations.length === 1 ? '' : 's'}` : '';
          results.push(`${file.name}: ${result.meshes} meshes${animationSummary} · ${formatValidation(result.validation)}${warnings}`);
        } else {
          results.push(`${file.name}: ${result.message}`);
        }
        continue;
      }
      if (lower.endsWith('.obj')) {
        const text = await file.text();
        const loader = new OBJLoader();
        const obj = loader.parse(text);
        obj.name = file.name.replace(/\.obj$/i, '');
        obj.traverse((o) => {
          if (o.isMesh) {
            o.material = new THREE.MeshStandardMaterial({ color: '#b9bec8', roughness: 0.7, metalness: 0.1 });
          }
        });
        assignIds(obj);
        prepareImported(obj);
        const validation = validateObject3D(obj);
        if (!validation.ok) {
          results.push(`${file.name}: ${validation.errors[0]}`);
          continue;
        }
        view.world.add(obj);
        registerObject(obj);
        setSelection([obj]);
        imported = true;
        results.push(`${file.name}: ${countMeshes(obj)} meshes · valid OBJ`);
      }
    } catch (err) {
      results.push(`${file.name}: ${err.message || err}`);
    }
  }
  if (imported) commit('Import assets');
  return results;
}

export async function importGLBFromUrl(url, { name = 'Imported Model' } = {}) {
  // Fetch here instead of handing the URL to the loader: the URL after redirects
  // must pass the same allowlist check as the original.
  const fetched = await fetchRemoteAsset(url);
  if (!fetched.ok) throw new Error(fetched.message);
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(fetched.buffer, '');
  const root = gltf.scene;
  const validation = validateObject3D(root);
  if (!validation.ok) throw new Error(validation.errors[0] || 'Imported model is empty.');
  root.name = name;
  assignIds(root);
  prepareImported(root);
  view.world.add(root);
  registerObject(root);
  setSelection([root]);
  commit(`Import ${name}`);
  return root;
}

export function downloadVideo(blob, filename) {
  return downloadBlob(blob, filename);
}

export function saveJSON(filename, data) {
  return download(filename, JSON.stringify(data, null, 2), 'application/json');
}
