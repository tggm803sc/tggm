/**
 * Facial scan. A local computer-vision pass derives face proportions and
 * colours from a photo; when a Gemini / TGG AI key is configured, the same
 * photo can be analysed by a vision model for a more precise fit.
 */
import * as THREE from 'three';
import { app, commit, setSelection } from '../core/state.js';
import { addCharacter, rebuildCharacter, currentCharacter, anyCharacter } from '../character/humanoid.js';
import { loadImage } from './capture.js';

function skinScore(r, g, b) {
  return r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 12 && r - b > 18;
}

function median(values, fallback = 0) {
  if (!values.length) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function sampleMedianColor(pixels, indices) {
  const r = [];
  const g = [];
  const b = [];
  indices.forEach((idx) => {
    r.push(pixels[idx * 4]);
    g.push(pixels[idx * 4 + 1]);
    b.push(pixels[idx * 4 + 2]);
  });
  const toHex = (v) => Math.round(v).toString(16).padStart(2, '0');
  return `#${toHex(median(r, 180))}${toHex(median(g, 120))}${toHex(median(b, 90))}`;
}

export async function analyzeFace(dataUrl) {
  const image = await loadImage(dataUrl);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  ctx.drawImage(
    image,
    ((image.naturalWidth || image.width) - side) / 2,
    ((image.naturalHeight || image.height) - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  const { data } = ctx.getImageData(0, 0, size, size);
  const skin = [];
  let minX = size;
  let minY = size;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = y * size + x;
      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      if (!skinScore(r, g, b)) continue;
      skin.push(idx);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (skin.length < size * size * 0.02) {
    throw new Error('No face tones found. Use a well-lit, front-facing portrait on a plain background.');
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const faceCx = (minX + maxX) / 2;
  const faceCy = (minY + maxY) / 2;

  // dark features inside the face box
  const dark = [];
  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      const idx = y * size + x;
      const lum = (data[idx * 4] + data[idx * 4 + 1] + data[idx * 4 + 2]) / 3;
      if (lum < 55) dark.push({ idx, x, y, lum });
    }
  }
  const upper = dark.filter((d) => d.y < minY + h * 0.6);
  const leftEye = upper.filter((d) => d.x < faceCx);
  const rightEye = upper.filter((d) => d.x >= faceCx);
  const eyeCxL = leftEye.length ? leftEye.reduce((s, d) => s + d.x, 0) / leftEye.length : minX + w * 0.32;
  const eyeCxR = rightEye.length ? rightEye.reduce((s, d) => s + d.x, 0) / rightEye.length : minX + w * 0.68;
  const eyeCy = upper.length ? upper.reduce((s, d) => s + d.y, 0) / upper.length : minY + h * 0.4;
  const lower = dark.filter((d) => d.y > eyeCy + h * 0.12);
  const mouthCy = lower.length ? lower.reduce((s, d) => s + d.y, 0) / lower.length : minY + h * 0.72;
  const mouthW = lower.length
    ? (Math.max(...lower.map((d) => d.x)) - Math.min(...lower.map((d) => d.x))) / w
    : 0.35;

  // Width profiles to estimate jaw and cheek shape
  const widths = [];
  for (let band = 0; band < 4; band += 1) {
    const y0 = minY + (band / 4) * h;
    const y1 = minY + ((band + 1) / 4) * h;
    let bandMin = size;
    let bandMax = 0;
    for (const idx of skin) {
      const x = idx % size;
      const y = (idx / size) | 0;
      if (y >= y0 && y < y1) {
        if (x < bandMin) bandMin = x;
        if (x > bandMax) bandMax = x;
      }
    }
    widths.push(bandMax > bandMin ? (bandMax - bandMin) / w : 0);
  }
  const cheekWidth = widths[1] || 0.9;
  const jawWidth = widths[3] || 0.7;
  const eyeGap = Math.abs(eyeCxR - eyeCxL) / w;
  const eyeSize = Math.min(1, Math.abs((upper[0]?.y || 0) - (upper[upper.length - 1]?.y || 0)) / Math.max(h * 0.25, 1));
  const noseRatio = THREE.MathUtils.clamp((mouthCy - eyeCy) / Math.max(h * 0.45, 1), 0.3, 1.2);

  const face = {
    headWidth: THREE.MathUtils.clamp(0.25 + (w / h) * 0.55, 0.2, 0.85),
    jaw: THREE.MathUtils.clamp(0.2 + jawWidth * 0.9, 0.15, 0.9),
    cheek: THREE.MathUtils.clamp(0.15 + cheekWidth * 0.7, 0.15, 0.9),
    brow: THREE.MathUtils.clamp(0.25 + eyeSize * 0.5, 0.2, 0.9),
    nose: THREE.MathUtils.clamp(0.2 + noseRatio * 0.55, 0.2, 0.85),
    lips: THREE.MathUtils.clamp(0.2 + mouthW * 1.1, 0.2, 0.9),
    eyeSize: THREE.MathUtils.clamp(0.2 + eyeSize * 0.8, 0.2, 0.9),
    eyeSpacing: THREE.MathUtils.clamp(0.2 + eyeGap * 0.85, 0.15, 0.9),
    chin: THREE.MathUtils.clamp(0.2 + (1 - jawWidth) * 0.9 + 0.2, 0.2, 0.9),
  };
  const skinColor = sampleMedianColor(data, skin.slice(0, Math.min(skin.length, 4000)));
  return {
    face,
    skin: skinColor,
    hair: '#1b1418',
    confidence: Math.min(0.92, 0.45 + skin.length / (size * size)),
    preview: canvas.toDataURL('image/jpeg', 0.85),
    source: 'local-heuristic',
  };
}

export async function analyzeFaceWithAI(dataUrl) {
  const { completeVision, providerReady } = await import('../ai/providers.js');
  if (!providerReady()) return null;
  const prompt = `Analyse this portrait and return only JSON:
{"face":{"headWidth":0-1,"jaw":0-1,"cheek":0-1,"brow":0-1,"nose":0-1,"lips":0-1,"eyeSize":0-1,"eyeSpacing":0-1,"chin":0-1},"skin":"#rrggbb","hair":"#rrggbb","eyes":"#rrggbb","confidence":0-1}
Estimate proportions and colours for a stylised 3D character. Do not describe the person.`;
  try {
    const text = await completeVision(dataUrl, prompt, { json: true });
    const parsed = text?.match(/\{[\s\S]*\}/);
    if (!parsed) return null;
    const data = JSON.parse(parsed[0]);
    return { ...data, source: 'ai-vision', hair: data.hair || '#1b1418', skin: data.skin || '#8d5a3b' };
  } catch (err) {
    console.warn('[TGG] AI face analysis failed', err);
    return null;
  }
}

export async function scanFace(dataUrl, { character, useAI = false } = {}) {
  const local = await analyzeFace(dataUrl);
  let result = local;
  if (useAI) {
    const ai = await analyzeFaceWithAI(dataUrl).catch(() => null);
    if (ai?.face) result = { ...local, ...ai, face: { ...local.face, ...ai.face } };
  }
  const target = character || currentCharacter() || anyCharacter();
  if (!target) {
    return { ok: false, message: 'Create or select a character first, then scan a face onto it.', result };
  }
  const patch = {
    face: result.face,
    skin: result.skin,
    hair: result.hair || target.params.hair,
    eyes: result.eyes || target.params.eyes,
    expression: { ...target.expression, smile: 0.28 },
  };
  const next = rebuildCharacter(target, patch);
  setSelection([next.group]);
  commit('Face scan applied');
  return {
    ok: true,
    message: `Face scan fitted to ${next.params.name} (${Math.round((result.confidence || 0.5) * 100)}% confidence).`,
    result,
    character: next,
  };
}

export function createCharacterFromFace(result, { name = 'Face Scan' } = {}) {
  if (!result?.face) throw new Error('Analyse a face before creating a character.');
  const char = addCharacter({
    name,
    face: result.face,
    skin: result.skin,
    hair: result.hair || '#1b1418',
    eyes: result.eyes || '#2a1d15',
    expression: { smile: 0.28, jaw: 0, pucker: 0, frown: 0, blink: 0 },
  });
  const scanSource = {
    kind: 'face',
    confidence: result.confidence ?? null,
    source: result.source || 'local-heuristic',
    note: 'Editable TGG character generated from a facial scan; the source photo is not embedded in the character mesh.',
  };
  char.group.userData.scanSource = scanSource;
  char.params.scanSource = scanSource;
  setSelection([char.group]);
  return { char, scanSource };
}

export function faceScanFromParams(character, face) {
  if (!character) return null;
  return rebuildCharacter(character, { face });
}

export function scanTargetOptions() {
  return [...app.characters.values()].map((char) => ({ id: char.id, label: char.params.name }));
}
