/**
 * Layered terrain material.
 *
 * Terrain colours are baked into vertex colours; this adds optional image maps
 * on top. Four maps (base, vegetation, high, rock) are blended in the standard
 * material shader using the same height/slope thresholds as the baked colours,
 * so the image layers and the vertex tint always agree. With no maps the
 * material stays a plain vertex-coloured standard material.
 */
import * as THREE from 'three';

export const TERRAIN_TEXTURE_LAYERS = Object.freeze([
  { id: 'low', label: 'Base', defaultTiling: 1 },
  { id: 'mid', label: 'Vegetation', defaultTiling: 1.6 },
  { id: 'high', label: 'High', defaultTiling: 1.2 },
  { id: 'rock', label: 'Rock', defaultTiling: 2 },
]);

export const TERRAIN_DEFAULT_TILING = Object.freeze({ low: 1, mid: 1.6, high: 1.2, rock: 2 });

export const DEFAULT_TERRAIN_LAYERS = Object.freeze({
  low: '#b79a6a',
  mid: '#4f6b3a',
  high: '#77756a',
  rock: '#4d4b43',
  lowStart: 0.12,
  lowEnd: 0.34,
  highStart: 0.62,
  highEnd: 0.86,
  rockSlope: 0.42,
});

const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;

function loadMap(dataUrl) {
  if (!dataUrl || typeof document === 'undefined') return null;
  const texture = new THREE.TextureLoader().load(dataUrl);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.userData.dataUrl = dataUrl;
  return texture;
}

function syncUniforms(material) {
  const uniforms = material.userData.terrainShaderUniforms;
  if (!uniforms) return;
  const layers = { ...DEFAULT_TERRAIN_LAYERS, ...(material.userData.terrainLayers || {}) };
  const tiling = { ...TERRAIN_DEFAULT_TILING, ...(material.userData.terrainTiling || {}) };
  const range = material.userData.terrainRange || {};
  uniforms.uTerrainMinY.value = range.minY ?? 0;
  uniforms.uTerrainSpan.value = range.span ?? 1;
  uniforms.uTerrainLowStart.value = layers.lowStart;
  uniforms.uTerrainLowEnd.value = layers.lowEnd;
  uniforms.uTerrainHighStart.value = layers.highStart;
  uniforms.uTerrainHighEnd.value = layers.highEnd;
  uniforms.uTerrainRockSlope.value = layers.rockSlope;
  TERRAIN_TEXTURE_LAYERS.forEach(({ id }) => {
    uniforms[`uTerrain${id[0].toUpperCase()}${id.slice(1)}Tiling`].value = tiling[id] ?? 1;
  });
}

/**
 * Install (or refresh) the layer shader. Passing no maps removes the custom
 * shader and returns the material to baked vertex colours.
 */
