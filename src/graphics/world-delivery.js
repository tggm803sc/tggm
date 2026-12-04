/**
 * TGG World — one delivery implementation, shared by every importer.
 *
 * `scripts/world-import.mjs` (Node, writes files) and
 * `src/world/game/world-import.js` (browser, writes into the running game's
 * delivery store) both call this module. Nothing here touches the filesystem, a
 * scene, a save or the network, so the two importers cannot drift into two
 * registries that disagree about what has been delivered.
 *
 * The rules, unchanged from the CLI this was extracted from:
 *
 * 1. A package is verified by `importPackage`/`validatePackage` before anything
 *    is written. Nothing here weakens a check.
 * 2. One entry per asset id: `current` plus the `previous` delivery it replaced,
 *    so a runtime rollback has a real target.
 * 3. A newer version is a new delivery. An older version is refused, because
 *    rolling back is the runtime mounting `previous`. The same version with
 *    different bytes is refused outright: that would silently replace a
 *    delivered asset.
 * 4. Licence status travels with the scene reference. An unspecified licence is
 *    reported as unspecified and is never labelled cleared for distribution.
 */

export const SCENE_REF_FORMAT = 'tgg.world.scene-ref.v1';
export const LEDGER_FORMAT = 'tgg.world.asset-ledger.v1';

/** An asset id and version become two directory names, so both are checked. */
export const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]*$/i;

/**
 * The id shape a delivery accepts: it becomes a directory name and a ledger key,
 * so an empty or path-hostile id is refused instead of collapsing every unnamed
 * package onto one identity.
 */
export const ASSET_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;

/** String forms that mean "nobody has told us the licence". */
const UNSPECIFIED_LICENCE = /^(unspecified|unknown|none|tbd|n\/?a|not[- ](specified|declared)|-)?$/i;

/**
 * What a manifest says about the licence, in one object.
 *
 * `cleared` is deliberately narrower than "a field exists": an empty value, an
 * `unspecified` placeholder or a missing field is not a licence, and treating one
 * as a licence is how an unlicensed mesh reaches a distribution build.
 */
export function licenseStatus(manifest) {
  const raw = manifest?.license ?? manifest?.provenance?.license ?? null;
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  const restrictions = String(manifest?.provenance?.restrictions || manifest?.licenseRestrictions || '').trim() || null;
  const declared = Boolean(value) && !UNSPECIFIED_LICENCE.test(value);
  return {
    status: declared ? 'declared' : 'unspecified',
    value,
    // A named licence with a stated restriction is declared but not cleared.
    cleared: declared && !restrictions,
    restrictions,
  };
}

/** The warning an uncleared licence produces, or null when it is cleared. */
export function licenseWarning(license) {
  if (license.cleared) return null;
  return license.status === 'declared'
    ? { id: 'license_restricted', message: `Licence "${license.value}" carries a restriction (${license.restrictions}); not cleared for distribution.` }
    : { id: 'license_unspecified', message: 'No licence is declared; import is allowed, distribution is not cleared.' };
}

export function emptyLedger() {
  return { format: LEDGER_FORMAT, updatedAt: null, assets: {} };
}

/** Parse a ledger document. A foreign or damaged file is an error, not empty. */
export function readLedgerDocument(raw, path = 'asset-ledger.json') {
  const parsed = JSON.parse(raw);
  if (parsed?.format !== LEDGER_FORMAT || typeof parsed.assets !== 'object' || parsed.assets === null) {
    throw new Error(`${path} is not a ${LEDGER_FORMAT} ledger.`);
  }
  return parsed;
}

export function sceneRefFileName(chain) {
  return `scene-ref.${chain}.json`;
}

