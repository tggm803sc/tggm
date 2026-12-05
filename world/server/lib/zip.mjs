/**
 * A deliberately small, strict ZIP reader for deployment archives.
 *
 * Deployment input is hostile until proven otherwise, so this reader accepts
 * only what a static TGG build needs: one disk, no encryption, stored or
 * raw-deflate entries, regular files and directories. It rejects traversal,
 * absolute paths, backslashes, symlinks, special files, duplicate paths,
 * oversized entries, suspicious compression ratios and CRC mismatches.
 *
 * The whole archive is bounded before any output is written. Extraction writes
 * into an empty staging directory only; the deployment engine decides whether
 * that staged tree becomes active.
 */
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

export const ZIP_LIMITS = Object.freeze({
  maxArchiveBytes: 256 * 1024 * 1024,
  maxEntries: 5000,
  maxFileBytes: 128 * 1024 * 1024,
  maxTotalBytes: 512 * 1024 * 1024,
  maxPathLength: 512,
  maxCompressionRatio: 2000,
});

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

export function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

const fail = (message) => { throw new Error(`ZIP rejected: ${message}`); };

function safeEntryPath(raw) {
  if (typeof raw !== 'string' || !raw) fail('empty entry name');
  if (raw.includes('\\')) fail(`backslash in "${raw}"`);
  if (raw.includes('\u0000') || /[\u0000-\u001f]/.test(raw)) fail('control character in entry name');
  if (raw.length > ZIP_LIMITS.maxPathLength) fail(`entry name longer than ${ZIP_LIMITS.maxPathLength} characters`);
  if (raw.startsWith('/') || /^[a-zA-Z]:/.test(raw)) fail(`absolute path "${raw}"`);
  const directory = raw.endsWith('/');
  const withoutSlash = directory ? raw.slice(0, -1) : raw;
  const normalized = withoutSlash.replace(/^(\.\/)+/, '');
  const segments = normalized.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    fail(`unsafe path "${raw}"`);
  }
  return { path: segments.join('/'), directory };
}

function readEntryData(buffer, entry) {
  const expectedSize = entry.uncompressedSize ?? entry.size;
  const compressed = buffer.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
  let data;
  if (entry.method === 0) {
    if (entry.compressedSize !== expectedSize) fail(`stored size mismatch for "${entry.path}"`);
    data = compressed;
  } else {
    try {
      data = inflateRawSync(compressed, { maxOutputLength: Math.max(1, expectedSize) });
    } catch {
      fail(`cannot inflate "${entry.path}" within its declared size`);
    }
  }
  if (data.length !== expectedSize) fail(`uncompressed size mismatch for "${entry.path}"`);
  if (crc32(data) !== entry.crc) fail(`CRC mismatch for "${entry.path}"`);
  return data;
}

