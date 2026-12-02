/**
 * TGG Sandbox Manager — deterministic content addressing.
 *
 * Checksums are plain SHA-256 (hex) over a canonical serialisation of the
 * file map, so the same logical content always yields the same checksum
 * regardless of object key insertion order.
 */

import { createHash } from 'node:crypto';

const KEY_SEP = '\u0000';
const ENTRY_SEP = '\u0001';

/**
 * Produce a canonical string for a file map: entries sorted by path, with
 * path and content separated by a NUL byte and entries separated by SOH.
 * The separators cannot appear in normal file paths/contents in a way that
 * would create ambiguity for the text files this manager handles.
 */
export function canonicalize(files: Record<string, string>): string {
  return Object.keys(files)
    .sort()
    .map((k) => `${k}${KEY_SEP}${files[k]}`)
    .join(ENTRY_SEP);
}

/** SHA-256 hex digest of a UTF-8 string. */
export function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Deterministic SHA-256 (hex) checksum of a file map. */
export function checksumFiles(files: Record<string, string>): string {
  return sha256(canonicalize(files));
}

/** Total UTF-8 byte length of all file contents. */
export function totalSize(files: Record<string, string>): number {
  let total = 0;
  for (const content of Object.values(files)) {
    total += Buffer.byteLength(content, 'utf8');
  }
  return total;
}