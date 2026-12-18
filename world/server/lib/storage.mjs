/**
 * TGG Storage — a local, content-addressed blob store behind a pluggable key
 * interface.
 *
 * Nothing here assumes the filesystem is unlimited: every write is checked
 * against a configured quota and the caller gets a real error when it is full.
 * Metadata (size, SHA-256, MIME type, version history) lives in one index file
 * that is replaced atomically, so a crash cannot leave a half-written index.
 *
 * Keys are logical names such as `living-city/assets/model.glb`, not paths.
 * They are normalised and validated before they touch the filesystem, which is
 * what keeps an upload from escaping the store.
 */
import {
  createHash,
  randomUUID,
} from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  promises as fs,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform, Writable } from 'node:stream';

const INDEX_VERSION = 1;
const MAX_VERSIONS = 10;

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

/** A logical storage key: no absolute paths, no `.`/`..`, no backslashes. */
export function normalizeStorageKey(key) {
  if (typeof key !== 'string' || !key.trim()) throw new Error('A storage key is required.');
  const value = key.replace(/^\/+/, '');
  if (value.includes('\\')) throw new Error(`Storage key "${key}" contains a backslash.`);
  if (value.length > 1024) throw new Error('Storage key is too long.');
  const segments = value.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error(`Storage key "${key}" is not a normalised path.`);
  }
  if (/[\u0000-\u001f]/.test(value)) throw new Error('Storage key contains a control character.');
  return segments.join('/');
}

const writeJsonAtomic = async (file, value) => {
  const temporary = `${file}.${randomUUID()}.tmp`;
  await fs.mkdir(dirname(file), { recursive: true });
  await fs.writeFile(temporary, JSON.stringify(value, null, 2));
  await fs.rename(temporary, file);
};

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
};

async function hashFile(file) {
  const hash = createHash('sha256');
  let size = 0;
  await pipeline(
    createReadStream(file),
    new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.length;
        hash.update(chunk);
        callback(null, chunk);
      },
    }),
    new Writable({ write(_chunk, _encoding, callback) { callback(); } }),
  );
  return { sha256: hash.digest('hex'), size };
}

export class LocalStorage {
  constructor({ dataDir, quotaBytes = 10 * 1024 ** 3 } = {}) {
    if (!dataDir) throw new Error('LocalStorage needs a dataDir.');
    this.dataDir = dataDir;
    this.root = join(dataDir, 'storage');
    this.objectsDir = join(this.root, 'objects');
    this.uploadsDir = join(this.root, 'uploads');
    this.indexFile = join(this.root, 'index.json');
    this.quotaBytes = quotaBytes;
    this.index = { version: INDEX_VERSION, files: {} };
    this.writeLock = Promise.resolve();
  }

  async init() {
    await fs.mkdir(this.objectsDir, { recursive: true });
    await fs.mkdir(this.uploadsDir, { recursive: true });
    this.index = await readJson(this.indexFile, { version: INDEX_VERSION, files: {} });
    if (!this.index.files) this.index.files = {};
    return this;
  }

  async saveIndex() {
    await writeJsonAtomic(this.indexFile, this.index);
  }

  /** Bytes currently stored, counting each deduplicated object once. */
  async usage() {
    let bytes = 0;
    let objects = 0;
    const entries = await fs.readdir(this.objectsDir).catch(() => []);
    for (const entry of entries) {
      if (!entry.endsWith('.blob')) continue;
      const stat = await fs.stat(join(this.objectsDir, entry)).catch(() => null);
      if (!stat) continue;
      objects += 1;
      bytes += stat.size;
    }
    return {
      bytes,
      objects,
      quotaBytes: this.quotaBytes,
      remainingBytes: Math.max(0, this.quotaBytes - bytes),
      files: Object.keys(this.index.files).length,
    };
  }

  entry(key) {
    return this.index.files[normalizeStorageKey(key)] || null;
  }

  async assertQuota(nextBytes) {
    const used = await this.usage();
    if (used.bytes + nextBytes > this.quotaBytes) {
      const error = new Error(`Storage quota exceeded: ${used.bytes} + ${nextBytes} over ${this.quotaBytes} bytes.`);
      error.code = 'TGG_QUOTA_EXCEEDED';
      throw error;
    }
  }

  objectPath(sha) {
    return join(this.objectsDir, `${sha}.blob`);
  }

