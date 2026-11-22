/**
 * Portable pose documents.
 *
 * A pose stores bone rotations, bone offsets and the facial expression, so it
 * can be saved to the shared library and reapplied to any character with a
 * compatible rig. Unknown bones and expression channels are ignored on apply
 * and reported instead of failing the whole pose.
 */
import { POSE_FORMAT, POSE_VERSION } from '../core/contracts.js';

export function createPoseDocument(char, { name } = {}) {
  if (!char?.capturePose) return { ok: false, message: 'Select a character first.' };
  const pose = char.capturePose();
  const expression = {};
  Object.entries(char.expression || {}).forEach(([key, value]) => {
    if (Number.isFinite(value)) expression[key] = value;
  });
  return {
    ok: true,
    document: {
      format: POSE_FORMAT,
      version: POSE_VERSION,
      name: name || `${char.params?.name || 'Character'} pose`,
      quat: pose.quat,
      pos: pose.pos,
      expression,
    },
  };
}

export function validatePoseDocument(document) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return { ok: false, errors: ['The pose payload is missing.'] };
  }
  const errors = [];
  if (document.format !== POSE_FORMAT) errors.push('This is not a TGG pose document.');
  const version = Number(document.version ?? POSE_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported pose version “${document.version}”.`);
  } else if (version > POSE_VERSION) {
    errors.push(`This pose uses version ${version}; this studio supports version ${POSE_VERSION}.`);
  }
  if (typeof document.name !== 'string' || !document.name.trim()) errors.push('Pose needs a name.');
  const quat = document.quat;
  if (!quat || typeof quat !== 'object' || Array.isArray(quat)) {
    errors.push('Pose needs quaternions keyed by bone.');
  } else {
    const bones = Object.keys(quat);
    if (!bones.length) errors.push('Pose has no bones.');
    bones.forEach((bone) => {
      const value = quat[bone];
      if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) {
        errors.push(`Pose bone “${bone}” is not a quaternion.`);
      }
    });
  }
  if (document.pos != null) {
    if (typeof document.pos !== 'object' || Array.isArray(document.pos)) {
      errors.push('Pose positions must be keyed by bone.');
    } else {
      Object.entries(document.pos).forEach(([bone, value]) => {
        if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
          errors.push(`Pose position for “${bone}” is not a vector.`);
        }
      });
    }
  }
  if (document.expression != null) {
    if (typeof document.expression !== 'object' || Array.isArray(document.expression)) {
      errors.push('Pose expression must be an object.');
    } else {
      Object.entries(document.expression).forEach(([key, value]) => {
        if (!Number.isFinite(value)) errors.push(`Pose expression “${key}” is not a number.`);
      });
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Apply a saved pose to a live character; the rig keeps its own rest pose. */
export function applyPoseDocument(char, document) {
  if (!char?.applyPose) return { ok: false, message: 'Select a character to apply the pose to.' };
  const check = validatePoseDocument(document);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  char.applyPose({ quat: document.quat, pos: document.pos || {} });
  const expression = Object.entries(document.expression || {});
  if (expression.length) char.setExpression(document.expression);
  const bones = Object.keys(document.quat);
  const applied = bones.filter((bone) => char.bones[bone]).length;
  const skipped = bones.length - applied;
  const parts = [`${applied} bone${applied === 1 ? '' : 's'}`];
  if (expression.length) parts.push(`${expression.length} expression channel${expression.length === 1 ? '' : 's'}`);
  if (skipped) parts.push(`${skipped} unknown bone${skipped === 1 ? '' : 's'} skipped`);
  return {
    ok: true,
    applied,
    skipped,
    message: `Applied “${document.name}” — ${parts.join(' · ')}.`,
  };
}
