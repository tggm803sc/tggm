import { describe, it, expect } from 'vitest';
import { canonicalize, sha256, checksumFiles, totalSize } from './checksum.js';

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

  it('canonicalize sorts entries by path', () => {
    expect(canonicalize({ b: '2', a: '1' })).toBe('a\u00001\u0001b\u00002');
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
});