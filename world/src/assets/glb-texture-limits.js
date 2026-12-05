/**
 * GLB texture embedding limits.
 *
 * GLB has no external files: every map is base64-embedded, so a handful of
 * full-resolution scans can produce a file that is slow to download and heavy
 * to re-import. This report counts the unique images an export will embed
 * (shared textures count once), applies a per-profile dimension cap that the
 * exporter honours, and refuses exports above the encoded-byte budget.
 */
import { textureDataUrlInfo } from '../create/materials.js';

const MiB = 1024 * 1024;

export const GLB_TEXTURE_LIMITS = Object.freeze({
  desktop: { maxTextureSize: 4096, totalEncodedBytes: 24 * MiB },
  balanced: { maxTextureSize: 2048, totalEncodedBytes: 16 * MiB },
  cinematic: { maxTextureSize: 4096, totalEncodedBytes: 24 * MiB },
  mobile: { maxTextureSize: 1024, totalEncodedBytes: 12 * MiB },
  battery: { maxTextureSize: 512, totalEncodedBytes: 6 * MiB },
});

const megabytes = (bytes) => `${(bytes / MiB).toFixed(2)} MB`;

/** Unique data-URL textures referenced by meshes under `root`. */
export function glbTextureReport(root, { profile = 'desktop', limits = null } = {}) {
  const cap = { ...(GLB_TEXTURE_LIMITS[profile] || GLB_TEXTURE_LIMITS.desktop), ...(limits || {}) };
  const byUrl = new Map();
  root?.traverse?.((node) => {
    if (!node?.isMesh && !node?.isSkinnedMesh) return;
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    const sources = [];
    materials.forEach((material) => {
      const textures = material?.userData?.textures || {};
      Object.entries(textures).forEach(([slot, url]) => {
        if (url) sources.push({ slot, url });
      });
      const carrier = material?.map?.userData?.dataUrl;
      if (carrier && !textures.map) sources.push({ slot: 'map', url: carrier });
    });
    sources.forEach(({ slot, url }) => {
      let entry = byUrl.get(url);
      if (!entry) {
        const info = textureDataUrlInfo(url);
        if (!info.ok) return;
        const longest = Math.max(info.width || 0, info.height || 0);
        entry = {
          slot,
          mime: info.mime,
          width: info.width,
          height: info.height,
          encodedBytes: info.bytes,
          resized: longest > cap.maxTextureSize,
          objects: [],
        };
        byUrl.set(url, entry);
      }
      if (node.name && !entry.objects.includes(node.name)) entry.objects.push(node.name);
    });
  });
  const textures = [...byUrl.values()];
  const totalEncodedBytes = textures.reduce((sum, entry) => sum + entry.encodedBytes, 0);
  const resized = textures.filter((entry) => entry.resized);
  const ok = totalEncodedBytes <= cap.totalEncodedBytes;
  const warnings = [];
  if (!ok) {
    warnings.push(
      `Embedded textures use ${megabytes(totalEncodedBytes)}; the ${profile} GLB budget is ${megabytes(cap.totalEncodedBytes)}. Downscale maps or reduce the selection.`,
    );
  }
  if (resized.length) {
    warnings.push(
      `${resized.length} texture${resized.length === 1 ? '' : 's'} exceed ${cap.maxTextureSize}px and will be downscaled in the GLB.`,
    );
  }
  return {
    ok,
    profile,
    limits: cap,
    count: textures.length,
    textures,
    totalEncodedBytes,
    resized: resized.length,
    warnings,
  };
}

export function formatEmbeddedTextureReport(report) {
  if (!report?.count) return 'No embedded textures.';
  const size = report.totalEncodedBytes >= MiB
    ? megabytes(report.totalEncodedBytes)
    : `${Math.max(1, Math.round(report.totalEncodedBytes / 1024))} KiB`;
  const downscaled = report.resized ? ` · ${report.resized} downscaled` : '';
  return `Textures: ${report.count} embedded · ${size}${downscaled}.`;
}
