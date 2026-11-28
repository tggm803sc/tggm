/**
 * TGG Graphics Studio — asset inspection.
 *
 * Everything here is measured from the parsed scene graph; nothing is inferred
 * from the file name. Texture dimensions come from the loaded image, so a
 * downscaled texture shows its real new size after optimization.
 */
import * as THREE from 'three';

const BOX = new THREE.Box3();
const SIZE = new THREE.Vector3();

export const MAP_SLOTS = Object.freeze([
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
]);

export function textureSize(texture) {
  const image = texture?.image;
  if (!image) return { width: 0, height: 0 };
  const width = image.width || image.videoWidth || image.naturalWidth || 0;
  const height = image.height || image.videoHeight || image.naturalHeight || 0;
  return { width, height };
}

export function materialMaps(material) {
  return MAP_SLOTS.map((slot) => {
    const texture = material?.[slot];
    if (!texture) return null;
    const size = textureSize(texture);
    return { slot, width: size.width, height: size.height, name: texture.name || slot };
  }).filter(Boolean);
}

function colorOf(color) {
  return color?.isColor ? `#${color.getHexString()}` : null;
}

function describeMaterial(material) {
  return {
    uuid: material.uuid,
    name: material.name || 'material',
    type: material.type,
    color: colorOf(material.color),
    emissive: colorOf(material.emissive),
    metalness: Number.isFinite(material.metalness) ? material.metalness : null,
    roughness: Number.isFinite(material.roughness) ? material.roughness : null,
    transparent: !!material.transparent,
    opacity: Number.isFinite(material.opacity) ? material.opacity : null,
    maps: materialMaps(material),
  };
}

/** Measure a parsed scene graph without touching it. */
export function inspectObject(root, { bytes = 0, animations = [] } = {}) {
  let meshes = 0;
  let visibleMeshes = 0;
  let drawCalls = 0;
  let triangles = 0;
  let vertices = 0;
  let bones = 0;
  let skinned = 0;
  let lights = 0;
  const materials = new Map();
  const textures = new Map();

  root?.traverse?.((object) => {
    if (object.isBone) bones += 1;
    if (object.isLight) lights += 1;
    if (object.isSkinnedMesh) skinned += 1;
    if (!object.isMesh) return;
    meshes += 1;
    const materials_ = Array.isArray(object.material) ? object.material : [object.material];
    if (object.visible) {
      visibleMeshes += 1;
      // A single-material mesh costs one draw even though BoxGeometry carries
      // six vertex groups; groups only split draws when a material array does.
      drawCalls += Array.isArray(object.material) ? object.geometry?.groups?.length || materials_.length : 1;
      const geometry = object.geometry;
      const position = geometry?.getAttribute?.('position');
      if (position) {
        vertices += position.count;
        triangles += geometry.index ? geometry.index.count / 3 : position.count / 3;
      }
    }
    materials_.forEach((material) => {
      if (!material || materials.has(material.uuid)) return;
      const described = describeMaterial(material);
      materials.set(material.uuid, described);
      described.maps.forEach((entry) => {
        const key = `${entry.slot}:${entry.width}x${entry.height}:${entry.name}`;
        if (!textures.has(key)) textures.set(key, entry);
      });
    });
  });

  let bounds = null;
  try {
    BOX.setFromObject(root);
    if (!BOX.isEmpty()) {
      BOX.getSize(SIZE);
      bounds = {
        min: [round(BOX.min.x), round(BOX.min.y), round(BOX.min.z)],
        max: [round(BOX.max.x), round(BOX.max.y), round(BOX.max.z)],
        size: [round(SIZE.x), round(SIZE.y), round(SIZE.z)],
      };
    }
  } catch {
    bounds = null;
  }

  const textureList = [...textures.values()];
  const maxSize = textureList.reduce((max, texture) => Math.max(max, texture.width, texture.height), 0);

  return {
    name: root?.name || 'Asset',
    meshes,
    visibleMeshes,
    skinned,
    bones,
    lights,
    drawCalls,
    triangles: Math.round(triangles),
    vertices,
    materials: [...materials.values()],
    textures: { count: textureList.length, maxSize, list: textureList },
    animations: animations.map((clip) => ({
      name: clip.name || 'clip',
      duration: Number((clip.duration || 0).toFixed(3)),
      tracks: clip.tracks?.length || 0,
    })),
    bounds,
    bytes,
  };
}

function round(value) {
  return Number(value.toFixed(3));
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} kB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

/** Compact one-line summary for the HUD and report headers. */
export function statsSummary(stats) {
  if (!stats) return '';
  return [
    `${formatCount(stats.triangles)} tris`,
    `${stats.drawCalls} draws`,
    `${formatCount(stats.vertices)} verts`,
    `${stats.materials.length} materials`,
    `${stats.textures.count} textures`,
    formatBytes(stats.bytes),
  ].join(' · ');
}

export function formatCount(value) {
  const number = Number(value) || 0;
  if (number >= 1000000) return `${(number / 1000000).toFixed(2)}M`;
  if (number >= 1000) return `${(number / 1000).toFixed(1)}k`;
  return String(Math.round(number));
}
