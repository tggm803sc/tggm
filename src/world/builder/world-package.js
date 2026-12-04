/**
 * TGG Builder → World package bridge.
 * Builds the verified .tggworld delivery artifact consumed by scripts/world-import.mjs.
 * It does not mutate a career save or claim to perform an in-game spawn.
 */
import { buildPackage, serialisePackage, sha256Hex, validatePackage } from '../../graphics/handoff.js';

const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;

export async function buildApprovedBuilderPackage({ asset, buffer } = {}) {
  if (!asset || asset.approvedForWorld !== true) {
    return { ok: false, state: 'rejected', errors: [{ id: 'approval_required', message: 'Approve this Builder asset for TGG World before packaging it.' }] };
  }
  // An asset with no id used to become the literal id `tgg-builder-`, which
  // passes the pattern and then collides with every other id-less asset.
  const rawId = String(asset.id ?? '').trim();
  if (!rawId) {
    return { ok: false, state: 'rejected', errors: [{ id: 'asset_id_required', message: 'This asset has no id yet; save it to the library before packaging it.' }] };
  }
  const assetId = `tgg-builder-${rawId.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 68)}`;
  if (!SAFE_ID.test(assetId) || !buffer || !(buffer instanceof ArrayBuffer || ArrayBuffer.isView(buffer))) {
    return { ok: false, state: 'rejected', errors: [{ id: 'asset_or_glb_required', message: 'A safe asset id and GLB bytes are required.' }] };
  }
  const bytes = buffer instanceof ArrayBuffer ? buffer.slice(0) : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const contentDigest = await sha256Hex(bytes);
  // Content-address the delivery revision: changed mesh bytes can never collide
  // with an earlier package merely because the library version was not bumped.
  const version = `${Math.max(1, Math.floor(Number(asset.version) || 1))}.0.${contentDigest.slice(0, 12)}`;
  const provenance = {
    source: asset.provenance?.source || 'local Builder',
    creator: asset.provenance?.creator || 'TGG creator',
    license: asset.provenance?.license || 'unspecified — verify before distribution',
    restrictions: asset.provenance?.restrictions || '',
    tool: 'TGG 3D World Builder',
  };
  const pkg = await buildPackage({
    assetId, version, name: String(asset.name || 'TGG Builder asset').slice(0, 80),
    targetProfile: 'pc',
    source: { buffer: bytes },
    optimized: { buffer: bytes },
    // One measured level per profile until a real mesh simplifier exists.
    chains: {
      pc: { levels: [{ index: 0, distance: 0, buffer: bytes }] },
      android: { levels: [{ index: 0, distance: 0, buffer: bytes }] },
    },
  });
  if (!pkg.ok) return { ok: false, state: 'rejected', errors: pkg.errors || [] };
  pkg.manifest.provenance = provenance;
  const validation = await validatePackage(pkg);
  if (!validation.ok) return { ok: false, state: 'rejected', errors: validation.errors, checks: validation.checks };
  return { ok: true, state: 'ready', assetId, version, validation, manifest: pkg.manifest, text: serialisePackage(pkg), bytes: pkg.manifest.totals.bytes };
}
