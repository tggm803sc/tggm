/**
 * Adobe .cube LUT import (W3-44). Only 3D LUTs are accepted because the grade
 * pass samples a 3D texture; malformed or oversized files fail before upload.
 */
export const LUT_MAX_SIZE = 64;

export function parseCubeLUT(text) {
  const source = String(text || '');
  if (!source.trim()) return { ok: false, message: 'The LUT file is empty.' };
  let size = 0;
  let title = '';
  let domainMin = [0, 0, 0];
  let domainMax = [1, 1, 1];
  const values = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const [keyword, ...rest] = line.split(/\s+/);
    const upper = keyword.toUpperCase();
    if (upper === 'TITLE') {
      title = line.slice(line.indexOf(keyword) + keyword.length).trim().replace(/^"(.*)"$/, '$1');
      continue;
    }
    if (upper === 'LUT_3D_SIZE') {
      size = Number(rest[0]);
      continue;
    }
    if (upper === 'LUT_1D_SIZE') return { ok: false, message: '1D LUTs are not supported; use a 3D .cube file.' };
    if (upper === 'DOMAIN_MIN') {
      domainMin = rest.slice(0, 3).map(Number);
      continue;
    }
    if (upper === 'DOMAIN_MAX') {
      domainMax = rest.slice(0, 3).map(Number);
      continue;
    }
    if (upper.startsWith('LUT_') || upper === 'DOMAIN_MIN' || upper === 'DOMAIN_MAX') continue;
    const rgb = line.split(/\s+/).map(Number);
    if (rgb.length !== 3 || rgb.some((entry) => !Number.isFinite(entry))) {
      return { ok: false, message: `Invalid LUT row: “${line.slice(0, 40)}”.` };
    }
    values.push(...rgb);
  }
  if (!Number.isInteger(size) || size < 2) return { ok: false, message: 'LUT_3D_SIZE must be an integer of at least 2.' };
  if (size > LUT_MAX_SIZE) return { ok: false, message: `LUT size ${size} exceeds the ${LUT_MAX_SIZE} limit.` };
  const expected = size ** 3 * 3;
  if (values.length !== expected) {
    return { ok: false, message: `LUT has ${values.length / 3} entries; a ${size}³ LUT needs ${size ** 3}.` };
  }
  if (domainMin.some((entry) => !Number.isFinite(entry)) || domainMax.some((entry) => !Number.isFinite(entry))) {
    return { ok: false, message: 'LUT domain values must be numeric.' };
  }
  const span = domainMax.map((entry, index) => entry - domainMin[index]);
  if (span.some((entry) => entry <= 0)) return { ok: false, message: 'LUT DOMAIN_MAX must be greater than DOMAIN_MIN.' };
  const data = new Float32Array(values.length);
  values.forEach((value, index) => {
    const channel = index % 3;
    data[index] = Math.min(1, Math.max(0, (value - domainMin[channel]) / span[channel]));
  });
  return {
    ok: true,
    title: title || 'Imported LUT',
    size,
    data,
    domainMin,
    domainMax,
    message: `Loaded ${title || 'LUT'} · ${size}³.`,
  };
}

export function neutralGrade() {
  return { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1, contrast: 1, temperature: 0 };
}

export function normalizeGrade(grade = {}) {
  const base = neutralGrade();
  const triple = (value, fallback, min, max) =>
    Array.isArray(value) && value.length === 3
      ? value.map((entry, index) => Math.min(max, Math.max(min, Number(entry) || fallback[index])))
      : fallback;
  return {
    lift: triple(grade.lift, base.lift, -1, 1),
    gamma: triple(grade.gamma, base.gamma, 0.1, 4),
    gain: triple(grade.gain, base.gain, 0, 4),
    saturation: Math.min(3, Math.max(0, Number(grade.saturation ?? base.saturation))),
    contrast: Math.min(3, Math.max(0.1, Number(grade.contrast ?? base.contrast))),
    temperature: Math.min(1, Math.max(-1, Number(grade.temperature ?? base.temperature))),
  };
}

export function isNeutralGrade(grade) {
  const value = normalizeGrade(grade);
  return (
    value.lift.every((entry) => entry === 0) &&
    value.gamma.every((entry) => entry === 1) &&
    value.gain.every((entry) => entry === 1) &&
    value.saturation === 1 &&
    value.contrast === 1 &&
    value.temperature === 0
  );
}
