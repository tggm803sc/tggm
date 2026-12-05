/**
 * TGG 3D World Builder — glTF/GLB inspection.
 *
 * The builder exports a GLB and then has to prove the file it wrote is a GLB:
 * right magic, version 2, a JSON chunk it can parse, and a declared length that
 * matches the bytes on disk. That check must not depend on a loader, because a
 * loader that half-parses a broken file is exactly the failure this is here to
 * catch. It also runs in Node tests, where there is no WebGL and no document.
 *
 * Everything is written to return a report. Malformed input produces
 * `{ ok: false, errors: [...] }`; nothing here throws.
 */

export const GLB_MAGIC = 0x46546c67; // 'glTF', little-endian
export const GLB_CHUNK_JSON = 0x4e4f534a; // 'JSON'
export const GLB_CHUNK_BIN = 0x004e4942; // 'BIN\0'
export const GLB_VERSION = 2;

const hex = (value) => `0x${(value >>> 0).toString(16).padStart(8, '0')}`;

const emptyCounts = () => ({
  nodes: 0,
  meshes: 0,
  materials: 0,
  accessors: 0,
  skins: 0,
  animations: 0,
});

/** Counts the parts a round-trip check cares about. Missing arrays count 0. */
export function gltfCounts(json) {
  const counts = emptyCounts();
  if (!json || typeof json !== 'object') return counts;
  Object.keys(counts).forEach((key) => {
    const value = json[key];
    counts[key] = Array.isArray(value) ? value.length : 0;
  });
  return counts;
}

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function decodeJsonChunk(bytes, start, end) {
  // The JSON chunk is padded with spaces (0x20) to a four-byte boundary, and
  // some writers use NULs. Both are legal; neither is part of the document.
  let text = new TextDecoder('utf-8').decode(bytes.subarray(start, end));
  text = text.replace(/[\u0000\s]+$/, '');
  return JSON.parse(text);
}

/**
 * Validate a binary GLB. Returns the parsed JSON document when it is sound, so
 * a caller can go straight on to compare hierarchy and materials.
 */
export function checkGlb(input) {
  const errors = [];
  const bytes = toBytes(input);
  const report = {
    ok: false,
    errors,
    magic: null,
    version: null,
    declaredLength: null,
    actualLength: bytes ? bytes.byteLength : 0,
    json: null,
    chunks: [],
    counts: emptyCounts(),
  };
  if (!bytes) {
    errors.push('expected an ArrayBuffer, Uint8Array or DataView');
    return report;
  }
  if (bytes.byteLength < 12) {
    errors.push(`too short for a GLB header: ${bytes.byteLength} bytes`);
    return report;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  report.magic = view.getUint32(0, true);
  report.version = view.getUint32(4, true);
  report.declaredLength = view.getUint32(8, true);

  if (report.magic !== GLB_MAGIC) errors.push(`bad magic ${hex(report.magic)}: not a GLB`);
  if (report.version !== GLB_VERSION) errors.push(`unsupported GLB version ${report.version}, expected ${GLB_VERSION}`);
  if (report.declaredLength !== bytes.byteLength) {
    errors.push(`header declares ${report.declaredLength} bytes, buffer is ${bytes.byteLength}`);
  }

  let jsonStart = -1;
  let jsonEnd = -1;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    if (end > bytes.byteLength) {
      errors.push(`chunk ${report.chunks.length} (${hex(type)}) overruns the buffer`);
      break;
    }
    report.chunks.push({ index: report.chunks.length, type: hex(type), length });
    if (report.chunks.length === 1 && type !== GLB_CHUNK_JSON) {
      errors.push('first chunk must be the JSON chunk');
    }
    if (type === GLB_CHUNK_JSON && jsonStart < 0) {
      jsonStart = start;
      jsonEnd = end;
    }
    if (type !== GLB_CHUNK_JSON && type !== GLB_CHUNK_BIN) {
      // Unknown chunk types are legal glTF, but the builder only writes these
      // two; surfacing it stops a silent format drift.
      errors.push(`unexpected chunk type ${hex(type)}`);
    }
    offset = end;
  }

  if (jsonStart < 0) {
    errors.push('no JSON chunk');
    return report;
  }
  try {
    report.json = decodeJsonChunk(bytes, jsonStart, jsonEnd);
    report.counts = gltfCounts(report.json);
  } catch (error) {
    errors.push(`JSON chunk is not parseable: ${error.message}`);
    return report;
  }
  if (!report.json?.asset?.version) errors.push('glTF JSON has no asset.version');

  report.ok = errors.length === 0;
  return report;
}

/** Same contract for a `.gltf` file, which is JSON only. */
export function checkGltfJson(input) {
  const errors = [];
  const report = { ok: false, errors, json: null, counts: emptyCounts() };
  let json = null;
  if (typeof input === 'string') {
    try {
      json = JSON.parse(input);
    } catch (error) {
      errors.push(`not valid JSON: ${error.message}`);
      return report;
    }
  } else if (input && typeof input === 'object') {
    json = input;
  } else {
    errors.push('expected a JSON string or a parsed glTF object');
    return report;
  }
  report.json = json;
  report.counts = gltfCounts(json);
  if (!json?.asset?.version) errors.push('glTF JSON has no asset.version');
  if (report.counts.nodes === 0) errors.push('glTF JSON has no nodes');
  report.ok = errors.length === 0;
  return report;
}

/**
 * Round-trip comparison: what the builder exported versus what it read back.
 * Counts and node/material names are the parts a scale or transform mistake
 * shows up in first; identical bytes are not required, because a legal exporter
 * is allowed to reorder.
 */
export function compareGltf(a, b) {
  const differences = [];
  const left = typeof a === 'string' ? JSON.parse(a) : a;
  const right = typeof b === 'string' ? JSON.parse(b) : b;
  if (!left || !right) return { ok: false, differences: ['one side is not a glTF document'] };

  const leftCounts = gltfCounts(left);
  const rightCounts = gltfCounts(right);
  Object.keys(leftCounts).forEach((key) => {
    if (leftCounts[key] !== rightCounts[key]) {
      differences.push(`${key}: exported ${leftCounts[key]}, reopened ${rightCounts[key]}`);
    }
  });

  const names = (json, key) => (Array.isArray(json?.[key]) ? json[key].map((entry) => entry?.name || '') : []);
  ['nodes', 'meshes', 'materials'].forEach((key) => {
    const before = names(left, key);
    const after = names(right, key);
    const limit = Math.min(before.length, after.length);
    for (let index = 0; index < limit; index += 1) {
      if (before[index] !== after[index]) {
        differences.push(`${key}[${index}]: exported "${before[index]}", reopened "${after[index]}"`);
      }
    }
  });

  return { ok: differences.length === 0, differences };
}
