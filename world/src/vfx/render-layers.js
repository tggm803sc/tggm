/**
 * Compositing render layers and alpha-pass export (W3-41/W3-42). Layers are
 * captured by isolating classified scene roots, never by mutating project data.
 */
import { screenshot, view } from '../core/scene.js';
import { downloadDataUrl } from '../scan/capture.js';
import { sanitizeFilename } from '../core/files.js';

export const RENDER_LAYERS = Object.freeze([
  { id: 'beauty', label: 'Beauty', kinds: null, transparent: false },
  { id: 'environment', label: 'Environment', kinds: ['environment'], transparent: false },
  { id: 'characters', label: 'Characters', kinds: ['character'], transparent: true },
  { id: 'vfx', label: 'VFX', kinds: ['vfx'], transparent: true },
  { id: 'props', label: 'Props', kinds: ['prop'], transparent: true },
  { id: 'alpha', label: 'Alpha pass', kinds: null, transparent: true },
]);

export function classifyRenderNode(node) {
  if (!node || node.userData?.helper) return 'helper';
  if (node.userData?.characterInstance || node.userData?.type === 'character') return 'character';
  if (node.isPoints || node.userData?.vfx) return 'vfx';
  if (node.userData?.terrain || node.userData?.environment || node.name === 'Environment') return 'environment';
  if (node.userData?.prop || node.isMesh || node.isGroup) return 'prop';
  return 'other';
}

export function captureRenderLayerSet({ objects, capture = screenshot, save = null, prefix = 'tgg-layer' } = {}) {
  const roots = (Array.isArray(objects) ? objects : []).filter((node) => node && !node.userData?.helper);
  if (!roots.length) return { ok: false, message: 'There is nothing to render.' };
  const previous = roots.map((node) => node.visible);
  const results = [];
  try {
    for (const layer of RENDER_LAYERS) {
      roots.forEach((node, index) => {
        node.visible = layer.kinds ? layer.kinds.includes(classifyRenderNode(node)) : previous[index];
      });
      const data = capture({ transparent: layer.transparent });
      if (!data) {
        results.push({ ...layer, ok: false, error: 'The renderer returned no pixels.' });
        continue;
      }
      const filename = `${sanitizeFilename(prefix)}-${layer.id}.png`;
      const saved = save ? save(data, filename) : { ok: true, filename };
      results.push({ ...layer, ok: saved?.ok !== false, filename, data, saved });
    }
  } finally {
    roots.forEach((node, index) => {
      node.visible = previous[index];
    });
  }
  return {
    ok: results.every((entry) => entry.ok),
    layers: results,
    message: results.every((entry) => entry.ok)
      ? `${results.length} render layers ready.`
      : `Render layers finished with ${results.filter((entry) => !entry.ok).length} failure(s).`,
  };
}

export function exportRenderLayers({ prefix = 'tgg-shot' } = {}) {
  return captureRenderLayerSet({
    objects: view.world?.children || [],
    save: (data, filename) => downloadDataUrl(data, filename),
    prefix,
  });
}

export function exportAlphaPass({ filename = 'tgg-alpha.png' } = {}) {
  const data = screenshot({ transparent: true });
  const safe = sanitizeFilename(filename);
  return { ...downloadDataUrl(data, safe), filename: safe, transparent: true };
}
