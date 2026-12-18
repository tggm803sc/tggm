/**
 * IK pole targets (W3-15). A chain stores a world-space pole hint on the
 * character; solving uses the existing two-bone solver so hand/foot placement
 * matches the mocap and posing paths.
 */
import * as THREE from 'three';
import { solveTwoBone } from './rig.js';

export const IK_CHAINS = Object.freeze({
  armL: { label: 'Left arm', upper: 'UpperArmL', lower: 'ForearmL', pole: [0, -1, 0.4] },
  armR: { label: 'Right arm', upper: 'UpperArmR', lower: 'ForearmR', pole: [0, -1, 0.4] },
  legL: { label: 'Left leg', upper: 'ThighL', lower: 'ShinL', pole: [0, 0, 1] },
  legR: { label: 'Right leg', upper: 'ThighR', lower: 'ShinR', pole: [0, 0, 1] },
});

function point(value) {
  if (!Array.isArray(value) || value.length !== 3 || value.some((entry) => !Number.isFinite(Number(entry)))) return null;
  return value.map(Number);
}

export function setPoleTarget(char, chainId, pole) {
  if (!char?.bones || !IK_CHAINS[chainId]) return { ok: false, message: 'Choose an IK chain.' };
  const value = pole == null ? null : point(pole);
  if (pole != null && !value) return { ok: false, message: 'A pole target needs three finite numbers.' };
  char.ikPoles = { ...(char.ikPoles || {}) };
  if (value) char.ikPoles[chainId] = value;
  else delete char.ikPoles[chainId];
  return { ok: true, chain: chainId, pole: value, message: value ? `${IK_CHAINS[chainId].label} pole set.` : `${IK_CHAINS[chainId].label} pole reset.` };
}

export function poleTargetFor(char, chainId) {
  const chain = IK_CHAINS[chainId];
  if (!chain) return null;
  return point(char?.ikPoles?.[chainId]) || [...chain.pole];
}

export function solveIKChain(char, chainId, target, { pole = null } = {}) {
  const chain = IK_CHAINS[chainId];
  if (!chain) return { ok: false, message: 'Choose an IK chain.' };
  if (!char?.bones?.[chain.upper] || !char.bones?.[chain.lower]) {
    return { ok: false, message: `${chain.label} is missing from this rig.` };
  }
  const targetPoint = point(target);
  if (!targetPoint) return { ok: false, message: 'The IK target needs three finite numbers.' };
  const polePoint = point(pole) || poleTargetFor(char, chainId);
  solveTwoBone(char, chain.upper, chain.lower, new THREE.Vector3().fromArray(targetPoint), new THREE.Vector3().fromArray(polePoint));
  return {
    ok: true,
    chain: chainId,
    target: targetPoint,
    pole: polePoint,
    message: `${chain.label} solved.`,
  };
}
