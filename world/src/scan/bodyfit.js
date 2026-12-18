/**
 * Body scans are measurements, not a claim that the raw mesh is auto-rigged.
 * The raw reconstructed mesh stays a scan asset. This module derives editable
 * TGG character proportions from the real segmented silhouette and creates a
 * normal 19-bone character with validated skin weights, so the scanned person
 * has a usable character path without overwriting the capture.
 */
import { addCharacter } from '../character/humanoid.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function bboxOfMask(prepared) {
  const { mask, width, height } = prepared;
  if (!mask?.length || !width || !height) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue;
      count += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!count) return null;
  return { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1, pixels: count };
}

function widestBand(prepared, box, from, to) {
  const { mask, width } = prepared;
  let widest = 0;
  for (let frac = from; frac <= to; frac += 0.02) {
    const y = Math.round(box.minY + frac * box.height);
    let left = width;
    let right = -1;
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    if (right >= left) widest = Math.max(widest, right - left + 1);
  }
  return widest;
}

function dominantSkin(prepared, box) {
  const { pixels, width, height } = prepared;
  if (!pixels || !width || !height) return null;
  const samples = [];
  // Sample the upper chest / neck band, avoiding the background.
  const y0 = Math.round(box.minY + box.height * 0.12);
  const y1 = Math.round(box.minY + box.height * 0.26);
  for (let y = y0; y <= y1; y += 2) {
    for (let x = Math.round(box.minX + box.width * 0.4); x <= Math.round(box.minX + box.width * 0.6); x += 2) {
      if (prepared.mask?.[y * width + x] === 0) continue;
      const p = (y * width + x) * 4;
      if (pixels[p + 3] === 0) continue;
      samples.push([pixels[p], pixels[p + 1], pixels[p + 2]]);
    }
  }
  if (!samples.length) return null;
  samples.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const mid = samples[Math.floor(samples.length / 2)];
  return `#${mid.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

export function bodyParamsFromScan(prepared, { referenceHeight = 0, name = 'Scan Subject' } = {}) {
  const front = prepared?.[0];
  const box = bboxOfMask(front || {});
  if (!box) throw new Error('The body scan has no usable front silhouette.');
  const shoulderPx = widestBand(front, box, 0.16, 0.3);
  const hipPx = widestBand(front, box, 0.42, 0.58);
  const headPx = widestBand(front, box, 0.02, 0.14);
  const shoulderRatio = shoulderPx / box.height;
  const hipRatio = hipPx / box.height;
  const headRatio = headPx / box.height;
  const suppliedHeight = Number(referenceHeight);
  const estimated = !(Number.isFinite(suppliedHeight) && suppliedHeight >= 1.2 && suppliedHeight <= 2.4);
  const height = estimated ? 1.75 : suppliedHeight;
  const skin = dominantSkin(front, box) || '#8d5a3b';
  const coverage = (shoulderRatio + hipRatio) / 2;
  return {
    name,
    height,
    build: clamp(0.28 + coverage * 1.2, 0.2, 0.82),
    shoulders: clamp(0.3 + shoulderRatio * 1.15, 0.25, 0.86),
    hips: clamp(0.3 + hipRatio * 1.15, 0.25, 0.86),
    headSize: clamp(0.35 + headRatio * 2.6, 0.3, 0.72),
    armLength: clamp(0.48 + (shoulderRatio - hipRatio) * 0.8, 0.4, 0.7),
    legLength: clamp(0.46 + (hipRatio - shoulderRatio) * 0.55, 0.4, 0.66),
    skin,
    top: '#253247',
    pants: '#121a25',
    shoes: '#0b1017',
    hair: '#1b1613',
    hairStyle: 'crop',
    measurements: {
      source: 'front-silhouette',
      referenceHeightM: estimated ? null : height,
      heightKnown: !estimated,
      shoulderToHeight: shoulderRatio,
      hipToHeight: hipRatio,
      headToHeight: headRatio,
      pixels: box.pixels,
    },
  };
}

/**
 * Create the editable character only after the raw scan has been saved, so a
 * failed catalog write is visible instead of silently losing the capture path.
 */
export async function createRiggedCharacterFromBodyScan(
  result,
  { referenceHeight = 0, name = 'Scan Subject', rawName = '', saveRaw } = {},
) {
  if (!result?.prepared?.length) throw new Error('Reconstruct a body scan before creating a character.');
  if (typeof saveRaw !== 'function') {
    throw new Error('The raw body scan must be saved to the shared catalog before creating a character.');
  }
  try {
    await saveRaw(result, { name: rawName || `${name} raw`, kind: 'body' });
  } catch (err) {
    throw new Error(
      `Raw body scan could not be saved to the shared catalog: ${err.message || err}. Character creation stopped; export the scan GLB or free storage and retry.`,
    );
  }
  return createCharacterFromBodyScan(result, { referenceHeight, name });
}

/**
 * Create an editable character from the scan's measured silhouette. The raw
 * scan mesh is intentionally not mutated or attached to this character.
 */
export function createCharacterFromBodyScan(result, { referenceHeight = 0, name = 'Scan Subject' } = {}) {
  if (!result?.prepared?.length) throw new Error('Reconstruct a body scan before creating a character.');
  const params = bodyParamsFromScan(result.prepared, { referenceHeight, name });
  const char = addCharacter(params);
  const scanSource = {
    kind: 'body',
    sessionId: result.session?.id || result.scan?.sessionId || null,
    views: result.prepared.length,
    heightKnown: params.measurements.heightKnown,
    referenceHeight: params.measurements.referenceHeightM,
    rawScanTriangles: result.stats?.triangles || 0,
    note: 'Editable TGG character generated from a body scan; the raw scan remains a separate asset.',
  };
  char.group.userData.scanSource = scanSource;
  char.params.scanSource = scanSource;
  char.group.name = params.name;
  char.group.userData.character.params.name = params.name;
  return { char, params, scanSource };
}