export function installTerrainLayerShader(material, { maps = {}, tiling = {}, layers = null, range = null } = {}) {
  if (!material) return { count: 0, maps: {} };
  if (layers) material.userData.terrainLayers = { ...DEFAULT_TERRAIN_LAYERS, ...(material.userData.terrainLayers || {}), ...layers };
  if (range) material.userData.terrainRange = { ...range };
  material.userData.terrainTiling = { ...TERRAIN_DEFAULT_TILING, ...(material.userData.terrainTiling || {}), ...tiling };
  const entries = TERRAIN_TEXTURE_LAYERS.filter(({ id }) => maps[id]);
  const state = material.userData.terrainLayerState || (material.userData.terrainLayerState = { textures: {} });
  const previous = state.textures || {};
  state.textures = {};
  TERRAIN_TEXTURE_LAYERS.forEach(({ id }) => {
    const dataUrl = maps[id];
    if (!dataUrl) return;
    const existing = previous[id];
    if (existing?.userData?.dataUrl === dataUrl) state.textures[id] = existing;
    else {
      existing?.dispose?.();
      state.textures[id] = loadMap(dataUrl);
    }
  });
  Object.values(previous).forEach((texture) => {
    if (texture && !Object.values(state.textures).includes(texture)) texture.dispose?.();
  });
  material.userData.terrainTextures = Object.fromEntries(entries.map(({ id }) => [id, maps[id]]));

  if (!entries.length) {
    material.onBeforeCompile = () => {};
    material.customProgramCacheKey = () => '';
    material.map = null;
    material.userData.terrainShaderUniforms = null;
    material.needsUpdate = true;
    return { count: 0, maps: {} };
  }

  material.map = state.textures.low || state.textures[entries[0].id] || null;
  material.onBeforeCompile = (shader) => {
    const first = entries[0].id;
    const capitalize = (id) => `${id[0].toUpperCase()}${id.slice(1)}`;
    TERRAIN_TEXTURE_LAYERS.forEach(({ id }) => {
      const name = `uTerrain${capitalize(id)}Map`;
      shader.uniforms[name] = { value: state.textures[id] || WHITE };
      const tilingName = `uTerrain${capitalize(id)}Tiling`;
      shader.uniforms[tilingName] = { value: 1 };
    });
    shader.uniforms.uTerrainMinY = { value: 0 };
    shader.uniforms.uTerrainSpan = { value: 1 };
    shader.uniforms.uTerrainLowStart = { value: DEFAULT_TERRAIN_LAYERS.lowStart };
    shader.uniforms.uTerrainLowEnd = { value: DEFAULT_TERRAIN_LAYERS.lowEnd };
    shader.uniforms.uTerrainHighStart = { value: DEFAULT_TERRAIN_LAYERS.highStart };
    shader.uniforms.uTerrainHighEnd = { value: DEFAULT_TERRAIN_LAYERS.highEnd };
    shader.uniforms.uTerrainRockSlope = { value: DEFAULT_TERRAIN_LAYERS.rockSlope };
    material.userData.terrainShaderUniforms = shader.uniforms;
    syncUniforms(material);
    if (first !== 'low') material.map = state.textures[first] || material.map;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vTerrainHeight;\nvarying float vTerrainSlope;',
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvTerrainSlope = 1.0 - abs(objectNormal.y);',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainHeight = position.y;');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform sampler2D uTerrainLowMap;',
          'uniform sampler2D uTerrainMidMap;',
          'uniform sampler2D uTerrainHighMap;',
          'uniform sampler2D uTerrainRockMap;',
          'uniform float uTerrainLowTiling;',
          'uniform float uTerrainMidTiling;',
          'uniform float uTerrainHighTiling;',
          'uniform float uTerrainRockTiling;',
          'uniform float uTerrainMinY;',
          'uniform float uTerrainSpan;',
          'uniform float uTerrainLowStart;',
          'uniform float uTerrainLowEnd;',
          'uniform float uTerrainHighStart;',
          'uniform float uTerrainHighEnd;',
          'uniform float uTerrainRockSlope;',
          'varying float vTerrainHeight;',
          'varying float vTerrainSlope;',
        ].join('\n'),
      )
      .replace(
        '#include <map_fragment>',
        [
          'float terrainHeight = clamp((vTerrainHeight - uTerrainMinY) / max(uTerrainSpan, 0.00001), 0.0, 1.0);',
          'float terrainLow = 1.0 - smoothstep(uTerrainLowStart, uTerrainLowEnd, terrainHeight);',
          'float terrainHigh = smoothstep(uTerrainHighStart, uTerrainHighEnd, terrainHeight);',
          'float terrainRock = smoothstep(uTerrainRockSlope, min(0.95, uTerrainRockSlope + 0.3), vTerrainSlope);',
          'float terrainMid = max(0.0, 1.0 - terrainLow - terrainHigh - terrainRock);',
          'vec3 terrainLowColor = texture2D(uTerrainLowMap, vMapUv * uTerrainLowTiling).rgb;',
          'vec3 terrainMidColor = texture2D(uTerrainMidMap, vMapUv * uTerrainMidTiling).rgb;',
          'vec3 terrainHighColor = texture2D(uTerrainHighMap, vMapUv * uTerrainHighTiling).rgb;',
          'vec3 terrainRockColor = texture2D(uTerrainRockMap, vMapUv * uTerrainRockTiling).rgb;',
          'diffuseColor.rgb *= terrainLowColor * terrainLow + terrainMidColor * terrainMid + terrainHighColor * terrainHigh + terrainRockColor * terrainRock;',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'tgg-terrain-layers-v1';
  material.needsUpdate = true;
  return { count: entries.length, maps: { ...material.userData.terrainTextures } };
}

/** Update thresholds or the height range after a sculpt without reloading maps. */
export function syncTerrainLayerShader(material, { layers = null, range = null, tiling = null } = {}) {
  if (!material) return;
  if (layers) material.userData.terrainLayers = { ...DEFAULT_TERRAIN_LAYERS, ...(material.userData.terrainLayers || {}), ...layers };
  if (range) material.userData.terrainRange = { ...range };
  if (tiling) material.userData.terrainTiling = { ...TERRAIN_DEFAULT_TILING, ...(material.userData.terrainTiling || {}), ...tiling };
  syncUniforms(material);
}

export function terrainTextureCount(material) {
  return Object.keys(material?.userData?.terrainTextures || {}).length;
}
