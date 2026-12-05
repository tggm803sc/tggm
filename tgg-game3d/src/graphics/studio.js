import { createAssetLibrary, DEFAULT_MANIFEST } from './assets.js';
import { setAnisotropy } from './materials.js';
import { budgetReport, detectDevice, qualityNames, resolveProfile } from './quality.js';
import { createPerfMonitor, formatSample } from './perf.js';
import { captureCanvas, compareWithBaseline, createBaselineStore, DEFAULT_CAPTURE_WIDTH } from './compare.js';
import { LIGHTING_PRESETS, PHOTO_VIEWS, resolveView } from './presets.js';
import { GLB_LIMITS, loadGLB, loadGLBBuffer } from './glb.js';

// TGG Graphics Studio: the face the game, the tests and any future tool talk to.
//
// It owns no rendering of its own. Everything it exposes — quality, assets, perf,
// photo views, before/after comparison — is a documented handle onto systems that
// already exist in main.js, so the studio can be queried in a debug session or by
// an automated check without a second code path building a second world.

export function createGraphicsStudio(context) {
  const {
    renderer,
    scene,
    camera,
    // Applied by main.js, which owns the renderer, sun and district.
    applyQuality,
    worldClock,
    applyWorldLight,
    // Photo mode: main.js yields its follow camera to `config`, or takes it back
    // when the studio releases it.
    setPhoto,
    // Where the game keeps its save, so a quality change survives a reload.
    saveSettings,
    storage = globalThis.localStorage,
    loadMs = 0,
    manifest = DEFAULT_MANIFEST,
    assetLoader = loadGLB,
    assetBufferLoader = loadGLBBuffer,
  } = context;

  const assets = createAssetLibrary(manifest);
  const perf = createPerfMonitor({ loadMs });
  const baselines = createBaselineStore(storage);
  const state = {
    quality: context.quality ?? 'high',
    photo: null,
    lastCapture: null,
  };
  const loadedAssets = new Map();
  const pendingAssets = new Map();

  function assertAssetBudget(asset, report) {
    const stats = report?.stats;
    if (!stats) throw new Error(`${asset.id} loader returned no validation statistics`);
    const triangleLimit = asset.budget?.triangles;
    const drawCallLimit = asset.budget?.drawCalls;
    const materialLimit = asset.budget?.materials;
    const textureLimit = asset.budget?.textures;
    const imageLimit = asset.budget?.images;
    if (Number.isFinite(triangleLimit) && stats.triangles > triangleLimit) {
      throw new Error(`${asset.id} has ${stats.triangles} triangles, over its ${triangleLimit} triangle slot budget`);
    }
    if (Number.isFinite(drawCallLimit) && stats.drawCallsEstimate > drawCallLimit) {
      throw new Error(`${asset.id} has an estimated ${stats.drawCallsEstimate} draw calls, over its ${drawCallLimit} draw-call slot budget`);
    }
    if (Number.isFinite(materialLimit) && stats.materials > materialLimit) {
      throw new Error(`${asset.id} has ${stats.materials} materials, over its ${materialLimit} material slot budget`);
    }
    if (Number.isFinite(textureLimit) && stats.textures > textureLimit) {
      throw new Error(`${asset.id} has ${stats.textures} textures, over its ${textureLimit} texture slot budget`);
    }
    if (Number.isFinite(imageLimit) && stats.images > imageLimit) {
      throw new Error(`${asset.id} has ${stats.images} images, over its ${imageLimit} image slot budget`);
    }
  }

  const profile = () => resolveProfile(state.quality);
  const anisotropyLimit = () => Math.min(profile().anisotropy, renderer?.capabilities?.getMaxAnisotropy?.() ?? profile().anisotropy);
  setAnisotropy(anisotropyLimit());

  function setQuality(name) {
    const resolved = resolveProfile(name);
    state.quality = resolved.name;
    setAnisotropy(Math.min(resolved.anisotropy, renderer?.capabilities?.getMaxAnisotropy?.() ?? resolved.anisotropy));
    const applied = applyQuality ? applyQuality(resolved.name) : null;
    saveSettings?.(resolved.name);
    return { profile: resolved, applied };
  }

  // Puts the game into a fixed camera for a comparison shot: sets the hour, places
  // the walker where a view needs one, and hands the camera to main.js.
  function photo(id, { hour } = {}) {
    const view = resolveView(id, { car: context.car?.(), walker: context.walker?.() });
    if (view.place && context.placeWalker) context.placeWalker(view.place);
    const targetHour = hour ?? view.hour;
    worldClock?.setHour(targetHour);
    applyWorldLight?.();
    state.photo = { id: view.id, hour: targetHour, camera: view.camera };
    setPhoto?.(state.photo);
    return { ...state.photo, label: view.label };
  }

  function exitPhoto() {
    state.photo = null;
    setPhoto?.(null);
    return true;
  }

  // Reads the canvas at a fixed width. Called right after a render, so it never
  // returns the blank frame a non-preserved drawing buffer would give.
  function capture({ width = DEFAULT_CAPTURE_WIDTH } = {}) {
    if (!renderer || !scene || !camera) throw new Error('the studio has no renderer to capture');
    const dataURL = captureCanvas(renderer, scene, camera, { width });
    state.lastCapture = { at: Date.now(), width, id: state.photo?.id ?? null };
    return dataURL;
  }

  function saveBaseline(view = state.photo?.id ?? 'default') {
    return { view, bytes: baselines.save(view, capture()) };
  }

  async function compareToBaseline(view = state.photo?.id ?? 'default') {
    const baseline = baselines.load(view);
    if (!baseline) return { view, ok: false, reason: 'no baseline stored for this view' };
    const diff = await compareWithBaseline(capture(), baseline);
    return { view, ok: true, ...diff };
  }

  // Authored GLBs are validated before parsing, then attached to the existing
  // game scene. The studio never creates a second renderer or scene.
  function loadAsset(id) {
    if (!scene?.add) return Promise.reject(new Error('the studio has no scene to receive authored assets'));
    const asset = assets.get(id);
    if (!asset) return Promise.reject(new Error(`unknown asset: ${id}`));
    if (asset.source !== 'glb' || !asset.url) return Promise.reject(new Error(`${id} is not a declared GLB asset`));
    if (loadedAssets.has(id)) return Promise.resolve(loadedAssets.get(id).result);
    if (pendingAssets.has(id)) return pendingAssets.get(id);
    const url = String(asset.url);
    let decodedUrl;
    try {
      decodedUrl = decodeURIComponent(url);
    } catch {
      return Promise.reject(new Error('authored asset URL must be a safe relative path'));
    }
    const hasBackslash = (value) => value.includes(String.fromCharCode(92));
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('/') || hasBackslash(url) ||
      hasBackslash(decodedUrl) || decodedUrl.split('/').includes('..')) {
      return Promise.reject(new Error('authored asset URL must be a safe relative path'));
    }
    const pending = (async () => {
      const result = await assetLoader(asset.url);
      if (!result?.scene) throw new Error(`${id} loader returned no scene`);
      if (!result.report?.ok || !result.report.stats) throw new Error(`${id} failed GLB validation`);
      assertAssetBudget(asset, result.report);
      scene.add(result.scene);
      loadedAssets.set(id, { result, asset });
      assets.register({ ...asset, status: 'in-game', module: 'runtime GLB loader', report: result.report?.summary ?? null });
      return result;
    })();
    pendingAssets.set(id, pending);
    pending.then(
      () => { if (pendingAssets.get(id) === pending) pendingAssets.delete(id); },
      () => { if (pendingAssets.get(id) === pending) pendingAssets.delete(id); },
    );
    return pending;
  }


  // Local uploads are read in memory, validated against the same GLB budgets,
  // then attached to the same scene. Nothing is uploaded to a server.
  function loadAssetFile(id, file) {
    if (!scene?.add) return Promise.reject(new Error('the studio has no scene to receive authored assets'));
    const asset = assets.get(id);
    if (!asset) return Promise.reject(new Error(`unknown asset: ${id}`));
    if (asset.source !== 'glb') return Promise.reject(new Error(`${id} is not a GLB asset slot`));
    if (!file || typeof file.arrayBuffer !== 'function') return Promise.reject(new Error('choose a valid GLB file'));
    if (file.name && !/\.glb$/i.test(file.name)) return Promise.reject(new Error('choose a .glb file'));
    if (file.size > GLB_LIMITS.bytes) return Promise.reject(new Error(`file exceeds the ${GLB_LIMITS.bytes} byte upload limit`));
    if (loadedAssets.has(id)) return Promise.reject(new Error(`${id} is already loaded; unload it before replacing it`));
    if (pendingAssets.has(id)) return pendingAssets.get(id);
    const pending = (async () => {
      const buffer = await file.arrayBuffer();
      const result = await assetBufferLoader(buffer);
      if (!result?.scene) throw new Error(`${id} importer returned no scene`);
      if (!result.report?.ok || !result.report.stats) throw new Error(`${id} failed GLB validation`);
      assertAssetBudget(asset, result.report);
      scene.add(result.scene);
      loadedAssets.set(id, { result, asset, source: 'upload', fileName: file.name ?? 'uploaded.glb' });
      assets.register({ ...asset, status: 'in-game', module: 'local GLB import', report: result.report?.summary ?? null });
      return result;
    })();
    pendingAssets.set(id, pending);
    pending.then(
      () => { if (pendingAssets.get(id) === pending) pendingAssets.delete(id); },
      () => { if (pendingAssets.get(id) === pending) pendingAssets.delete(id); },
    );
    return pending;
  }

  function unloadAsset(id) {
    const loaded = loadedAssets.get(id);
    if (!loaded) return false;
    scene?.remove?.(loaded.result.scene);
    const root = loaded.result.scene;
    const objects = [];
    if (root?.traverse) root.traverse((object) => objects.push(object));
    else if (root) objects.push(root);
    for (const object of objects) {
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) value?.isTexture && value.dispose?.();
        material.dispose?.();
      }
    }
    const { module: _module, report: _report, ...reserved } = loaded.asset;
    assets.register({ ...reserved, status: 'declared' });
    loadedAssets.delete(id);
    return true;
  }

  function unloadAllAssets() {
    for (const id of [...loadedAssets.keys()]) unloadAsset(id);
    return true;
  }

  function report() {
    const sample = perf.sample(renderer);
    const limits = budgetReport(sample, state.quality);
    return {
      profile: profile(),
      quality: state.quality,
      sample,
      budget: limits,
      summary: formatSample(sample),
      assets: assets.export().counts,
      loadedAuthoredAssets: [...loadedAssets.keys()],
      pendingAuthoredAssets: [...pendingAssets.keys()],
      photo: state.photo?.id ?? null,
    };
  }

  const capabilities = Object.freeze({
    assetManifest: true,
    glbValidation: true,
    frameSampling: true,
    screenshotComparison: true,
    proceduralPbrFactory: true,
    runtimeGlbLoading: true,
    dynamicShadows: false,
    environmentMapReflections: false,
    get authoredGlbAssetsInGame() {
      return assets.inGame().some((asset) => asset.source === 'glb');
    },
    get authoredGlbAssetsPending() {
      return assets.pending().filter((asset) => asset.source === 'glb').length;
    },
  });

  return {
    capabilities,
    // Quality
    quality: () => profile(),
    qualityNames,
    setQuality,
    detect: () => detectDevice({
      width: globalThis.innerWidth ?? 1280,
      dpr: globalThis.devicePixelRatio ?? 1,
      hardwareConcurrency: globalThis.navigator?.hardwareConcurrency ?? 4,
      deviceMemory: globalThis.navigator?.deviceMemory ?? 4,
      mobile: /Android|iPhone|iPad/i.test(globalThis.navigator?.userAgent ?? ''),
    }),
    qualityReport: () => budgetReport(perf.sample(renderer), state.quality),

    // Assets
    assets,
    manifest: () => assets.export(),
    validateAssets: () => assets.validate(),
    loadAsset,
    loadAssetFile,
    unloadAsset,
    unloadAllAssets,

    // Performance
    perf,
    tick: (now) => perf.tick(now),
    sample: () => perf.sample(renderer),
    report,
    markLoad: (ms) => perf.markLoad(ms),

    // Views and visual QA
    presets: LIGHTING_PRESETS,
    views: PHOTO_VIEWS.map(({ id, label, hour, subject }) => ({ id, label, hour, subject: subject ?? 'camera' })),
    photo,
    exitPhoto,
    currentPhoto: () => state.photo,
    capture,
    saveBaseline,
    compareToBaseline,
    baselines: () => baselines.keys(),
  };
}
