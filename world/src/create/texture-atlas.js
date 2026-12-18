/**
 * Texture atlas export.
 *
 * Studio materials keep each PBR map as its own data URL. External tools and
 * game engines usually want one packed image plus the coordinates of each map,
 * so this module shelves the selected materials' maps into a single PNG and
 * writes a manifest describing every region. It is an export packaging step,
 * not a UV re-unwrap: the manifest gives each map's rectangle and UVs, and the
 * model keeps its own UVs.
 */
import { TEXTURE_SLOTS, textureDataUrlInfo } from './materials.js';

export const TEXTURE_ATLAS_FORMAT = 'tgg-texture-atlas';
export const TEXTURE_ATLAS_VERSION = 1;
export const TEXTURE_ATLAS_LIMITS = Object.freeze({
  maxSize: 4096,
  defaultSize: 2048,
  padding: 2,
});

function pow2ceil(value) {
  let size = 1;
  while (size < value) size *= 2;
  return size;
}

/**
 * Unique texture maps used by a list of live materials. A map shared by several
 * slots is packed once and the manifest lists every slot it serves.
 */
export function collectMaterialTextures(materials = []) {
  const bySource = new Map();
  (materials || []).forEach((material) => {
    if (!material || material.isShaderMaterial) return;
    TEXTURE_SLOTS.forEach((slot) => {
      const dataUrl = material.userData?.textures?.[slot.id] || material[slot.id]?.userData?.dataUrl;
      if (typeof dataUrl !== 'string' || !dataUrl) return;
      let entry = bySource.get(dataUrl);
      if (!entry) {
        const info = textureDataUrlInfo(dataUrl);
        entry = {
          id: `map-${bySource.size + 1}`,
          source: dataUrl,
          slots: [],
          width: info.ok ? info.width : null,
          height: info.ok ? info.height : null,
        };
        bySource.set(dataUrl, entry);
      }
      if (!entry.slots.includes(slot.id)) entry.slots.push(slot.id);
    });
  });
  const maps = [];
  const skipped = [];
  bySource.forEach((entry) => {
    if (entry.width > 0 && entry.height > 0) maps.push(entry);
    else skipped.push({ slot: entry.slots[0], reason: 'Texture dimensions could not be read.' });
  });
  return { maps, skipped };
}

function placementsFor(sorted, width, padding) {
  const placements = [];
  let x = padding;
  let y = padding;
  let shelfHeight = 0;
  for (const item of sorted) {
    if (item.width + padding * 2 > width) return null;
    if (x + item.width + padding > width) {
      x = padding;
      y += shelfHeight + padding;
      shelfHeight = 0;
    }
    placements.push({ ...item, x, y });
    x += item.width + padding;
    shelfHeight = Math.max(shelfHeight, item.height);
  }
  return { placements, usedHeight: y + shelfHeight + padding };
}

/**
 * Shelf-pack maps into a power-of-two square. The atlas grows wider first and
 * only then taller, so a small material set never allocates a huge empty square.
 */
