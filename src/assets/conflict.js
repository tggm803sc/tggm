/**
 * Conflict-resolution metadata (W4-35).
 *
 * Every bridge export can carry a stamp — which asset it is, the revision it
 * was built from and the revision it replaces. When a host reports the revision
 * it already holds, these helpers classify the pair and say what a given policy
 * would do. Nothing here mutates a project or a host; the result is advice the
 * bridge attaches to an ack so a person (or the host's own policy) can decide.
 *
 * Revisions are non-negative integers, normally the export timestamp. A missing
 * host revision is `unknown`, never an assumed conflict.
 */

export const CONFLICT_STATUS = Object.freeze({
  UNKNOWN: 'unknown',
  SAME: 'same',
  LOCAL_NEWER: 'local-newer',
  HOST_NEWER: 'host-newer',
  DIVERGED: 'diverged',
});

export const CONFLICT_POLICY = Object.freeze({
  PREFER_LOCAL: 'prefer-local',
  PREFER_HOST: 'prefer-host',
  MANUAL: 'manual',
});

const revision = (value) => (typeof value === 'number' && Number.isFinite(value) && value >= 0
  ? Math.floor(value)
  : null);

function move(status, policy, action, winner, reason) {
  return { status, policy, action, winner, reason };
}

/** Normalise the stamp carried by an export envelope. */
export function exportStamp({
  assetId = 'asset',
  revision: local = null,
  baseRevision = null,
  at = Date.now(),
} = {}) {
  return {
    assetId: String(assetId || 'asset').trim().slice(0, 64) || 'asset',
    revision: revision(local) ?? revision(at) ?? 0,
    baseRevision: revision(baseRevision),
    at,
  };
}

/** Classify a local revision against the one the host already has. */
export function compareRevisions({ local, base = null, host } = {}) {
  const localRevision = revision(local);
  const hostRevision = revision(host);
  const baseRevision = revision(base);
  if (localRevision == null || hostRevision == null) return CONFLICT_STATUS.UNKNOWN;
  if (localRevision === hostRevision) return CONFLICT_STATUS.SAME;
  if (baseRevision != null && hostRevision === baseRevision) return CONFLICT_STATUS.LOCAL_NEWER;
  if (baseRevision != null && localRevision === baseRevision) return CONFLICT_STATUS.HOST_NEWER;
  return CONFLICT_STATUS.DIVERGED;
}

/**
 * What `policy` would do with this pair.
 * `action` is `send` (local export stands), `receive` (host revision wins) or
 * `ask` (a person must choose).
 */
export function resolveConflict({
  local,
  base = null,
  host,
  policy = CONFLICT_POLICY.MANUAL,
} = {}) {
  const status = compareRevisions({ local, base, host });
  if (status === CONFLICT_STATUS.UNKNOWN) {
    return move(status, policy, 'send', 'none', 'The host reported no revision; the export stands.');
  }
  if (status === CONFLICT_STATUS.SAME) {
    return move(status, policy, 'send', 'none', 'Both sides already have this revision.');
  }
  if (status === CONFLICT_STATUS.LOCAL_NEWER) {
    return move(status, policy, 'send', 'local', 'The local revision is newer than the host base.');
  }
  if (policy === CONFLICT_POLICY.PREFER_LOCAL) {
    return move(status, policy, 'send', 'local', 'Policy prefers the local revision.');
  }
  if (policy === CONFLICT_POLICY.PREFER_HOST) {
    return move(status, policy, 'receive', 'host', 'Policy prefers the host revision.');
  }
  return move(
    status,
    policy,
    'ask',
    'none',
    status === CONFLICT_STATUS.HOST_NEWER
      ? 'The host has a newer revision; a person must choose.'
      : 'The revisions diverged from different bases; a person must choose.',
  );
}
