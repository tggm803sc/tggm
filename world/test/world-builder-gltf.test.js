import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLB_CHUNK_BIN,
  GLB_CHUNK_JSON,
  GLB_MAGIC,
  checkGlb,
  checkGltfJson,
  compareGltf,
  gltfCounts,
} from '../src/world/builder/gltf.js';

const encoder = new TextEncoder();

/** Build a GLB exactly the way an exporter would: JSON chunk padded with 0x20. */
function buildGlb(json, bin = null) {
  let jsonBytes = encoder.encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  if (jsonPad) {
    const padded = new Uint8Array(jsonBytes.length + jsonPad);
    padded.set(jsonBytes);
    padded.fill(0x20, jsonBytes.length);
    jsonBytes = padded;
  }
  let binBytes = null;
  if (bin) {
    binBytes = Uint8Array.from(bin);
    const binPad = (4 - (binBytes.length % 4)) % 4;
    if (binPad) {
      const padded = new Uint8Array(binBytes.length + binPad);
      padded.set(binBytes);
      binBytes = padded;
    }
  }
  const total = 12 + 8 + jsonBytes.length + (binBytes ? 8 + binBytes.length : 0);
  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, GLB_CHUNK_JSON, true);
  bytes.set(jsonBytes, 20);
  if (binBytes) {
    const offset = 20 + jsonBytes.length;
    view.setUint32(offset, binBytes.length, true);
    view.setUint32(offset + 4, GLB_CHUNK_BIN, true);
    bytes.set(binBytes, offset + 8);
  }
  return buffer;
}

const DOC = {
  asset: { version: '2.0', generator: 'TGG 3D World Builder' },
  nodes: [{ name: 'root' }, { name: 'crate' }],
  meshes: [{ name: 'crate-mesh' }],
  materials: [{ name: 'concrete' }],
  accessors: [{}, {}],
  skins: [],
  animations: [],
};

test('a well-formed GLB is accepted and reports its parts', () => {
  const report = checkGlb(buildGlb(DOC, [1, 2, 3, 4]));
  assert.equal(report.ok, true, report.errors.join(', '));
  assert.deepEqual(report.counts, { nodes: 2, meshes: 1, materials: 1, accessors: 2, skins: 0, animations: 0 });
  assert.equal(report.json.asset.generator, 'TGG 3D World Builder');
  assert.equal(report.chunks.length, 2);
  assert.equal(report.chunks[0].type, '0x4e4f534a');
  assert.equal(report.chunks[1].type, '0x004e4942');
});

test('a JSON-only GLB is legal too', () => {
  const report = checkGlb(buildGlb(DOC));
  assert.equal(report.ok, true, report.errors.join(', '));
  assert.equal(report.chunks.length, 1);
});

test('truncated, mis-magicked and wrong-version buffers are refused with a reason', () => {
  const full = buildGlb(DOC, [9, 9, 9, 9]);

  const headerOnly = checkGlb(full.slice(0, 8));
  assert.equal(headerOnly.ok, false);
  assert.ok(headerOnly.errors.some((error) => /too short/.test(error)), headerOnly.errors.join(', '));

  const noJson = checkGlb(full.slice(0, 20));
  assert.equal(noJson.ok, false);
  assert.ok(noJson.errors.some((error) => /no JSON chunk/.test(error)), noJson.errors.join(', '));

  const wrongMagic = new Uint8Array(full.slice(0));
  new DataView(wrongMagic.buffer).setUint32(0, 0x12345678, true);
  const magicReport = checkGlb(wrongMagic);
  assert.equal(magicReport.ok, false);
  assert.ok(magicReport.errors.some((error) => /magic/.test(error)));

  const wrongVersion = new Uint8Array(full.slice(0));
  new DataView(wrongVersion.buffer).setUint32(4, 1, true);
  const versionReport = checkGlb(wrongVersion);
  assert.equal(versionReport.ok, false);
  assert.ok(versionReport.errors.some((error) => /version/.test(error)));
});

