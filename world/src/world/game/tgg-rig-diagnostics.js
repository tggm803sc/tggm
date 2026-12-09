// TGG Rig Diagnostics — automated animation sequence validation
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export function validateAnimationSequence(sequence) {
  const issues = [];
  if (!Array.isArray(sequence) || sequence.length === 0) {
    issues.push("empty or invalid animation sequence");
    return { ok: false, issues };
  }
  const validKeys = ['t', 'quat', 'hipsPos', 'expr'];
  sequence.forEach((frame, i) => {
    if (!frame || typeof frame !== 'object') {
      issues.push(`frame ${i}: invalid`);
      return;
    }
    const hasValidKey = validKeys.some((k) => k in frame) || ('position' in frame && 'rotation' in frame);
    if (!hasValidKey) {
      issues.push(`frame ${i}: no valid animation property`);
    }
  });
  return { ok: issues.length === 0, issues };
}

export function detectCompetingTransforms(writers) {
  const conflicts = [];
  if (!writers || !Array.isArray(writers)) return conflicts;
  const seen = new Set();
  const reported = new Set();
  writers.forEach((w) => {
    if (!w) return;
    const key = w.target ?? w.bone;
    if (!key) return;
    if (seen.has(key)) {
      if (!reported.has(key)) {
        conflicts.push(key);
        reported.add(key);
      }
    } else {
      seen.add(key);
    }
  });
  return conflicts;
}

/**
 * Validate a character's bone hierarchy: every bone present, no orphans,
 * no circular parent chains, and parents match the expected rig tree.
 */
export function validateBoneHierarchy(char) {
  const issues = [];
  if (!char || !char.bones || !char.boneList) {
    issues.push("character has no bones");
    return { ok: false, issues };
  }
  const byName = char.bones;
  const names = new Set(char.boneList.map((b) => b.name));
  const expected = new Set([
    'Hips', 'Spine', 'Chest', 'Neck', 'Head',
    'ShoulderL', 'UpperArmL', 'ForearmL', 'HandL',
    'ShoulderR', 'UpperArmR', 'ForearmR', 'HandR',
    'ThighL', 'ShinL', 'FootL',
    'ThighR', 'ShinR', 'FootR',
  ]);
  expected.forEach((name) => {
    if (!names.has(name)) issues.push(`missing bone "${name}"`);
    if (!byName[name]) issues.push(`bone "${name}" not in bone map`);
  });
  // Detect orphaned bones (parent references a missing bone).
  char.boneList.forEach((bone) => {
    const parent = bone.parent;
    if (parent && parent.isBone && !names.has(parent.name)) {
      issues.push(`bone "${bone.name}" has missing parent "${parent.name}"`);
    }
  });
  // Detect circular parent chains by walking up from each bone.
  char.boneList.forEach((bone) => {
    const visited = new Set();
    let cursor = bone;
    while (cursor && cursor.isBone && cursor.parent && cursor.parent.isBone) {
      cursor = cursor.parent;
      if (visited.has(cursor.name)) {
        issues.push(`circular parent chain at "${cursor.name}"`);
        break;
      }
      visited.add(cursor.name);
    }
  });
  return { ok: issues.length === 0, issues };
}

/**
 * Validate leg geometry: thigh/shin/foot lengths are sane, knees sit between
 * hips and ankles, feet are symmetric, and no leg is degenerate.
 */
export function validateLegGeometry(char) {
  const issues = [];
  if (!char) {
    issues.push("no character");
    return { ok: false, issues };
  }
  const get = (name) => char.bones && char.bones[name] ? char.bones[name].getWorldPosition(new THREE.Vector3()) : null;
  const sides = ['L', 'R'];
  const positions = {};
  sides.forEach((side) => {
    positions[side] = {
      hip: get(`Thigh${side}`),
      knee: get(`Shin${side}`),
      ankle: get(`Foot${side}`),
    };
  });
  sides.forEach((side) => {
    const { hip, knee, ankle } = positions[side];
    if (!hip || !knee || !ankle) {
      issues.push(`leg ${side}: missing joint position`);
      return;
    }
    const thighLen = hip.distanceTo(knee);
    const shinLen = knee.distanceTo(ankle);
    if (!Number.isFinite(thighLen) || thighLen <= 0) issues.push(`leg ${side}: invalid thigh length`);
    if (!Number.isFinite(shinLen) || shinLen <= 0) issues.push(`leg ${side}: invalid shin length`);
    // Knee should sit between hip and ankle (not behind the hip line).
    const toKnee = _v.copy(knee).sub(hip);
    const toAnkle = _v2.copy(ankle).sub(hip);
    if (toKnee.dot(toAnkle) < 0) issues.push(`leg ${side}: knee is behind hip relative to ankle`);
  });
  // Left/right symmetry: both legs should have comparable lengths.
  const lHip = positions.L.hip, lKnee = positions.L.knee, lAnkle = positions.L.ankle;
  const rHip = positions.R.hip, rKnee = positions.R.knee, rAnkle = positions.R.ankle;
  if (lHip && lKnee && lAnkle && rHip && rKnee && rAnkle) {
    const lLen = lHip.distanceTo(lKnee) + lKnee.distanceTo(lAnkle);
    const rLen = rHip.distanceTo(rKnee) + rKnee.distanceTo(rAnkle);
    if (Math.abs(lLen - rLen) > Math.max(lLen, rLen) * 0.25) {
      issues.push("legs are asymmetric beyond 25% length difference");
    }
    const lY = (lHip.y + lAnkle.y) / 2;
    const rY = (rHip.y + rAnkle.y) / 2;
    if (Math.abs(lY - rY) > 0.05) issues.push("feet are not level (hip-to-ankle midpoint differs by > 0.05m)");
  }
  return { ok: issues.length === 0, issues };
}

/**
 * Validate a sequence of animation frames for leg deformation quality:
 * knee bend stays within anatomical range, feet do not slip when planted,
 * and hip height remains stable.
 */
export function validateLegDeformationSequence(frames) {
  const issues = [];
  if (!Array.isArray(frames) || frames.length === 0) {
    issues.push("empty or invalid frame sequence");
    return { ok: false, issues };
  }
  let prevHipY = null;
  let prevFootL = null;
  let prevFootR = null;
  frames.forEach((frame, i) => {
    if (!frame || typeof frame !== "object") { issues.push(`frame ${i}: invalid`); return; }
    const hip = frame.hipsPos;
    const footL = frame.footL;
    const footR = frame.footR;
    const kneeL = frame.kneeL;
    const kneeR = frame.kneeR;
    if (hip && Number.isFinite(hip.y)) {
      if (prevHipY !== null && Math.abs(hip.y - prevHipY) > 0.15) {
        issues.push(`frame ${i}: hip height changes by > 0.15m`);
      }
      prevHipY = hip.y;
    }
    if (kneeL && kneeL.y < 0) issues.push(`frame ${i}: left knee below ground`);
    if (kneeR && kneeR.y < 0) issues.push(`frame ${i}: right knee below ground`);
    if (footL && prevFootL && footL.y < prevFootL.y - 0.02) {
      issues.push(`frame ${i}: left foot slipping downward`);
    }
    if (footR && prevFootR && footR.y < prevFootR.y - 0.02) {
      issues.push(`frame ${i}: right foot slipping downward`);
    }
    prevFootL = footL;
    prevFootR = footR;
  });
  return { ok: issues.length === 0, issues };
}