  /** Serialise index commits so concurrent uploads cannot both pass the quota. */
  async serial(task) {
    const run = this.writeLock.then(task, task);
    this.writeLock = run.then(() => undefined, () => undefined);
    return run;
  }

  /** Move a verified temporary file into the content-addressed store. */
  async ingestTemporary(key, temporary, { size, sha256: digest, type = 'application/octet-stream' }) {
    return this.serial(async () => {
      const normalized = normalizeStorageKey(key);
      const object = this.objectPath(digest);
      if (!existsSync(object)) {
        await this.assertQuota(size);
        await fs.rename(temporary, object);
      } else {
        await fs.rm(temporary, { force: true });
      }
      const previous = this.index.files[normalized];
      const at = new Date().toISOString();
      const versions = previous
        ? [{ sha256: previous.sha256, size: previous.size, type: previous.type, at: previous.updatedAt }, ...(previous.versions || [])]
          .filter((version) => version.sha256 !== digest)
          .slice(0, MAX_VERSIONS)
        : [];
      this.index.files[normalized] = {
        key: normalized,
        sha256: digest,
        size,
        type,
        updatedAt: at,
        versions,
      };
      await this.saveIndex();
      return this.index.files[normalized];
    });
  }

  /** Store a buffer or stream under a logical key. */
  async put(key, body, { type = 'application/octet-stream', maxBytes = this.quotaBytes } = {}) {
    const temporary = join(this.uploadsDir, `${randomUUID()}.part`);
    const hash = createHash('sha256');
    let size = 0;
    const limit = Math.min(maxBytes, this.quotaBytes);
    const quotaBound = limit === this.quotaBytes;
    const tap = new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.length;
        if (size > limit) {
          const error = new Error(quotaBound
            ? `Upload exceeds the storage quota (${limit} bytes).`
            : `Upload exceeds the ${limit}-byte limit.`);
          error.code = quotaBound ? 'TGG_QUOTA_EXCEEDED' : 'TGG_UPLOAD_TOO_LARGE';
          callback(error);
          return;
        }
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    try {
      const source = Buffer.isBuffer(body) || typeof body === 'string'
        ? Readable.from([Buffer.from(body)])
        : body;
      await pipeline(source, tap, createWriteStream(temporary));
      return await this.ingestTemporary(key, temporary, { size, sha256: hash.digest('hex'), type });
    } catch (error) {
      await fs.rm(temporary, { force: true });
      throw error;
    }
  }

  async putFile(key, filePath, { type = 'application/octet-stream' } = {}) {
    const { sha256: digest, size } = await hashFile(filePath);
    const temporary = join(this.uploadsDir, `${randomUUID()}.part`);
    await fs.copyFile(filePath, temporary);
    return this.ingestTemporary(key, temporary, { size, sha256: digest, type });
  }

  async stat(key) {
    const entry = this.entry(key);
    if (!entry) return null;
    const object = this.objectPath(entry.sha256);
    if (!existsSync(object)) return null;
    return { ...entry, object };
  }

  async read(key, { start = 0, end = null } = {}) {
    const entry = await this.stat(key);
    if (!entry) return null;
    const options = { start };
    if (end != null) options.end = end;
    return { entry, stream: createReadStream(entry.object, options) };
  }

  /** Full-object stream for HTTP delivery; range maths lives in the server. */
  async createReadStream(key, options = {}) {
    const result = await this.read(key, options);
    return result ? { ...result } : null;
  }