test('a declared length that disagrees with the bytes is a failure', () => {
  const buffer = buildGlb(DOC);
  new DataView(buffer).setUint32(8, 9999, true);
  const report = checkGlb(buffer);
  assert.equal(report.ok, false);
  assert.equal(report.declaredLength, 9999);
  assert.equal(report.actualLength, buffer.byteLength);
  assert.ok(report.errors.some((error) => /declares 9999 bytes/.test(error)));
});

test('a JSON chunk that is not JSON is reported, not thrown', () => {
  const buffer = buildGlb(DOC);
  const bytes = new Uint8Array(buffer);
  // Overwrite the JSON body with braces that cannot parse.
  const start = 20;
  const length = new DataView(buffer).getUint32(12, true);
  bytes.fill(0x7b, start, start + length); // '{'
  const report = checkGlb(buffer);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => /not parseable/.test(error)));
});

test('an unknown chunk type is surfaced instead of ignored', () => {
  const jsonBytes = (() => {
    let body = encoder.encode(JSON.stringify(DOC));
    const pad = (4 - (body.length % 4)) % 4;
    if (pad) {
      const padded = new Uint8Array(body.length + pad);
      padded.set(body);
      padded.fill(0x20, body.length);
      body = padded;
    }
    return body;
  })();
  const total = 12 + 8 + jsonBytes.length + 8; // plus one empty unknown chunk
  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, GLB_CHUNK_JSON, true);
  bytes.set(jsonBytes, 20);
  const offset = 20 + jsonBytes.length;
  view.setUint32(offset, 0, true);
  view.setUint32(offset + 4, 0x54455354, true); // 'TEST'
  const report = checkGlb(buffer);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => /unexpected chunk type/.test(error)));
});

test('checkGlb never throws on junk input', () => {
  [null, undefined, {}, 'not a buffer', [], 42].forEach((input) => {
    const report = checkGlb(input);
    assert.equal(report.ok, false);
    assert.ok(report.errors.length > 0);
  });
});

test('checkGltfJson accepts a string or an object and rejects junk', () => {
  const fromString = checkGltfJson(JSON.stringify(DOC));
  assert.equal(fromString.ok, true, fromString.errors.join(', '));
  assert.equal(fromString.counts.nodes, 2);

  const fromObject = checkGltfJson(DOC);
  assert.equal(fromObject.ok, true);

  assert.equal(checkGltfJson('{oops').ok, false);
  assert.equal(checkGltfJson(null).ok, false);
  // Valid JSON that is not glTF.
  const noAsset = checkGltfJson({ nodes: [] });
  assert.equal(noAsset.ok, false);
  assert.ok(noAsset.errors.some((error) => /asset.version/.test(error)));
});

test('the round-trip comparison passes on the same document and catches a lost node', () => {
  const reopened = JSON.parse(JSON.stringify(DOC));
  const same = compareGltf(DOC, reopened);
  assert.deepEqual(same, { ok: true, differences: [] });

  const missing = JSON.parse(JSON.stringify(DOC));
  missing.nodes = missing.nodes.slice(0, 1);
  const lost = compareGltf(DOC, missing);
  assert.equal(lost.ok, false);
  assert.ok(lost.differences.some((entry) => entry.startsWith('nodes: exported 2, reopened 1')));

  const renamed = JSON.parse(JSON.stringify(DOC));
  renamed.materials[0].name = 'steel';
  const rename = compareGltf(DOC, renamed);
  assert.equal(rename.ok, false);
  assert.ok(rename.differences.some((entry) => /materials\[0\]/.test(entry)));
});

test('gltfCounts treats a missing array as zero rather than failing', () => {
  assert.deepEqual(gltfCounts({ nodes: [{}] }), { nodes: 1, meshes: 0, materials: 0, accessors: 0, skins: 0, animations: 0 });
  assert.deepEqual(gltfCounts(null), { nodes: 0, meshes: 0, materials: 0, accessors: 0, skins: 0, animations: 0 });
});

test('an exported GLB round-trips through the validator with the same counts', () => {
  const exported = buildGlb(DOC, [0, 0, 0, 0]);
  const first = checkGlb(exported);
  const second = checkGlb(exported.slice(0));
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.deepEqual(compareGltf(first.json, second.json), { ok: true, differences: [] });
});
