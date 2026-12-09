/**
 * TGG Rig Diagnostics — reusable skeletal validation for TGG World.
 *
 * Pure, side-effect-free checks that can run in Node tests and in the
 * browser. They report invalid transforms, abnormal limb stretching and
 * competing animation ownership without mutating the rig.
 */
export function invalidTransforms(root) {
  const issues = [];
  if (!root) return issues;
  root.traverse((node) => {
    if (!node.isBone && !node.isObject3D) return;
    const p = node.position;
    if (p && (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))) {
      issues.push({ bone: node.name || '(unnamed)', kind: 'position', value: p.toArray() });
    }
    const q = node.quaternion;
    if (q && (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w))) {
      issues.push({ bone: node.name || '(unnamed)', kind: 'quaternion', value: [q.x, q.y, q.z, q.w] });
    }
    const s = node.scale;
    if (s && (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z) || s.x <= 0 || s.y <= 0 || s.z <= 0)) {
      issues.push({ bone: node.name || '(unnamed)', kind: 'scale', value: s.toArray() });
    }
  });
  return issues;
}

export function limbStretch(bones, restLengths, tolerance = 0.15) {
  const issues = [];
  if (!Array.isArray(bones) || !restLengths) return issues;
  for (let i = 0; i < bones.length; i += 1) {
    const bone = bones[i];
    const rest = restLengths[i];
    if (!bone || !Number.isFinite(rest) || rest <= 0) continue;
    const len = bone.position ? bone.position.length() : 0;
    if (!Number.isFinite(len)) continue;
    const ratio = len / rest;
    if (ratio > 1 + tolerance || ratio < 1 - tolerance) {
      issues.push({ bone: bone.name || `bone-${i}`, rest, current: len, ratio });
    }
  }
  return issues;
}

export function competingOwners(owners) {
  const issues = [];
  const seen = new Map();
  for (const entry of owners || []) {
    if (!entry || !entry.bone) continue;
    const key = entry.bone;
    if (seen.has(key)) {
      issues.push({ bone: key, owners: [seen.get(key), entry.owner] });
    } else {
      seen.set(key, entry.owner);
    }
  }
  return issues;
}

export function diagnoseRig({ root, bones, restLengths, owners } = {}) {
  return {
    invalidTransforms: invalidTransforms(root),
    limbStretch: limbStretch(bones || [], restLengths, 0.15),
    competingOwners: competingOwners(owners || []),
  };
}

export function isRigHealthy(report) {
  return report.invalidTransforms.length === 0
    && report.limbStretch.length === 0
    && report.competingOwners.length === 0;
}