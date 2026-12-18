/**
 * TGG World — verified delivery inside the app.
 *
 * `scripts/world-import.mjs` publishes a `.tggworld.json` package by unpacking it
 * into `<assetId>/<version>/` plus an `asset-ledger.json`. That is the tree a
 * World runtime serves, and `src/world/game/asset-loader.js` is what reads it.
 * This module performs the same publish step in memory, so an asset approved in
 * the Builder can reach the running game without a shell command, and without a
 * second asset registry: the ledger shape, the scene-reference shape and the
 * directory layout are the CLI's, and the loader is untouched.
 *
 * What it will not do:
 *   - publish a package that failed hash/manifest verification;
 *   - overwrite an already-published version with different bytes;
 *   - accept an asset id or version that cannot be a directory name;
 *   - call an unspecified licence cleared for distribution.
 */
import {
  SUPPORTED_PROFILES,
  canonicalProfile,
  compareVersions,
  deserialisePackage,
  fromBase64,
  importPackage,
  sha256Hex,
  toBase64,
} from '../../graphics/handoff.js';
// The ledger and scene-reference rules are shared with scripts/world-import.mjs:
// one asset published to disk and one published into a session must agree.
import {
  LEDGER_FORMAT,
  SAFE_SEGMENT,
  SCENE_REF_FORMAT,
  applyToLedger,
  normaliseLedger,
  sceneReference,
} from '../../graphics/world-rules.js';

export const DELIVERY_FORMAT = 'tgg.world.delivery.v1';
export const DELIVERY_LEDGER_FORMAT = LEDGER_FORMAT;
export { SCENE_REF_FORMAT };

/**
 * Licences that may be distributed without a human reading them. Everything
 * else — including the string "unspecified" — is reported as needing review, so
 * no screen can show an unverified licence as cleared.
 */
const DISTRIBUTABLE_LICENSES = ['tgg-owned', 'cc0', 'cc-by', 'cc-by-sa'];

export function licenseStatus(license) {
  const raw = String(license ?? '').trim();
  const value = raw.toLowerCase();
  if (!value || /unspecified|unknown|tbd|n\/a|none/.test(value)) {
    return {
      status: 'unspecified',
      distributable: false,
      label: raw || 'not stated',
      message: 'License unspecified — verify before distribution.',
    };
  }
  const normalised = value.replace(/[\s_]+/g, '-');
  // Non-commercial and no-derivatives variants start with a cleared prefix but
  // restrict distribution, so they are reviewed like any other custom term.
  const restricted = /-(nc|nd)(-|$)/.test(normalised);
  if (!restricted && DISTRIBUTABLE_LICENSES.some((allowed) => normalised === allowed || normalised.startsWith(`${allowed}-`))) {
    return { status: 'cleared', distributable: true, label: raw, message: `${raw} is on the cleared list.` };
  }
  return {
    status: 'review',
    distributable: false,
    label: raw,
    message: `${raw} is not on the cleared list — record the terms before distribution.`,
  };
}

export function emptyDelivery() {
  return {
    format: DELIVERY_FORMAT,
    updatedAt: null,
    ledger: { format: DELIVERY_LEDGER_FORMAT, updatedAt: null, assets: {} },
    /** `key → { kind: 'glb'|'json', base64 | text }`, keyed `<assetId>/<version>/<path>`. */
    files: {},
  };
}

/** Tolerate a missing or older object without throwing away valid entries. */
export function normaliseDelivery(value) {
  if (!value || value.format !== DELIVERY_FORMAT) return emptyDelivery();
  const assets = value.ledger?.assets;
  return {
    format: DELIVERY_FORMAT,
    updatedAt: value.updatedAt ?? null,
    ledger: {
      format: DELIVERY_LEDGER_FORMAT,
      updatedAt: value.ledger?.updatedAt ?? null,
      assets: assets && typeof assets === 'object' ? assets : {},
    },
    files: value.files && typeof value.files === 'object' ? value.files : {},
  };
}

/** What a World browser would list: one row per delivered asset, current version. */
export function deliveryAssets(delivery) {
  const base = normaliseDelivery(delivery);
  return Object.entries(base.ledger.assets)
    .filter(([, entry]) => entry?.current)
    .map(([assetId, entry]) => ({
      assetId,
      version: entry.current.version,
      previousVersion: entry.previous?.version ?? null,
      name: entry.current.name ?? assetId,
      license: entry.current.license ?? licenseStatus(null),
      triangles: entry.current.triangles ?? 0,
      bytes: entry.current.bytes ?? 0,
      recordedAt: entry.current.recordedAt ?? null,
      availableProfiles: entry.current.availableProfiles ?? [],
    }))
    .sort((a, b) => String(a.assetId).localeCompare(String(b.assetId)));
}

function rejected(errors, extra = {}) {
  return { ok: false, state: 'rejected', errors, ...extra };
}

/**
 * Verify a package and record it as a delivery.
 *
 * States:
 *   `delivered`  the package was verified and became the current version;
 *   `unchanged`  the exact same bytes for an already-recorded version (idempotent);
 *   `rejected`   verification failed, the ids were unsafe, or the bytes conflict.
 */