  list(prefix = '') {
    const normalized = prefix ? normalizeStorageKey(prefix) : '';
    return Object.values(this.index.files)
      .filter((entry) => !normalized || entry.key === normalized || entry.key.startsWith(`${normalized}/`))
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  async remove(key) {
    const normalized = normalizeStorageKey(key);
    return this.serial(async () => {
      if (!this.index.files[normalized]) return false;
      delete this.index.files[normalized];
      await this.saveIndex();
      return true;
    });
  }

  async verify(key) {
    const entry = await this.stat(key);
    if (!entry) return { ok: false, reason: 'missing' };
    const { sha256: digest, size } = await hashFile(entry.object);
    return { ok: digest === entry.sha256, expected: entry.sha256, actual: digest, size, expectedSize: entry.size };
  }

  async createUpload({ key, size, sha256: digest, type = 'application/octet-stream' }) {
    const normalized = normalizeStorageKey(key);
    if (!Number.isInteger(size) || size < 0) throw new Error('Upload size must be a non-negative integer.');
    if (!/^[a-f0-9]{64}$/i.test(digest || '')) throw new Error('Upload sha256 must be a 64-character hex digest.');
    if (size > this.quotaBytes) {
      const error = new Error('Upload is larger than the whole storage quota.');
      error.code = 'TGG_QUOTA_EXCEEDED';
      throw error;
    }
    const id = randomUUID();
    const upload = {
      id, key: normalized, size, sha256: digest.toLowerCase(), type, offset: 0,
      createdAt: new Date().toISOString(), part: join(this.uploadsDir, `${id}.part`),
    };
    await fs.writeFile(upload.part, Buffer.alloc(0));
    await writeJsonAtomic(join(this.uploadsDir, `${id}.json`), upload);
    return upload;
  }

  async getUpload(id) {
    const upload = await readJson(join(this.uploadsDir, `${id}.json`), null);
    if (!upload) return null;
    const stat = await fs.stat(upload.part).catch(() => null);
    return { ...upload, offset: stat ? stat.size : upload.offset };
  }

  /** Append one chunk at the session's current offset; out-of-order chunks fail. */
  async appendUpload(id, chunk, { offset } = {}) {
    const upload = await this.getUpload(id);
    if (!upload) return null;
    const actual = upload.offset;
    if (offset != null && offset !== actual) {
      const error = new Error(`Chunk offset ${offset} does not match the upload offset ${actual}.`);
      error.code = 'TGG_OFFSET_MISMATCH';
      throw error;
    }
    if (actual + chunk.length > upload.size) {
      const error = new Error('Chunk would run past the declared upload size.');
      error.code = 'TGG_UPLOAD_TOO_LARGE';
      throw error;
    }
    await fs.appendFile(upload.part, chunk);
    const next = { ...upload, offset: actual + chunk.length };
    await writeJsonAtomic(join(this.uploadsDir, `${id}.json`), next);
    return next;
  }

  async completeUpload(id) {
    const upload = await this.getUpload(id);
    if (!upload) return null;
    const { sha256: digest, size } = await hashFile(upload.part);
    if (size !== upload.size) {
      const error = new Error(`Upload is ${size} bytes, expected ${upload.size}.`);
      error.code = 'TGG_SIZE_MISMATCH';
      throw error;
    }
    if (digest !== upload.sha256) {
      const error = new Error('Upload SHA-256 does not match the declared digest.');
      error.code = 'TGG_DIGEST_MISMATCH';
      throw error;
    }
    const stored = await this.ingestTemporary(upload.key, upload.part, { size, sha256: digest, type: upload.type });
    await fs.rm(join(this.uploadsDir, `${id}.json`), { force: true });
    return stored;
  }

  /**
   * Backup is a verified copy of the metadata and the objects, not a promise of
   * infinite retention: the destination must have room for the current usage.
   */
  async backup(destination) {
    const used = await this.usage();
    const target = join(destination, `tgg-storage-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await fs.mkdir(target, { recursive: true });
    await fs.cp(this.objectsDir, join(target, 'objects'), { recursive: true });
    await fs.cp(this.indexFile, join(target, 'index.json'));
    const manifest = {
      createdAt: new Date().toISOString(),
      bytes: used.bytes,
      objects: used.objects,
      files: used.files,
      indexSha256: sha256(await fs.readFile(this.indexFile)),
    };
    await writeJsonAtomic(join(target, 'manifest.json'), manifest);
    return { destination: target, manifest };
  }

  async restore(source) {
    const manifest = await readJson(join(source, 'manifest.json'), null);
    if (!manifest) throw new Error('Backup has no manifest.json.');
    const index = await fs.readFile(join(source, 'index.json'));
    if (sha256(index) !== manifest.indexSha256) throw new Error('Backup index does not match its manifest.');
    await fs.mkdir(this.objectsDir, { recursive: true });
    // Objects are content-addressed: overwriting one with the same digest is safe.
    await fs.cp(join(source, 'objects'), this.objectsDir, { recursive: true, force: true });
    await fs.writeFile(this.indexFile, index);
    this.index = JSON.parse(index.toString('utf8'));
    return { restored: true, manifest };
  }
}

export { sha256 as sha256Hex };
