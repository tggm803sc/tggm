/**
 * TGG World — the delivery document rules, in one place.
 *
 * Both consumers of a `.tggworld` package must agree exactly:
 *
 *   - `scripts/world-import.mjs` publishes a package to disk for the runtime;
 *   - `src/world/builder/world-delivery.js` publishes one in memory for a live
 *     session.
 *
 * They used to carry a copy each, which is a drift bug waiting to happen: a
 * scene reference the CLI writes but the bridge does not (or a ledger rule one
 * enforces and the other forgets) is invisible until an asset fails to load.
 * The shapes and the ledger rules now live here, and a test pins the CLI's
 * output against this module.
 */

export const LEDGER_FORMAT = 'tgg.world.asset-ledger.v1';
export const SCENE_REF_FORMAT = 'tgg.world.scene-ref.v1';

/** An asset id and a version each become a directory name. */
export const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]*$/i;

export function emptyLedger() {
  return { format: LEDGER_FORMAT, updatedAt: null, assets: {} };
}

/**
 * The object a loader needs, and nothing it does not. `profile` is a chain id
 * (`pc` or `android`), never a quality-profile name.
 */
export function sceneReference(manifest, { profile, manifestSha256, packageSha256, packageBytes, checks = [], supportedProfiles = ['pc', 'android'] }) {
  const chain = manifest.lod?.[profile];
  if (!Array.isArray(chain) || !chain.length) return null;
  const levels = chain.map((level) => ({
    index: level.level,
    distance: level.distance,
    path: level.path,
    sha256: level.sha256,
    bytes: level.bytes,
    triangles: level.triangles ?? 0,
    meshes: level.meshes ?? 0,
    drawCalls: level.drawCalls ?? 0,
  }));
  const rootLevel = levels[0];
  return {
    format: SCENE_REF_FORMAT,
    key: `${manifest.assetId}@${manifest.version}`,
    assetId: manifest.assetId,
    version: manifest.version,
    name: manifest.name,
    profile,
    availableProfiles: supportedProfiles.filter((id) => manifest.lod?.[id]?.length),
    scene: {
      root: rootLevel.path,
      sha256: rootLevel.sha256,
      triangles: rootLevel.triangles,
      meshes: rootLevel.meshes,
      drawCalls: rootLevel.drawCalls,
    },
    levels,
    source: { path: manifest.source.path, sha256: manifest.source.sha256, triangles: manifest.source.triangles ?? 0 },
    materials: manifest.materials || [],
    textures: (manifest.textures || []).map((texture) => ({
      slot: texture.slot,
      path: texture.path,
      width: texture.width,
      height: texture.height,
      sha256: texture.sha256,
    })),
    provenance: {
      createdAt: manifest.createdAt,
      targetProfile: manifest.targetProfile,
      producer: manifest.producer,
      manifestSha256,
      packageSha256,
      packageBytes,
      files: manifest.totals?.files ?? 0,
      bytes: manifest.totals?.bytes ?? 0,
      checks: checks.filter((check) => check.ok).length,
    },
  };
}

/**
 * One ledger row. `extra` carries what a reader needs to list an asset without
 * opening the package: its name, its licence verdict and its byte size.
 */
export function ledgerEntry(reference, recordedAt, extra = {}) {
  return {
    version: reference.version,
    profile: reference.profile,
    availableProfiles: reference.availableProfiles,
    root: reference.scene.root,
    rootSha256: reference.scene.sha256,
    levels: reference.levels.length,
    triangles: reference.scene.triangles,
    packageSha256: reference.provenance.packageSha256,
    manifestSha256: reference.provenance.manifestSha256,
    createdAt: reference.provenance.createdAt,
    recordedAt,
    ...(extra.name ? { name: extra.name } : {}),
    ...(extra.license ? { license: extra.license } : {}),
    ...(extra.bytes ? { bytes: extra.bytes } : {}),
  };
}

/**
 * One entry per asset id: `current` plus the version it replaced.
 *
 * Recording the same version and bytes again changes nothing; the same version
 * with different bytes is a conflict, because that would silently replace a
 * delivered asset; an older version is a downgrade of the registry, not a new
 * delivery — the rollback for that is the runtime mounting `previous`.
 */
export function applyToLedger(ledger, reference, recordedAt, extra = {}) {
  const base = normaliseLedger(ledger);
  const entry = ledgerEntry(reference, recordedAt, extra);
  const asset = base.assets[reference.assetId] || { current: null, previous: null };

  if (asset.current && compareVersions(entry.version, asset.current.version) < 0) {
    return {
      changed: false,
      conflict: `${reference.assetId} has ${asset.current.version} recorded; ${entry.version} is older. ` +
        'Roll back in the runtime instead of re-delivering an older version.',
      current: asset.current,
      previous: asset.previous,
      ledger: base,
    };
  }

  if (asset.current?.version === entry.version) {
    if (asset.current.packageSha256 !== entry.packageSha256) {
      return {
        changed: false,
        conflict: `${reference.assetId}@${entry.version} is already recorded with package ${asset.current.packageSha256}; ` +
          'deliver a new version instead of replacing it.',
        current: asset.current,
        previous: asset.previous,
        ledger: base,
      };
    }
    return { changed: false, conflict: null, current: asset.current, previous: asset.previous, ledger: base };
  }

  return {
    changed: true,
    conflict: null,
    current: entry,
    previous: asset.current || null,
    ledger: {
      ...base,
      format: LEDGER_FORMAT,
      updatedAt: recordedAt,
      assets: { ...base.assets, [reference.assetId]: { current: entry, previous: asset.current || null } },
    },
  };
}

/** Accept only a ledger this module wrote; anything else is rebuilt empty. */
export function normaliseLedger(value) {
  if (!value || value.format !== LEDGER_FORMAT || typeof value.assets !== 'object' || value.assets === null) {
    return emptyLedger();
  }
  return { format: LEDGER_FORMAT, updatedAt: value.updatedAt ?? null, assets: { ...value.assets } };
}

/** Parse ledger text. Returns a reason instead of throwing on corrupt input. */
export function readLedger(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'The ledger is not valid JSON.', ledger: emptyLedger() };
  }
  if (parsed?.format !== LEDGER_FORMAT || typeof parsed.assets !== 'object' || parsed.assets === null) {
    return { ok: false, reason: `This is not a ${LEDGER_FORMAT} ledger.`, ledger: emptyLedger() };
  }
  return { ok: true, ledger: normaliseLedger(parsed) };
}

/** Semver-ish comparison for `<library>.<major>.<digest>` revisions. */
export function compareVersions(a, b) {
  const left = String(a || '0').split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  const right = String(b || '0').split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const one = left[index] ?? 0;
    const two = right[index] ?? 0;
    if (one === two) continue;
    if (typeof one === 'number' && typeof two === 'number') return one < two ? -1 : 1;
    return String(one) < String(two) ? -1 : 1;
  }
  return 0;
}
