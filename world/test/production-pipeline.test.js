import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import manifest from '../../assets/manifest.v1.json' with { type: 'json' };
import { listProductionTargets, validateProductionManifest, validateBlenderCandidate, evaluateProductionGate } from '../src/integrations/production-pipeline.js';

const clone = structuredClone;
const source = manifest.assets[0].source;
const candidate = {
  format: 'tgg.studio.blender-candidate.v1', asset_id: 'chester-family-house',
  source_commit: source.commit, source_sha256: source.sha256, run_id: 'a'.repeat(32),
  status: 'BLENDER_CANDIDATE', play_tested: false, roundtrip_geometry_pass: true,
  bounds_max_delta_m: 0.0001, original: { triangles: 100, render_meshes: 1 },
  fbx_reimport: { triangles: 100, render_meshes: 1 }, blockers: ['native_import_not_run'],
  files: [{ path: source.glb_path, bytes: 100, sha256: source.sha256 },
    { path: 'chester-family-house.fbx', bytes: 200, sha256: 'b'.repeat(64) }],
};
const context = {
  branch: 'star/tgg-studio-production-20261224', commit: 'c'.repeat(40),
  runId: 'd'.repeat(32), fence: 2, qaRoot: 'isolated_qa/' + 'd'.repeat(32),
};
function fakeEvidence() {
  // Synthetic fixtures only. These don't certify real game execution.
  return ['native_build', 'native_import', 'browser_playtest', 'native_gameplay', 'asset_review'].map((step) => {
    const logBytes = new TextEncoder().encode('fixture ' + step);
    return { logBytes, receipt: {
      format: 'tgg.studio.production-step.v1', step, result: 'PASS', exitCode: 0,
      assetId: candidate.asset_id, candidateRunId: candidate.run_id, sourceCommit: candidate.source_commit,
      sourceSha256: candidate.source_sha256, fbxSha256: candidate.files[1].sha256, ...context,
      isolationVerified: true, logSha256: createHash('sha256').update(logBytes).digest('hex'),
    } };
  });
}
test('six existing gameplay modes bound to shared contracts; only two sources pinned', () => {
  assert.equal(validateProductionManifest(manifest), true);
  const targets = listProductionTargets();
  assert.equal(targets.length, 6);
  assert.equal(targets.filter((a) => a.source).length, 2);
  assert.equal(targets.find((a) => a.asset_id === 'world-collide').contract_binding, 'tgg.wrestling.v1');
});
test('discovery cannot mutate registry', () => {
  listProductionTargets()[0].source.sha256 = 'bad';
  assert.equal(listProductionTargets()[0].source.sha256, source.sha256);
});
test('duplicate, wrong binding, and unexported promotion rejected', () => {
  for (const modify of [
    (m) => { m.assets[1] = m.assets[0]; },
    (m) => { m.assets[0].contract_binding = 'tgg.wrestling.v1'; },
    (m) => { m.assets[2].status = 'SOURCE_EXPORTED'; },
    (m) => { m.assets[0].budget.mobile_triangles = -1; },
  ]) {
    const m = clone(manifest); modify(m);
    assert.throws(() => validateProductionManifest(m));
  }
});
test('pinned geometry candidate accepted, no automatic play-tested flag', () => {
  assert.equal(validateBlenderCandidate(candidate), true);
});
test('wrong original hash, duplicate payload, geometry mismatch or promotion rejected', () => {
  for (const modify of [
    (c) => { c.files[0].sha256 = '9'.repeat(64); },
    (c) => { c.files[1] = c.files[0]; },
    (c) => { c.fbx_reimport.triangles++; },
    (c) => { c.bounds_max_delta_m = 1; },
    (c) => { c.play_tested = true; },
  ]) {
    const c = clone(candidate); modify(c);
    assert.throws(() => validateBlenderCandidate(c));
  }
});
test('no native/browser/asset review receipts: HOLD', async () => {
  assert.equal((await evaluateProductionGate({ candidate, context })).status, 'HOLD');
});
test('main and live/save traversal contexts rejected', async () => {
  for (const extra of [{ branch: 'main' }, { branch: 'master' }, { qaRoot: 'saves/live' }, { qaRoot: 'isolated_qa/../live' }, { fence: 0 }]) {
    assert.equal((await evaluateProductionGate({ candidate, context: { ...context, ...extra }, evidence: fakeEvidence() })).status, 'HOLD');
  }
});
test('all verified hashes still need human review: cannot certify synthetic gameplay', async () => {
  const result = await evaluateProductionGate({ candidate, context, evidence: fakeEvidence() });
  assert.equal(result.status, 'EVIDENCE_COMPLETE_REVIEW_REQUIRED');
  assert.equal(result.playTested, false);
});
test('failed steps, stale fence, wrong source, wrong branch and hash tampering: HOLD', async () => {
  for (const modify of [
    (e) => { e[0].receipt.exitCode = 1; }, (e) => { e[0].receipt.result = 'FAIL'; },
    (e) => { e[0].receipt.fence--; }, (e) => { e[0].receipt.sourceSha256 = '0'.repeat(64); },
    (e) => { e[0].receipt.branch = 'other'; }, (e) => { e[0].logBytes[0] ^= 1; },
    (e) => { e[0].receipt.isolationVerified = false; }, (e) => { e[0].receipt.candidateRunId = '1'.repeat(32); },
  ]) {
    const evidence = fakeEvidence(); modify(evidence);
    assert.equal((await evaluateProductionGate({ candidate, context, evidence })).status, 'HOLD');
  }
});
test('duplicate or missing step rejected', async () => {
  const evidence = fakeEvidence(); evidence[0] = evidence[1];
  assert.equal((await evaluateProductionGate({ candidate, context, evidence })).status, 'HOLD');
});
test('both measured Blender receipts remain geometry-only candidates', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const id of ['chester-family-house', 'meridian-horizon']) {
    const receipt = JSON.parse(await readFile(new URL('../../assets/production-evidence/' + id + '.json', import.meta.url), 'utf8'));
    assert.equal(validateBlenderCandidate(receipt), true);
    assert.equal(receipt.blender_version, '4.3.2');
    assert.ok(receipt.original.images.length > receipt.fbx_reimport.images.length);
    assert.ok(receipt.blockers.includes('fbx_image_count_mismatch'));
    assert.ok(receipt.blockers.includes('no_authored_ucx_collision'));
    assert.ok(receipt.blockers.includes('mobile_triangle_budget_exceeded'));
    assert.equal((await evaluateProductionGate({ candidate: receipt })).status, 'HOLD');
  }
});