function parseZip(buffer, limits) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('inspectZip needs a Buffer.');
  if (buffer.length > limits.maxArchiveBytes) fail(`archive exceeds ${limits.maxArchiveBytes} bytes`);

  let eocd = -1;
  const lowest = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= lowest; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD) { eocd = offset; break; }
  }
  if (eocd < 0) fail('end of central directory not found');
  const diskNumber = buffer.readUInt16LE(eocd + 4);
  const centralDisk = buffer.readUInt16LE(eocd + 6);
  const entriesOnDisk = buffer.readUInt16LE(eocd + 8);
  const entriesTotal = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== entriesTotal) fail('multi-disk archives are not supported');
  if (entriesTotal === 0xffff || centralOffset === 0xffffffff || centralSize === 0xffffffff) fail('ZIP64 is not supported');
  if (entriesTotal > limits.maxEntries) fail(`archive has more than ${limits.maxEntries} entries`);
  if (centralOffset + centralSize > buffer.length) fail('central directory is outside the archive');

  const entries = [];
  const seen = new Set();
  const seenFolded = new Set();
  let totalBytes = 0;
  let offset = centralOffset;
  for (let index = 0; index < entriesTotal; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL) fail('malformed central directory');
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const crc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const externalAttributes = buffer.readUInt32LE(offset + 38);
    const localOffset = buffer.readUInt32LE(offset + 42);
    if (offset + 46 + nameLength + extraLength + commentLength > buffer.length) fail('truncated central directory');
    if (flags & 0x0001 || flags & 0x0040) fail('encrypted archives are not supported');
    if (method !== 0 && method !== 8) fail(`unsupported compression method ${method}`);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    const safe = safeEntryPath(name);
    if (seen.has(safe.path) || seenFolded.has(safe.path.toLowerCase())) fail(`duplicate path "${safe.path}"`);
    seen.add(safe.path);
    seenFolded.add(safe.path.toLowerCase());

    const mode = (externalAttributes >>> 16) & 0xffff;
    const kind = mode & 0xf000;
    if (kind === 0xa000) fail(`symlink "${safe.path}" is not allowed`);
    if (kind && kind !== 0x8000 && kind !== 0x4000) fail(`special file "${safe.path}" is not allowed`);
    if (uncompressedSize > limits.maxFileBytes) fail(`"${safe.path}" exceeds the per-file size limit`);
    totalBytes += uncompressedSize;
    if (totalBytes > limits.maxTotalBytes) fail(`archive expands beyond ${limits.maxTotalBytes} bytes`);
    if (uncompressedSize > 1024 * 1024 && (compressedSize === 0 || uncompressedSize / compressedSize > limits.maxCompressionRatio)) {
      fail(`suspicious compression ratio for "${safe.path}"`);
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== LOCAL) fail(`missing local header for "${safe.path}"`);
    const localFlags = buffer.readUInt16LE(localOffset + 6);
    const localMethod = buffer.readUInt16LE(localOffset + 8);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    if (localFlags & 0x0001 || localFlags & 0x0040) fail('encrypted local headers are not supported');
    if (localMethod !== method) fail(`compression method mismatch for "${safe.path}"`);
    if (localOffset + 30 + localNameLength + localExtraLength > buffer.length) fail(`truncated local header for "${safe.path}"`);
    const localName = buffer.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString('utf8');
    if (localName !== name) fail(`local name mismatch for "${safe.path}"`);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + compressedSize > buffer.length) fail(`data outside archive for "${safe.path}"`);
    const entry = {
      path: safe.path,
      directory: safe.directory,
      size: uncompressedSize,
      compressedSize,
      crc,
      method,
      dataOffset,
    };
    // Validate the payload now, not after activation starts. This also catches
    // a bomb whose declared size is small but whose actual output is not.
    if (!safe.directory) readEntryData(buffer, entry);
    entries.push(entry);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset > centralOffset + centralSize) fail('central directory size mismatch');
  return {
    entries,
    entryCount: entries.length,
    files: entries.filter((entry) => !entry.directory).length,
    uncompressedBytes: entries.reduce((total, entry) => total + (entry.directory ? 0 : entry.size), 0),
    compressedBytes: entries.reduce((total, entry) => total + entry.compressedSize, 0),
    limits,
  };
}

function publicInspection(parsed) {
  return {
    ...parsed,
    entries: parsed.entries.map(({ dataOffset, ...entry }) => entry),
  };
}

/** Validate an archive without writing anything. */
export function inspectZip(buffer, { limits = ZIP_LIMITS } = {}) {
  return publicInspection(parseZip(buffer, limits));
}

/** Validate and extract an archive into a caller-owned empty staging directory. */
export async function extractZip(buffer, directory, { limits = ZIP_LIMITS } = {}) {
  const parsed = parseZip(buffer, limits);
  const written = [];
  for (const entry of parsed.entries) {
    const destination = join(directory, entry.path);
    const relative = entry.path.split('/');
    if (relative.some((segment) => segment === '..' || segment === '.')) fail(`unsafe extraction path "${entry.path}"`);
    if (entry.directory) {
      await fs.mkdir(destination, { recursive: true });
      continue;
    }
    await fs.mkdir(dirname(destination), { recursive: true });
    const data = readEntryData(buffer, entry);
    await fs.writeFile(destination, data, { flag: 'wx', mode: 0o644 });
    written.push({ path: entry.path, size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
  }
  return { inspection: publicInspection(parsed), files: written };
}

