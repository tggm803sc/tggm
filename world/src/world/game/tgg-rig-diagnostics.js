// TGG Rig Diagnostics — automated animation sequence validation
export function validateAnimationSequence(sequence) {
  const issues = [];
  if (!Array.isArray(sequence) || sequence.length === 0) {
    issues.push("empty or invalid sequence");
    return { ok: false, issues };
  }
  let prev = null;
  sequence.forEach((frame, i) => {
    if (!frame || typeof frame !== "object") { issues.push(`frame ${i}: invalid`); return; }
    if (frame.position && prev && prev.position) {
      const dx = frame.position.x - prev.position.x;
      const dz = frame.position.z - prev.position.z;
      if (Math.hypot(dx, dz) > 5) issues.push(`frame ${i}: excessive displacement`);
    }
    if (frame.rotation && (Math.abs(frame.rotation.x) > Math.PI * 2 || Math.abs(frame.rotation.y) > Math.PI * 2)) {
      issues.push(`frame ${i}: rotation out of range`);
    }
    prev = frame;
  });
  return { ok: issues.length === 0, issues };
}

export function detectCompetingTransforms(writers) {
  if (!Array.isArray(writers)) return [];
  const seen = new Set();
  const conflicts = [];
  writers.forEach((w) => {
    if (!w || !w.target) return;
    if (seen.has(w.target)) conflicts.push(w.target);
    seen.add(w.target);
  });
  return conflicts;
}
