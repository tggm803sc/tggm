export const CLIP_CATALOG = Object.freeze([
  { id: 'idle', label: 'Idle', duration: 4, loop: true },
  { id: 'walk', label: 'Walk', duration: 1.1, loop: true },
  { id: 'run', label: 'Run', duration: 0.72, loop: true },
  { id: 'wave', label: 'Wave', duration: 2.4, loop: true },
  { id: 'dance', label: 'Dance', duration: 3.2, loop: true },
  { id: 'cheer', label: 'Cheer', duration: 2, loop: true },
  { id: 'jump', label: 'Jump', duration: 1.3, loop: false },
  { id: 'stretch', label: 'Stretch', duration: 3, loop: true },
]);
export const RETARGET_PROFILES = Object.freeze([
  { id: 'tgg', label: 'TGG Humanoid', source: 'Native' },
  { id: 'mixamo', label: 'Mixamo', source: 'External rig mapping' },
  { id: 'unreal', label: 'Unreal Mannequin', source: 'Engine interchange' },
  { id: 'blender', label: 'Blender Rigify', source: 'DCC interchange' },
]);
export const REVIEW_GATES = Object.freeze([
  { id: 'identity', label: 'Character identity and canonical rig preserved' },
  { id: 'timing', label: 'Timing, spacing and readable silhouette reviewed' },
  { id: 'contacts', label: 'Foot, hand and prop contacts checked' },
  { id: 'continuity', label: 'Wardrobe, props, scene and story continuity checked' },
  { id: 'retarget', label: 'Target skeleton and retarget mapping validated' },
  { id: 'runtime', label: 'Target runtime playback evidence attached' },
  { id: 'performance', label: 'PC and Android performance profile checked' },
  { id: 'provenance', label: 'Source version, license and export provenance recorded' },
]);
export function createShot(input, idFactory = () => 'shot-' + Date.now().toString(36)) {
  const name = String(input?.name || '').trim();
  const character = String(input?.character || '').trim();
  if (!name || !character) throw new TypeError('Shot name and character are required.');
  return {
    id: idFactory(), name: name.slice(0, 90), character: character.slice(0, 60),
    performance: String(input.performance || 'Cinematic'),
    priority: ['Normal', 'High', 'Critical'].includes(input.priority) ? input.priority : 'Normal',
    status: 'In progress',
    gates: Object.fromEntries(REVIEW_GATES.map((gate) => [gate.id, false])),
    approvedAt: null,
  };
}
export function validateShot(shot) {
  const issues = [];
  if (!shot || typeof shot !== 'object') return { ok: false, issues: ['Shot record is missing.'] };
  if (!String(shot.name || '').trim()) issues.push('Shot name is required.');
  if (!String(shot.character || '').trim()) issues.push('Character / performer is required.');
  if (!shot.gates || typeof shot.gates !== 'object') issues.push('Review gate record is missing.');
  else for (const gate of REVIEW_GATES) if (shot.gates[gate.id] !== true) issues.push('Review gate incomplete: ' + gate.label);
  const requiredEvidence = ['reviewCapture', 'runtimeBuild', 'performanceReport', 'sourceCommit'];
  for (const key of requiredEvidence) {
    if (!String(shot.evidence?.[key] || '').trim()) issues.push('Required evidence missing: ' + key);
  }
  return { ok: issues.length === 0, issues };
}
export function approveShot(shot, now = new Date().toISOString()) {
  const result = validateShot(shot);
  if (!result.ok) return { ok: false, issues: result.issues, shot };
  return { ok: true, shot: { ...shot, status: 'Approved', approvedAt: now } };
}
export function summarizeProduction(shots) {
  const list = Array.isArray(shots) ? shots : [];
  const approved = list.filter((shot) => shot.status === 'Approved').length;
  return {
    total: list.length, active: list.filter((shot) => shot.status !== 'Approved').length,
    needsReview: list.filter((shot) => shot.status === 'In review' || shot.status === 'Needs fixes').length,
    approved, readiness: list.length ? Math.round((approved / list.length) * 100) : 0,
  };
}
export function validateClipMetadata(clip) {
  const issues = [];
  if (!clip || typeof clip !== 'object') return { ok: false, issues: ['Clip metadata is missing.'] };
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(clip.id || ''))) issues.push('Clip ID must be a stable lowercase slug.');
  if (!String(clip.label || '').trim()) issues.push('Clip label is required.');
  if (!Number.isFinite(Number(clip.duration)) || Number(clip.duration) <= 0) issues.push('Clip duration must be greater than zero.');
  if (typeof clip.loop !== 'boolean') issues.push('Loop behavior must be explicitly declared.');
  return { ok: issues.length === 0, issues };
}
