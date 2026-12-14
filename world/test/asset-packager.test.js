import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPackage, fromBase64, serialisePackage, sha256Hex } from '../src/graphics/handoff.js';
import { ASSET_REVIEW_CATEGORIES, createAssetReviewPack, inspectAssetReviewPack } from '../src/graphics/asset-packager.js';

const preview = fromBase64('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j/LYAAAAASUVORK5CYII=');
const provenance = { category: 'vehicle', source: 'TGG test fixture', creator: 'TGG QA', license: 'QA fixture' };
const encoder = new TextEncoder();

function glbFixture() {
  const json = encoder.encode(JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ count: 3, type: 'VEC3', componentType: 5126 }], buffers: [{ byteLength: 0 }],
  }));
  const padded = new Uint8Array(Math.ceil(json.length / 4) * 4);
  padded.fill(32);
  padded.set(json);
  const buffer = new Uint8Array(20 + padded.length);
  const view = new DataView(buffer.buffer);
  [0x46546c67, 2, buffer.length, padded.length, 0x4e4f534a].forEach((value, index) => view.setUint32(index * 4, value, true));
  buffer.set(padded, 20);
  return buffer;
}

async function handoffFixture() {
  const buffer = glbFixture();
  const chain = { levels: [{ index: 0, distance: 0, buffer }] };
  return buildPackage({
    assetId: 'tgg.roadmap-fixture', version: '1.0.0', name: 'Roadmap fixture', targetProfile: 'pc',
    source: { buffer }, optimized: { buffer }, chains: { pc: chain, android: chain },
  });
}

test('review packet preserves original handoff and provenance across asset types, without performing an import', async () => {
  const handoff = await handoffFixture();
  for (const category of ASSET_REVIEW_CATEGORIES) {
    const packet = await createAssetReviewPack({ handoff, preview, provenance: { ...provenance, category } });
    const verified = await inspectAssetReviewPack(packet.text);
    assert.equal(verified.provenance.category, category);
    assert.equal(verified.state, 'verified-for-review');
    assert.equal(verified.handoffText, serialisePackage(handoff));
    assert.deepEqual(verified.preview, preview);
    assert.ok(verified.checks.some(check => check.id === 'source_digest' && check.ok));
    assert.match(verified.warnings.join(' '), /not verified ownership/);
    assert.match(verified.warnings.join(' '), /Only one Android LOD/);
  }
});

test('review packet refuses an unvalidated source, unwanted input, and missing provenance', async () => {
  const handoff = await handoffFixture();
  await assert.rejects(createAssetReviewPack({ preview, provenance }), /validate a World handoff/);
  await assert.rejects(createAssetReviewPack({ handoff, preview: new Uint8Array(30), provenance }), /Thumbnail/);
  await assert.rejects(createAssetReviewPack({ handoff, preview, provenance: { ...provenance, license: '' } }), /license/);
  await assert.rejects(createAssetReviewPack({ handoff, preview, provenance: { ...provenance, category: 'unknown' } }), /category/);
});

test('reviewer recomputes handoff and thumbnail integrity rather than trusting packet flags', async () => {
  const handoff = await handoffFixture();
  const packet = await createAssetReviewPack({ handoff, preview, provenance });
  const badEnvelope = JSON.parse(packet.text);
  badEnvelope.body.provenance.creator = 'Changed';
  await assert.rejects(inspectAssetReviewPack(JSON.stringify(badEnvelope)), /Review pack checksum/);
  badEnvelope.sha256 = await sha256Hex(encoder.encode(JSON.stringify(badEnvelope.body)));
  badEnvelope.body.preview.sha256 = '0'.repeat(64);
  badEnvelope.sha256 = await sha256Hex(encoder.encode(JSON.stringify(badEnvelope.body)));
  await assert.rejects(inspectAssetReviewPack(JSON.stringify(badEnvelope)), /Thumbnail checksum/);

  const tampered = JSON.parse(packet.text);
  tampered.body.handoff.text = tampered.body.handoff.text.replace('"tgg.roadmap-fixture"', '"tgg.fake"');
  tampered.sha256 = await sha256Hex(encoder.encode(JSON.stringify(tampered.body)));
  await assert.rejects(inspectAssetReviewPack(JSON.stringify(tampered)), /World handoff checksum/);
});