/** The object a loader needs, and nothing it does not. */
export function sceneReference(manifest, { profile, manifestSha256, packageSha256, packageBytes, checks }) {
  const levels = manifest.lod[profile].map((level) => ({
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
  const license = licenseStatus(manifest);
  return {
    format: SCENE_REF_FORMAT,
    key: `${manifest.assetId}@${manifest.version}`,
    assetId: manifest.assetId,
    version: manifest.version,
    name: manifest.name,
    profile,
    availableProfiles: ['pc', 'android'].filter((id) => manifest.lod[id]?.length),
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
      license,
    },
  };
}

function ledgerEntry(reference, recordedAt) {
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
    license: reference.provenance.license,
    recordedAt,
  };
}

/**
 * One entry per asset id: `current` plus the version it replaced.
 *
 * Returns `{ changed, conflict, current, previous, ledger }`; a conflict leaves
 * `ledger` undefined so a caller cannot persist it by accident.
 */
export function applyToLedger(ledger, reference, recordedAt) {
  const entry = ledgerEntry(reference, recordedAt);
  const asset = ledger.assets[reference.assetId] || { current: null, previous: null };

  // A lower version is a downgrade of the registry, not a new delivery: the
  // rollback for that is the runtime mounting `previous`, which keeps both.
  if (asset.current && compareVersions(entry.version, asset.current.version) < 0) {
    return {
      changed: false,
      conflict: `${reference.assetId} has ${asset.current.version} recorded; ${entry.version} is older. ` +
        'Roll back in the runtime instead of re-delivering an older version.',
    };
  }

  if (asset.current?.version === entry.version) {
    if (asset.current.packageSha256 !== entry.packageSha256) {
      return {
        changed: false,
        conflict: `${reference.assetId}@${entry.version} is already recorded with package ${asset.current.packageSha256}; ` +
          'deliver a new version instead of replacing it.',
      };
    }
    return { changed: false, conflict: null, current: asset.current, previous: asset.previous };
  }

  return {
    changed: true,
    conflict: null,
    current: entry,
    previous: asset.current || null,
    ledger: {
      ...ledger,
      format: LEDGER_FORMAT,
      updatedAt: recordedAt,
      assets: { ...ledger.assets, [reference.assetId]: { current: entry, previous: asset.current || null } },
    },
  };
}

export function compareVersions(left, right) {
  const a = String(left).split('.').map((part) => Number(part) || 0);
  const b = String(right).split('.').map((part) => Number(part) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0);
    if (diff) return diff;
  }
  return 0;
}

/**
 * Everything a delivery writes, in the layout a runtime serves and reads:
 * `<assetId>/<version>/<manifest path>`, one scene reference per delivered
 * chain beside them, and the ledger at the delivery root.
 *
 * `references` is one scene reference per chain, all for the same asset and
 * version — each chain's levels come from its own manifest chain, never from
 * another chain's paths.
 *
 * A path that would escape the asset directory is refused here, once, so no
 * writer has to remember the check.
 */
export function deliveryPlan(files, references, ledger = null) {
  const [primary] = references || [];
  if (!primary) return { ok: false, errors: ['A delivery needs at least one scene reference.'] };
  const { assetId, version } = primary;
  if (!SAFE_SEGMENT.test(String(assetId)) || !SAFE_SEGMENT.test(String(version))) {
    return { ok: false, errors: [`${assetId}@${version} cannot be used as a directory name.`] };
  }
  const prefix = `${assetId}/${version}`;
  const writes = [];
  for (const file of files) {
    const path = String(file.path || '');
    const segments = path.split('/');
    if (!path || path.startsWith('/') || segments.some((segment) => !segment || segment === '.' || segment === '..')) {
      return { ok: false, errors: [`${path || '(empty path)'} would be written outside ${prefix}.`] };
    }
    writes.push({ path: `${prefix}/${path}`, buffer: file.buffer });
  }
  for (const reference of references) {
    writes.push({ path: `${prefix}/${sceneRefFileName(reference.profile)}`, text: `${JSON.stringify(reference, null, 2)}\n` });
  }
  if (ledger) writes.push({ path: 'asset-ledger.json', text: `${JSON.stringify(ledger, null, 2)}\n` });
  return { ok: true, files: writes, prefix };
}
