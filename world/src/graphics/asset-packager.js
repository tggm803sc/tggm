// Review-only envelope for the existing Graphics Studio -> World handoff.
import { deserialisePackage, fromBase64, HANDOFF_FORMAT, pngSize, serialisePackage, sha256Hex, toBase64, validatePackage } from './handoff.js';

export const ASSET_REVIEW_FORMAT = 'tgg.asset.review-pack.v1';
export const MAX_REVIEW_BYTES = 64 * 1024 * 1024;
export const ASSET_REVIEW_CATEGORIES = Object.freeze(['vehicle', 'street', 'building', 'terrain', 'character', 'prop']);
const MAX_PREVIEW_BYTES = 768 * 1024;
const encoder = new TextEncoder();
const DIGEST = /^[0-9a-f]{64}$/;
const SAFE_ASSET_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;
const SAFE_VERSION = /^\d{1,12}\.\d{1,12}\.(?:\d{1,12}|[0-9a-f]{12})$/;

function provenanceFields(input) {
  if (!input || !ASSET_REVIEW_CATEGORIES.includes(input.category)) throw new Error('Choose a supported asset category.');
  const result = { category: input.category };
  for (const field of ['creator', 'source', 'license', 'notes']) {
    const value = typeof input[field] === 'string' ? input[field].trim() : '';
    if (field !== 'notes' && !value) throw new Error('Enter the ' + field + ' before packaging.');
    if (value.length > (field === 'notes' ? 600 : 240)) throw new Error('Provenance field is too long: ' + field + '.');
    result[field] = value;
  }
  return result;
}

function checkedPreview(input) {
  if (!(input instanceof Uint8Array) || input.length > MAX_PREVIEW_BYTES) throw new Error('Thumbnail must be a PNG below 768 KiB.');
  const dimensions = pngSize(input);
  if (!dimensions || input[4] !== 13 || input[5] !== 10 || input[6] !== 26 || input[7] !== 10
    || input[8] || input[9] || input[10] || input[11] !== 13
    || String.fromCharCode(...input.subarray(12, 16)) !== 'IHDR'
    || !dimensions.width || !dimensions.height || dimensions.width > 640 || dimensions.height > 640) {
    throw new Error('Thumbnail must be a PNG with valid dimensions no larger than 640×640.');
  }
  return dimensions;
}

async function checkedHandoff(handoffText) {
  if (typeof handoffText !== 'string' || !handoffText || handoffText.length > MAX_REVIEW_BYTES) throw new Error('Missing or oversized World handoff.');
  const parsed = deserialisePackage(handoffText);
  if (!parsed.ok) throw new Error(parsed.errors?.[0]?.message || 'Invalid World handoff.');
  const m = parsed.manifest;
  if (m.format !== HANDOFF_FORMAT || !SAFE_ASSET_ID.test(m.assetId ?? '') || !SAFE_VERSION.test(m.version ?? '')) {
    throw new Error('World handoff lacks a supported asset ID or version.');
  }
  if (!Array.isArray(m.files) || m.files.length > 128 || parsed.files.length !== m.files.length) {
    throw new Error('World handoff has a missing or inconsistent file inventory.');
  }
  const expected = new Map(m.files.map(file => [file.path, file]));
  const seen = new Set();
  for (const file of parsed.files) {
    const entry = expected.get(file.path);
    if (!entry || seen.has(file.path) || typeof file.path !== 'string'
      || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(file.path)
      || file.path.split('/').some(part => !part || part === '.' || part === '..')
      || file.sha256 !== entry.sha256 || file.bytes !== entry.bytes || file.buffer.byteLength !== entry.bytes) {
      throw new Error('World handoff has an unsafe or inconsistent file entry.');
    }
    seen.add(file.path);
  }
  const validation = await validatePackage(parsed);
  if (!validation.ok) throw new Error(validation.errors[0]?.message || 'World handoff failed validation.');
  return { manifest: m, checks: validation.checks };
}

function withWarnings(manifest) {
  const list = ['Declared source and license are not verified ownership. Review reuse rights before importing.',
    'File checks do not approve scene placement, collision setup, or real-device performance.'];
  if (manifest.lod?.android?.length === 1) list.push('Only one Android LOD is provided. No distance-based simplification is certified.');
  return list;
}

export async function createAssetReviewPack({ handoff, preview, provenance } = {}) {
  if (!handoff?.ok) throw new Error('Build and validate a World handoff first.');
  const declared = provenanceFields(provenance);
  const dimensions = checkedPreview(preview);
  const handoffText = serialisePackage(handoff);
  const { manifest, checks } = await checkedHandoff(handoffText);
  const body = {
    format: ASSET_REVIEW_FORMAT,
    provenance: declared,
    handoff: { text: handoffText, sha256: await sha256Hex(encoder.encode(handoffText)) },
    preview: { mime: 'image/png', ...dimensions, bytes: preview.length, sha256: await sha256Hex(preview), base64: toBase64(preview) },
  };
  const content = JSON.stringify(body);
  const text = JSON.stringify({ body, sha256: await sha256Hex(encoder.encode(content)) });
  if (encoder.encode(text).length > MAX_REVIEW_BYTES) throw new Error('The review pack exceeds 64 MiB.');
  return { text, manifest, checks, warnings: withWarnings(manifest) };
}

export async function inspectAssetReviewPack(text) {
  if (typeof text !== 'string' || !text || text.length > MAX_REVIEW_BYTES) throw new Error('Review pack is missing or exceeds 64 MiB.');
  const { body, sha256 } = JSON.parse(text);
  if (body?.format !== ASSET_REVIEW_FORMAT || !DIGEST.test(sha256 ?? '')) throw new Error('Unsupported Asset Packager format.');
  const raw = encoder.encode(JSON.stringify(body));
  if (raw.length > MAX_REVIEW_BYTES || await sha256Hex(raw) !== sha256) throw new Error('Review pack checksum failed.');
  const declared = provenanceFields(body.provenance);
  const handoffText = body.handoff?.text;
  if (typeof handoffText !== 'string' || !DIGEST.test(body.handoff.sha256 ?? '')
    || await sha256Hex(encoder.encode(handoffText)) !== body.handoff.sha256) throw new Error('World handoff checksum failed.');
  const image = body.preview;
  if (image?.mime !== 'image/png' || typeof image.base64 !== 'string' || image.base64.length > Math.ceil(MAX_PREVIEW_BYTES / 3) * 4
    || !DIGEST.test(image.sha256 ?? '')) throw new Error('Missing or invalid thumbnail.');
  const preview = fromBase64(image.base64);
  const dimensions = checkedPreview(preview);
  if (preview.length !== image.bytes || dimensions.width !== image.width || dimensions.height !== image.height
    || await sha256Hex(preview) !== image.sha256) throw new Error('Thumbnail checksum or dimensions failed.');
  const { manifest, checks } = await checkedHandoff(handoffText);
  return { state: 'verified-for-review', handoffText, preview, provenance: declared, manifest, checks, warnings: withWarnings(manifest) };
}