export async function deliverPackage(text, { delivery = null, now = null } = {}) {
  const result = await importPackage(text);
  if (!result.ok) {
    return rejected(result.errors || [{ id: 'rejected', message: 'The package was rejected.' }], {
      checks: result.checks || [],
    });
  }

  const manifest = result.manifest;
  const assetId = String(manifest.assetId ?? '').trim();
  const version = String(manifest.version ?? '').trim();
  // An empty id is not a name that can be sanitised into one: refuse it here,
  // before it can become a directory called "" or a ledger key called "@1.0.0".
  if (!assetId) {
    return rejected([{ id: 'asset_id_required', message: 'The package has no asset id, so it cannot be delivered.' }]);
  }
  if (!SAFE_SEGMENT.test(assetId) || !SAFE_SEGMENT.test(version)) {
    return rejected([
      {
        id: 'unsafe_asset_id',
        message: `${assetId}@${version} cannot be used as a delivery path; use letters, digits, dots, dashes or underscores.`,
      },
    ]);
  }

  const parsed = deserialisePackage(text);
  if (!parsed.ok) return rejected(parsed.errors);

  const packageSha256 = await sha256Hex(new TextEncoder().encode(text));
  const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(manifest)));
  const base = normaliseDelivery(delivery);
  const recorded = base.ledger.assets[assetId] || { current: null, previous: null };
  const license = licenseStatus(manifest.provenance?.license);
  const checks = result.checks || [];
  const availableProfiles = SUPPORTED_PROFILES.filter((id) => manifest.lod?.[id]?.length);
  const packageBytes = new TextEncoder().encode(text).length;
  const profile = canonicalProfile(manifest.targetProfile);
  const reference = sceneReference(manifest, { profile, manifestSha256, packageSha256, packageBytes, checks });
  if (!reference) return rejected([{ id: 'missing_chain', message: `${assetId} has no ${profile} chain to reference.` }], { license });

  const recordedAt = now || new Date().toISOString();
  const older = recorded.current && compareVersions(version, recorded.current.version) < 0;
  // The ledger rules are the shared ones the CLI uses, so a version that the
  // disk importer would refuse is refused here for the same reason.
  const applied = applyToLedger(base.ledger, reference, recordedAt, {
    name: manifest.name ?? assetId,
    license,
    bytes: manifest.totals?.bytes ?? 0,
  });
  if (applied.conflict) {
    return rejected([{ id: older ? 'older_version' : 'delivery_conflict', message: applied.conflict }], { license });
  }
  if (!applied.changed) {
    return {
      ok: true,
      state: 'unchanged',
      assetId,
      version,
      license,
      checks,
      delivery: { ...base, ledger: applied.ledger },
      entry: applied.current,
    };
  }

  const files = { ...base.files };
  for (const file of parsed.files) {
    files[`${assetId}/${version}/${file.path}`] = {
      kind: file.path.endsWith('.json') ? 'json' : 'glb',
      base64: toBase64(file.buffer),
    };
  }
  for (const chain of availableProfiles) {
    const chainReference = sceneReference(manifest, { profile: chain, manifestSha256, packageSha256, packageBytes, checks });
    if (!chainReference) continue;
    files[`${assetId}/${version}/scene-ref.${chain}.json`] = { kind: 'json', text: JSON.stringify(chainReference) };
  }

  const entry = applied.current;
  const next = {
    ...base,
    updatedAt: recordedAt,
    ledger: applied.ledger,
    files,
  };
  // Keep the exported entry shape stable for callers that read `result.entry`.
  if (!entry.availableProfiles) entry.availableProfiles = availableProfiles;

  return {
    ok: true,
    state: 'delivered',
    assetId,
    version,
    license,
    checks,
    entry,
    delivery: next,
    files: parsed.files.length,
    availableProfiles,
  };
}

/* ------------------------------------------------------------------- fetch */

function binaryResponse(bytes) {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => copy,
    json: async () => JSON.parse(new TextDecoder().decode(bytes)),
  };
}

function jsonResponse(value) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(value)).buffer,
    json: async () => JSON.parse(JSON.stringify(value)),
  };
}

function missingResponse(path) {
  return {
    ok: false,
    status: 404,
    arrayBuffer: async () => new ArrayBuffer(0),
    json: async () => {
      throw new Error(`${path} is not delivered`);
    },
  };
}

/**
 * A `fetch` for `loadAssetChain`, serving a delivery from memory.
 *
 * The loader still verifies every byte: this only answers requests with the
 * files the package verified, and returns 404 for anything else. Passing it as
 * `fetchImpl` means the delivery path exercises the same hash, size and LOD
 * checks a served directory does.
 */
export function createDeliveryFetch(delivery) {
  const base = normaliseDelivery(delivery);
  return async function deliveryFetch(input) {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    const path = url.split('?')[0].split('#')[0];
    if (path.endsWith('/asset-ledger.json') || path === 'asset-ledger.json') {
      return jsonResponse(base.ledger);
    }
    const key = Object.keys(base.files)
      .filter((candidate) => path === candidate || path.endsWith(`/${candidate}`))
      .sort((a, b) => b.length - a.length)[0];
    if (!key) return missingResponse(path);
    const file = base.files[key];
    if (file.kind === 'json') return jsonResponse(JSON.parse(file.text));
    return binaryResponse(fromBase64(file.base64));
  };
}
