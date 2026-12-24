/**
 * Machine-readable integration manifest for TGG and FreeBuff hosts.
 *
 * The manifest is the single place a host can discover the documents this
 * studio reads and writes, the bridge event it emits, and the module API that
 * is intentionally stable. Contract tests import every listed module and fail
 * if a named export disappears.
 */
import { app } from '../core/state.js';
import {
  ANIMATION_FORMAT,
  ANIMATION_VERSION,
  ASSET_LIBRARY_FORMAT,
  ASSET_LIBRARY_VERSION,
  BRIDGE_EVENT,
  BRIDGE_EVENT_VERSION,
  CHARACTER_FORMAT,
  CHARACTER_VERSION,
  FILM_FORMAT,
  FILM_VERSION,
  GAME_EXPORT_FORMAT,
  GAME_EXPORT_VERSION,
  GLB_FORMAT,
  GLB_VERSION,
  INTEGRATION_ID,
  LIBRARY_ASSET_FORMAT,
  LIBRARY_ASSET_VERSION,
  PROJECT_FORMAT,
  PROJECT_VERSION,
} from '../core/contracts.js';

export const INTEGRATION_MANIFEST = Object.freeze({
  id: INTEGRATION_ID,
  name: 'TGG Creative Universe',
  version: app.version,
  formats: Object.freeze({
    project: Object.freeze({
      id: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      mediaType: 'application/json',
    }),
    assetLibrary: Object.freeze({
      id: ASSET_LIBRARY_FORMAT,
      version: ASSET_LIBRARY_VERSION,
      mediaType: 'application/json',
    }),
    libraryAsset: Object.freeze({
      id: LIBRARY_ASSET_FORMAT,
      version: LIBRARY_ASSET_VERSION,
      mediaType: 'application/json',
    }),
    glb: Object.freeze({
      id: GLB_FORMAT,
      version: GLB_VERSION,
      mediaType: 'model/gltf-binary',
    }),
    shaderGraph: Object.freeze({ id: 'tgg-shader-graph', version: 1, mediaType: 'application/json' }),
    material: Object.freeze({ id: 'tgg-material', version: 1, mediaType: 'application/json' }),
    effect: Object.freeze({ id: 'tgg-effect', version: 1, mediaType: 'application/json' }),
    lightRig: Object.freeze({ id: 'tgg-light-rig', version: 1, mediaType: 'application/json' }),
    character: Object.freeze({ id: CHARACTER_FORMAT, version: CHARACTER_VERSION, mediaType: 'application/json' }),
    animation: Object.freeze({ id: ANIMATION_FORMAT, version: ANIMATION_VERSION, mediaType: 'application/json' }),
    film: Object.freeze({ id: FILM_FORMAT, version: FILM_VERSION, mediaType: 'application/json' }),
    productionManifest: Object.freeze({ id: 'tgg.studio.production-manifest.v1', version: 1, mediaType: 'application/json' }),
    gameExport: Object.freeze({ id: GAME_EXPORT_FORMAT, version: GAME_EXPORT_VERSION, mediaType: 'application/json' }),
  }),
  bridge: Object.freeze({
    event: BRIDGE_EVENT,
    version: BRIDGE_EVENT_VERSION,
    manifestUrl: '/tgg-assets/manifest.json',
    directions: Object.freeze(['import', 'export']),
  }),
  services: Object.freeze([
    Object.freeze({
      id: 'project',
      module: '../core/project.js',
      exports: Object.freeze(['serializeWorld', 'applyWorld', 'exportProjectJSON', 'importProjectJSON']),
    }),
    Object.freeze({
      id: 'asset-library',
      module: '../assets/library.js',
      exports: Object.freeze(['saveAsset', 'listAssets', 'getAsset', 'applyAsset', 'exportLibraryJSON', 'importLibraryPack']),
    }),
    Object.freeze({
      id: 'glb',
      module: '../assets/io.js',
      exports: Object.freeze(['buildObjectGLB', 'exportGLB', 'parseGLTFAsset', 'importGLBFromUrl']),
    }),
    Object.freeze({
      id: 'shader-graph',
      module: '../vfx/shader-graph.js',
      exports: Object.freeze([
        'createShaderGraphAsset',
        'applyShaderAsset',
        'buildShaderMaterial',
        'validateShaderGraphAsset',
      ]),
    }),
    Object.freeze({
      id: 'material',
      module: '../create/material-assets.js',
      exports: Object.freeze(['createMaterialAsset', 'applyMaterialAsset', 'validateMaterialAsset']),
    }),
    Object.freeze({
      id: 'effect',
      module: '../vfx/effect-assets.js',
      exports: Object.freeze(['createEffectAsset', 'effectFromAsset', 'validateEffectAsset']),
    }),
    Object.freeze({
      id: 'lighting',
      module: '../vfx/effect-assets.js',
      exports: Object.freeze(['createLightRigAsset', 'applyLightRig', 'validateLightRig']),
    }),
    Object.freeze({
      id: 'character',
      module: '../character/humanoid.js',
      exports: Object.freeze(['createCharacter', 'anyCharacter']),
    }),
    Object.freeze({
      id: 'animation',
      module: '../anim/timeline.js',
      exports: Object.freeze(['validateClip', 'addClip', 'syncClip', 'ensureProjectClips']),
    }),
    Object.freeze({
      id: 'film',
      module: '../film/storyboard.js',
      exports: Object.freeze(['ensureFilm', 'addShot', 'updateShot', 'activeFilm']),
    }),
    Object.freeze({
      id: 'game-export',
      module: '../game/exporter.js',
      exports: Object.freeze(['buildGameGLB', 'exportGameHTML']),
    }),
    Object.freeze({
      id: 'production-pipeline',
      module: './production-pipeline.js',
      exports: Object.freeze(['listProductionTargets', 'validateProductionManifest', 'validateBlenderCandidate', 'evaluateProductionGate']),
    }),
    Object.freeze({
      id: 'bridge',
      module: './tgg.js',
      exports: Object.freeze([
        'bridgeStatus',
        'readBridgeMessage',
        'initBridgeHandshake',
        'beginBridgeHandshake',
        'discoverTGGAssets',
        'sendAssetToTGG',
        'buildDAWCueSheet',
        'freebuffCapabilityRequest',
        'readFreebuffCapabilities',
        'freebuffAssetPickerRequest',
        'readFreebuffAssetPicker',
        'freebuffSaveOpenRequest',
        'readFreebuffSaveOpen',
      ]),
    }),
  ]),
});

export function integrationSummary() {
  return {
    id: INTEGRATION_MANIFEST.id,
    version: INTEGRATION_MANIFEST.version,
    formats: Object.keys(INTEGRATION_MANIFEST.formats),
    services: INTEGRATION_MANIFEST.services.map((service) => service.id),
    bridgeEvent: INTEGRATION_MANIFEST.bridge.event,
    bridgeVersion: INTEGRATION_MANIFEST.bridge.version,
  };
}

