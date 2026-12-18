/**
 * Export integrity manifests (W4-38).
 *
 * Every export document can carry a small manifest — algorithm, version, byte
 * count and SHA-256 — computed over a canonical JSON form of the document without
 * its own `integrity` field. Canonicalising sorts object keys, so re-serialising
 * a document a different way still verifies, while any change to a value does
 * not. Readers on hosts without `crypto.subtle` get a clear error instead of a
 * silent weaker hash.
 */

export const INTEGRITY_ALGORITHM = 'sha256';
export const INTEGRITY_VERSION = 1;

/** JSON with sorted object keys and JSON's own undefined/array rules. */
export function canonicalJSON(value) {
  const canon = (input) => {
    if (input === null || input === undefined) return 'null';
    if (typeof input !== 'object') return JSON.stringify(input);
    if (Array.isArray(input)) return `[${input.map(canon).join(',')}]`;
    const entries = Object.keys(input)
      .filter((key) => input[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canon(input[key])}`);
    return `{${entries.join(',')}}`;
  };
  return canon(value);
}

function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 of a canonical document (or of a string, unchanged). */
export async function sha256Hex(input) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('SHA-256 is not available in this host.');
  const text = typeof input === 'string' ? input : canonicalJSON(input);
  return toHex(await subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/**
 * Manifest for a document, excluding any existing `integrity` field so a
 * re-stamped document verifies against the same hash.
 */
export async function integrityManifest(document, { digest = sha256Hex } = {}) {
  const { integrity, ...rest } = document || {};
  const canonical = canonicalJSON(rest);
  return {
    algorithm: INTEGRITY_ALGORITHM,
    version: INTEGRITY_VERSION,
    bytes: byteLength(canonical),
    hash: await digest(canonical),
  };
}

/** Copy of `document` with its manifest attached; the input is not mutated. */
export async function withIntegrity(document, options) {
  return { ...document, integrity: await integrityManifest(document, options) };
}

/**
 * Check a document against its manifest. A document without one is allowed
 * (older exports predate W4-38); an unsupported algorithm or any mismatch is a
 * refusal with a stable code. Hashing errors from the host propagate.
 */
export async function verifyIntegrity(document, { digest = sha256Hex } = {}) {
  const stamp = document?.integrity;
  if (!stamp) return { ok: true, status: 'absent', message: 'No integrity manifest.' };
  if (stamp.algorithm !== INTEGRITY_ALGORITHM || stamp.version !== INTEGRITY_VERSION) {
    return {
      ok: false,
      status: 'unsupported',
      code: 'integrity.unsupported',
      message: `Unsupported integrity manifest ${stamp.algorithm || '?'} v${stamp.version ?? '?'}; this studio verifies ${INTEGRITY_ALGORITHM} v${INTEGRITY_VERSION}.`,
    };
  }
  const expected = await integrityManifest(document, { digest });
  if (expected.hash !== stamp.hash || expected.bytes !== stamp.bytes) {
    return {
      ok: false,
      status: 'mismatch',
      code: 'integrity.mismatch',
      message: 'The document does not match its integrity manifest.',
    };
  }
  return { ok: true, status: 'verified', hash: stamp.hash };
}
