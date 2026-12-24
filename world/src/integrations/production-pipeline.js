/** Read-only production discovery and evidence review; never writes saves or starts tools. */
import registry from '../../../assets/manifest.v1.json' with { type: 'json' };
import { GAMEPLAY_MODE_IDS, LINKED_CONTRACTS } from '../../../game/contracts/tgg-player-v1/tgg-player.v1.mjs';

const FORMAT = 'tgg.studio.production-manifest.v1';
const CANDIDATE = 'tgg.studio.blender-candidate.v1';
const TARGETS = {
  'chester-family-house': 'life_simulator',
  'meridian-horizon': 'street_racing',
  'chester-meridian': 'living_city',
  'studio-808': 'studio_808',
  'world-collide': 'world_collide',
  'tgg-hollywood': 'hollywood',
};
const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value);
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const required = ['native_build', 'native_import', 'browser_playtest', 'native_gameplay', 'asset_review'];
const isolatedBranch = (branch) => typeof branch === 'string' &&
  /^(star\/tgg-studio-production-|qa\/tgg-native-import-)[a-zA-Z0-9-]+$/.test(branch);

export function validateProductionManifest(manifest) {
  if (manifest?.format !== FORMAT || manifest.handoff_format !== 'tgg.asset.handoff.v1' ||
      !Array.isArray(manifest.contracts) || manifest.contracts.length !== 4 ||
      new Set(manifest.contracts).size !== 4 ||
      !['tgg.player.v1', ...LINKED_CONTRACTS].every((id) => manifest.contracts.includes(id)) ||
      !Array.isArray(manifest.assets) || manifest.assets.length !== Object.keys(TARGETS).length) {
    throw new Error('Invalid production manifest');
  }
  const seen = new Set();
  for (const asset of manifest.assets) {
    const { asset_id: id, mode, contract_binding: binding, source, status, budget } = asset;
    if (!Object.hasOwn(TARGETS, id) || seen.has(id) || TARGETS[id] !== mode ||
        !GAMEPLAY_MODE_IDS.includes(mode) ||
        binding !== (id === 'world-collide' ? 'tgg.wrestling.v1' : 'tgg.life.v1') ||
        !['hero', 'prop', 'environment'].includes(asset.tier) ||
        !positive(budget?.pc_triangles) || !positive(budget?.mobile_triangles) ||
        budget.mobile_triangles > budget.pc_triangles || !positive(budget.max_texture_dimension) ||
        !Array.isArray(asset.visual_targets) || !asset.visual_targets.length) {
      throw new Error('Invalid or duplicate production target');
    }
    seen.add(id);
    if (source === null) {
      if (status !== 'TARGET_REGISTERED') throw new Error('Unexported source cannot be promoted');
    } else if (status !== 'SOURCE_EXPORTED' || !positive(source?.artifact_id) ||
               !hex(source?.commit, 40) || !hex(source?.sha256, 64) ||
               source.glb_path !== id + '.glb') {
      throw new Error('Invalid source pin');
    }
  }
  return true;
}

export function listProductionTargets() {
  validateProductionManifest(registry);
  return structuredClone(registry.assets);
}

export function validateBlenderCandidate(candidate) {
  const asset = listProductionTargets().find((item) => item.asset_id === candidate?.asset_id);
  const source = asset?.source;
  if (!source || candidate.format !== CANDIDATE || candidate.source_commit !== source.commit ||
      candidate.source_sha256 !== source.sha256 || !hex(candidate.run_id, 32) ||
      candidate.status !== 'BLENDER_CANDIDATE' || candidate.play_tested !== false ||
      candidate.roundtrip_geometry_pass !== true ||
      !Array.isArray(candidate.blockers) || !Array.isArray(candidate.files) || candidate.files.length !== 2 ||
      !Number.isFinite(candidate.bounds_max_delta_m) || candidate.bounds_max_delta_m < 0 ||
      candidate.bounds_max_delta_m > 0.01 ||
      !positive(candidate.original?.triangles) || !positive(candidate.original?.render_meshes) ||
      candidate.original.triangles !== candidate.fbx_reimport?.triangles ||
      candidate.original.render_meshes !== candidate.fbx_reimport?.render_meshes) {
    throw new Error('Invalid or rejected Blender candidate');
  }
  const glb = candidate.files.find((file) => file.path === source.glb_path);
  const fbx = candidate.files.find((file) => file.path === asset.asset_id + '.fbx');
  if (!glb || !fbx || glb.sha256 !== source.sha256 || !hex(fbx.sha256, 64) ||
      !positive(glb.bytes) || !positive(fbx.bytes)) throw new Error('Invalid candidate file pins');
  return true;
}

async function digest(bytes) {
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)),
    (value) => value.toString(16).padStart(2, '0')).join('');
}

/**
 * Caller supplies bytes from an isolated runner, not a path or a live save.
 * Hashes detect content drift; they do NOT authenticate a runner or prove gameplay.
 * Even complete receipts need owner review; this function cannot certify PLAY-TESTED.
 */
export async function evaluateProductionGate({ candidate, context, evidence = [] } = {}) {
  const hold = (reason) => ({ status: 'HOLD', reason, playTested: false });
  try { validateBlenderCandidate(candidate); } catch { return hold('candidate_invalid'); }
  if (!context || !isolatedBranch(context.branch) || !hex(context.commit, 40) ||
      !hex(context.runId, 32) || !positive(context.fence) ||
      context.qaRoot !== 'isolated_qa/' + context.runId) return hold('isolation_context_invalid');
  if (!Array.isArray(evidence) || evidence.length !== required.length) return hold('required_steps_missing');
  const fbx = candidate.files.find((file) => file.path.endsWith('.fbx'));
  for (const step of required) {
    const entries = evidence.filter((entry) => entry?.receipt?.step === step);
    if (entries.length !== 1) return hold('missing_or_duplicate_step:' + step);
    const { receipt: r, logBytes } = entries[0];
    if (r.format !== 'tgg.studio.production-step.v1' || r.result !== 'PASS' || r.exitCode !== 0 ||
        r.assetId !== candidate.asset_id || r.sourceCommit !== candidate.source_commit ||
        r.sourceSha256 !== candidate.source_sha256 || r.fbxSha256 !== fbx.sha256 ||
        r.candidateRunId !== candidate.run_id ||
        r.branch !== context.branch || r.commit !== context.commit ||
        r.runId !== context.runId || r.fence !== context.fence || r.qaRoot !== context.qaRoot ||
        r.isolationVerified !== true || !hex(r.logSha256, 64) ||
        !(logBytes instanceof Uint8Array) || !logBytes.byteLength ||
        await digest(logBytes) !== r.logSha256) return hold('receipt_not_valid:' + step);
  }
  return { status: 'EVIDENCE_COMPLETE_REVIEW_REQUIRED', playTested: false,
    reason: 'Receipt integrity checked; runner authenticity, visible gameplay, budget and collision review remain manual.' };
}
