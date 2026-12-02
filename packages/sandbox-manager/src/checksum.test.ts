import { describe, it, expect } from 'vitest';
import {
  canonicalize,
  lengthPrefixed,
  sha256,
  checksumFiles,
  stableStringify,
  snapshotIntegrityChecksum,
  totalSize,
} from './checksum.js';

describe('checksums', () => {
  it('sha256 matches the known digest of "abc"', () => {
    // FIPS 180-4 test vector.
    expect(sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('checksum is deterministic regardless of key order', () => {
    const a = { b: '2', a: '1' };
    const b = { a: '1', b: '2' };
    expect(checksumFiles(a)).toBe(checksumFiles(b));
  });

  it('different content yields a different checksum', () => {
    expect(checksumFiles({ a: '1' })).not.toBe(checksumFiles({ a: '2' }));
  });

  it('canonicalize sorts entries by path and length-prefixes every element', () => {
    // keys sorted a,b -> elements "a","1","b","2" -> "1:a1:11:b1:2"
    expect(canonicalize({ b: '2', a: '1' })).toBe('1:a1:11:b1:2');
  });

  it('lengthPrefixed emits "<len>:<value>" with no separators', () => {
    expect(lengthPrefixed(['a', 'bb'])).toBe('1:a2:bb');
    expect(lengthPrefixed([])).toBe('');
  });

  it('totalSize counts utf8 bytes', () => {
    expect(totalSize({ a: 'abc' })).toBe(3);
    // '€' is 3 bytes in UTF-8.
    expect(totalSize({ a: '€' })).toBe(3);
    expect(totalSize({})).toBe(0);
  });

  it('empty file map has a stable checksum', () => {
    expect(checksumFiles({})).toBe(sha256(''));
  });

  // --- Adversarial collision tests (fix 2) ---------------------------------
  // Under the previous NUL/SOH separator scheme these two distinct maps
  // serialised identically. The length-prefixed encoding must keep them apart.
  it('is collision-safe against separator bytes inside content', () => {
    const a = { a: 'x\u0001b\u0000y' }; // one file whose content embeds SOH+NUL
    const b = { a: 'x', b: 'y' }; // two files
    expect(canonicalize(a)).not.toBe(canonicalize(b));
    expect(checksumFiles(a)).not.toBe(checksumFiles(b));
  });

  it('is collision-safe against separator bytes inside paths', () => {
    const a = { 'a\u0001b\u0000c': 'd' };
    const b = { a: 'b\u0001c\u0000d' };
    expect(canonicalize(a)).not.toBe(canonicalize(b));
    expect(checksumFiles(a)).not.toBe(checksumFiles(b));
  });

  it('is collision-safe against length-digit ambiguity', () => {
    // A naive "len:value" scheme without exact lengths could confuse these.
    const a = { '1:a': '2' };
    const b = { a: '1:2' };
    expect(canonicalize(a)).not.toBe(canonicalize(b));
    expect(checksumFiles(a)).not.toBe(checksumFiles(b));
  });

  it('produces unique canonical forms across a mixed corpus', () => {
    const corpus = [
      { a: 'x\u0001b\u0000y' },
      { a: 'x', b: 'y' },
      { 'a\u0001b\u0000c': 'd' },
      { a: 'b\u0001c\u0000d' },
      { '1:a': '2' },
      { a: '1:2' },
      {},
      { a: '' },
    ];
    const forms = corpus.map((c) => canonicalize(c));
    expect(new Set(forms).size).toBe(forms.length);
    const sums = corpus.map((c) => checksumFiles(c));
    expect(new Set(sums).size).toBe(sums.length);
  });

  // --- Snapshot integrity binding (fix 4) ----------------------------------
  describe('stableStringify', () => {
    it('sorts object keys recursively', () => {
      expect(stableStringify({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    });
    it('handles arrays and primitives', () => {
      expect(stableStringify([3, 1, 2])).toBe('[3,1,2]');
      expect(stableStringify('x')).toBe('"x"');
      expect(stableStringify(null)).toBe('null');
    });
  });

  describe('snapshotIntegrityChecksum', () => {
    const base = {
      id: 'snap-1',
      environmentId: 'env-1',
      stateVersion: 1,
      metadata: { k: 'v' },
      files: { 'a.ts': 'a' },
    };

    it('is deterministic', () => {
      expect(snapshotIntegrityChecksum(base)).toBe(snapshotIntegrityChecksum({ ...base }));
    });

    it('changes when the snapshot id changes', () => {
      expect(snapshotIntegrityChecksum({ ...base, id: 'snap-2' })).not.toBe(
        snapshotIntegrityChecksum(base)
      );
    });

    it('changes when the state version changes', () => {
      expect(snapshotIntegrityChecksum({ ...base, stateVersion: 2 })).not.toBe(
        snapshotIntegrityChecksum(base)
      );
    });

    it('changes when metadata changes', () => {
      expect(snapshotIntegrityChecksum({ ...base, metadata: { k: 'w' } })).not.toBe(
        snapshotIntegrityChecksum(base)
      );
    });

    it('changes when files change', () => {
      expect(snapshotIntegrityChecksum({ ...base, files: { 'a.ts': 'b' } })).not.toBe(
        snapshotIntegrityChecksum(base)
      );
    });

    it('changes when the environment changes', () => {
      expect(snapshotIntegrityChecksum({ ...base, environmentId: 'env-2' })).not.toBe(
        snapshotIntegrityChecksum(base)
      );
    });
  });
});