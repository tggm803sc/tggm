/**
 * Deterministic first gate for the graphics supervisor. Audits actual scene
 * objects, not screenshots or an AI guess. Unregistered legacy objects are
 * outside this gate until their scene is migrated. A canvas fixture proves
 * dimensions/metadata, not visual readability on a real device.
 */
export function auditSceneSigns(root, { required = [], minFontPx = 12 } = {}) {
  const issues = [];
  const found = new Set();
  if (!root || typeof root.traverse !== 'function') {
    return { checked: 0, issues: [{ code: 'missing-scene' }] };
  }
  let checked = 0;
  root.traverse(node => {
    if (!node.isMesh || typeof node.userData?.tggSignText !== 'string') return;
    checked += 1;
    const label = node.userData.tggSignText.trim();
    const name = node.name || '(unnamed sign)';
    found.add(name);
    if (!label) issues.push({ code: 'blank-sign', name });
    if (node.visible === false) issues.push({ code: 'hidden-sign', name });
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const faces = materials.filter(mat => mat?.userData?.tggSign);
    if (!faces.length) issues.push({ code: 'missing-sign-material', name });
    for (const mat of new Set(faces)) {
      const texture = mat.map;
      const info = texture?.userData?.tggSign;
      if (!texture || !info || !(texture.image?.width > 0) || !(texture.image?.height > 0)) {
        issues.push({ code: 'missing-sign-texture', name });
        continue;
      }
      const canonical = text => text.trim().split(/\s+/).join(' ');
      if (canonical(info.text) !== canonical(label)) issues.push({ code: 'sign-text-mismatch', name });
      if (!Number.isFinite(info.minFontPx) || info.minFontPx < minFontPx) issues.push({ code: 'sign-font-too-small', name });
    }
    const positions = node.geometry?.attributes?.position;
    if (!positions || positions.count < 3) issues.push({ code: 'missing-sign-geometry', name });
  });
  for (const name of required) {
    if (!found.has(name)) issues.push({ code: 'missing-required-sign', name });
  }
  return { checked, issues };
}