export function planTextureAtlas(maps, { padding = TEXTURE_ATLAS_LIMITS.padding, maxSize = TEXTURE_ATLAS_LIMITS.defaultSize } = {}) {
  const items = (maps || []).filter((map) => map?.width > 0 && map?.height > 0);
  if (!items.length) {
    return { ok: false, maps: 0, errors: ['No texture maps with readable dimensions to pack.'] };
  }
  const pad = Math.max(0, Math.floor(Number(padding) || 0));
  const limit = Math.min(Math.max(64, Math.floor(Number(maxSize) || TEXTURE_ATLAS_LIMITS.defaultSize)), TEXTURE_ATLAS_LIMITS.maxSize);
  const sorted = [...items].sort(
    (a, b) => b.height - a.height || b.width - a.width || String(a.id).localeCompare(String(b.id)),
  );
  if (sorted[0].width + pad * 2 > limit) {
    return {
      ok: false,
      maps: sorted.length,
      errors: [`The largest map is ${sorted[0].width}px wide; the atlas limit is ${limit}px.`],
    };
  }
  for (let width = pow2ceil(sorted[0].width + pad * 2); width <= limit; width *= 2) {
    const packed = placementsFor(sorted, width, pad);
    if (!packed || packed.usedHeight > limit) continue;
    const height = pow2ceil(packed.usedHeight);
    if (height > limit) continue;
    const placements = packed.placements.map((item) => ({
      id: item.id,
      slots: [...item.slots],
      source: item.source,
      width: item.width,
      height: item.height,
      rect: { x: item.x, y: item.y, width: item.width, height: item.height },
      // Three.js textures flip Y, so v is measured from the bottom of the image.
      uv: {
        u0: item.x / width,
        v0: 1 - (item.y + item.height) / height,
        u1: (item.x + item.width) / width,
        v1: 1 - item.y / height,
      },
    }));
    const usedArea = placements.reduce((sum, item) => sum + item.width * item.height, 0);
    return {
      ok: true,
      width,
      height,
      padding: pad,
      maps: placements.length,
      placements,
      fill: usedArea / (width * height),
    };
  }
  return {
    ok: false,
    maps: sorted.length,
    errors: [`The selected maps do not fit in a ${limit}px atlas.`],
  };
}

/** JSON manifest written next to the atlas PNG. */
export function textureAtlasManifest(plan, { name = 'TGG Texture Atlas', createdAt = null } = {}) {
  if (!plan?.ok) return null;
  return {
    format: TEXTURE_ATLAS_FORMAT,
    version: TEXTURE_ATLAS_VERSION,
    name,
    width: plan.width,
    height: plan.height,
    padding: plan.padding,
    flipY: true,
    coordinateSpace: 'uv-origin-bottom-left',
    createdAt: createdAt || new Date().toISOString(),
    maps: plan.placements.map((item) => ({
      slots: item.slots,
      source: item.source,
      rect: item.rect,
      uv: item.uv,
    })),
  };
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Pack the materials' maps into one PNG data URL plus its manifest. */
export async function buildTextureAtlas(materials, { maxSize = TEXTURE_ATLAS_LIMITS.defaultSize, padding = TEXTURE_ATLAS_LIMITS.padding, name } = {}) {
  const collected = collectMaterialTextures(materials);
  const failed = (message, extra = {}) => ({ ok: false, message, skipped: collected.skipped, ...extra });
  if (!collected.maps.length) return failed('Select a material with texture maps to export an atlas.');
  const plan = planTextureAtlas(collected.maps, { maxSize, padding });
  if (!plan.ok) return failed(plan.errors[0], { plan });
  if (typeof document === 'undefined' || typeof Image !== 'function') {
    return failed('Atlas export needs a browser canvas.', { plan });
  }
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return failed('The browser did not provide a 2D canvas context.', { plan });
  const images = await Promise.all(plan.placements.map((item) => loadImage(item.source)));
  const undecoded = plan.placements.filter((_, index) => !images[index]).map((item) => item.slots[0]);
  if (undecoded.length) {
    return failed(
      `Could not decode ${undecoded.length} texture map${undecoded.length === 1 ? '' : 's'} (${undecoded.join(', ')}).`,
      { plan },
    );
  }
  plan.placements.forEach((item, index) => {
    ctx.drawImage(images[index], item.rect.x, item.rect.y, item.rect.width, item.rect.height);
  });
  return {
    ok: true,
    width: plan.width,
    height: plan.height,
    dataUrl: canvas.toDataURL('image/png'),
    manifest: textureAtlasManifest(plan, { name }),
    plan,
    skipped: collected.skipped,
    message: `Packed ${plan.maps} map${plan.maps === 1 ? '' : 's'} into a ${plan.width}×${plan.height} atlas.`,
  };
}
