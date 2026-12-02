/**
 * TGG Sandbox Manager — deterministic content addressing.
 *
 * Checksums are SHA-256 (hex) over a *collision-safe* canonical encoding.
 * The encoding is length-prefixed: every string is written as `<len>:<value>`
 * where `<len>` is the exact number of UTF-16 code units in `<value>`. Because
 * each value's length is known up front, the encoding is uniquely decodable —
 * no separator byte (NUL, SOH, etc.) is required, so file paths or contents
 * that happen to contain such bytes cannot cause two different file maps to
 * serialise identically.
 */

import { createHash } from 'node:crypto';

/**
 * Length-prefix a list of strings into a single, unambiguously decodable
 * string. Format per element: `<length>:<element>` with no delimiter between
 * elements (the next element's length field starts immediately after the
 * previous element's bytes).
 */
export function lengthPrefixed(parts: readonly string[]): string {
  let out = '';
  for (const p of parts) {
    out += `${p.length}:${p}`;
  }
  return out;
}

/**
 * Canonical, collision-safe serialisation of a file map. Entries are ordered
 * by path; each path and content is emitted as its own length-prefixed element.
 */
export function canonicalize(files: Record<string, string>): string {
  const keys = Object.keys(files).sort();
  const parts: string[] = [];
  for (const k of keys) {
    parts.push(k);
    parts.push(files[k]);
  }
  return lengthPrefixed(parts);
}

/** SHA-256 hex digest of a UTF-8 string. */
export function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Deterministic SHA-256 (hex) checksum of a file map. */
export function checksumFiles(files: Record<string, string>): string {
  return sha256(canonicalize(files));
}

/**
 * Deterministic serialisation of an arbitrary JSON-like metadata value with
 * object keys sorted recursively, so two structurally-equal metadata objects
 * always serialise identically.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

/** Inputs whose integrity is bound into a snapshot checksum. */
export interface SnapshotIntegrityInput {
  id: string;
  environmentId: string;
  stateVersion: number;
  metadata: Record<string, unknown>;
  files: Record<string, string>;
}

/**
 * Integrity checksum for a snapshot. Binds the snapshot's identity (`id`),
 * owning environment, state-contract version, metadata and file content, so
 * tampering with any of those is detected on restore.
 */
export function snapshotIntegrityChecksum(input: SnapshotIntegrityInput): string {
  return sha256(
    lengthPrefixed([
      `v${input.stateVersion}`,
      input.id,
      input.environmentId,
      stableStringify(input.metadata),
      canonicalize(input.files),
    ])
  );
}

/** Total UTF-8 byte length of all file contents. */
export function totalSize(files: Record<string, string>): number {
  let total = 0;
  for (const content of Object.values(files)) {
    total += Buffer.byteLength(content, 'utf8');
  }
  return total;
}

/**
 * Canonical serialisation of the full snapshot payload whose integrity is
 * bound by {@link snapshotIntegrityChecksum}. This payload includes the
 * snapshot id, environment, state version, metadata and files — exactly the
 * fields covered by the integrity checksum. The encoding is the same
 * length-prefixed format used by the checksum, so `size` can be set to the
 * UTF-8 byte length of this payload.
 */
export function canonicalSnapshotPayload(input: SnapshotIntegrityInput): string {
  return lengthPrefixed([
    `v${input.stateVersion}`,
    input.id,
    input.environmentId,
    stableStringify(input.metadata),
    canonicalize(input.files),
  ]);
}

/** UTF-8 byte length of the canonical snapshot payload. */
export function snapshotPayloadSize(input: SnapshotIntegrityInput): number {
  return Buffer.byteLength(canonicalSnapshotPayload(input), 'utf8');
}