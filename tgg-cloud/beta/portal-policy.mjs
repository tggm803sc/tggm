import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { safeFilename } from '../cloudflare/src/security.mjs';

export const TRACKS = Object.freeze({
  internal: 'Internal',
  'closed-beta': 'Closed Beta',
  'public-preview': 'Public Preview',
});
export const MAX_ARTIFACT_BYTES = 25 * 1024 * 1024; // Existing Cloudflare shelf limit.
export const MAX_LOCAL_ARTIFACT_BYTES = 64 * 1024 * 1024;
export const MAX_TESTERS = 1000;
export const MAX_CRASHES = 1000;
export const CRASH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const MAX_INVITES = 250;
export const CRASH_KINDS = Object.freeze(['runtime-error', 'unhandled-rejection', 'webgl-context-lost']);
export const DIGEST = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SCRYPT_FORMAT = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const SCRYPT_PARAMS = { cost: 32768, blockSize: 8, parallelization: 1, maxmem: 64 * 1024 * 1024 };
const derive = promisify(scrypt);
export const sha256 = (input) => createHash('sha256').update(input).digest('hex');
export const hasTrack = (key) => typeof key === 'string' && Object.hasOwn(TRACKS, key);
const credit = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
export const validTesterName = (name) => typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(name);
export const validPassword = (password) => typeof password === 'string' && password.length >= 12 && Buffer.byteLength(password) <= 128;
export const validInvite = (invite) => typeof invite === 'string' && /^[A-Za-z0-9_-]{43}$/.test(invite);
export const validRelease = (key) => typeof key === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/.test(key);

export async function hashPassword(password) {
  if (!validPassword(password)) throw new Error('Password must be 12–128 bytes/characters (UTF-8 maximum 128 bytes).');
  const salt = randomBytes(16);
  const hash = await derive(password, salt, 32, SCRYPT_PARAMS);
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}
export async function checkPassword(password, stored) {
  const match = SCRYPT_FORMAT.exec(stored ?? '');
  if (!validPassword(password) || !match) return false;
  const actual = await derive(password, Buffer.from(match[1], 'hex'), 32, SCRYPT_PARAMS);
  return timingSafeEqual(actual, Buffer.from(match[2], 'hex'));
}
export const equalDigest = (left, right) => DIGEST.test(left ?? '') && DIGEST.test(right ?? '') &&
  timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));

export function normalizeConfig(value, now = Date.now()) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Beta manifest object required.');
  const hashes = value.trackPasswordHashes ?? {};
  if (Object.keys(hashes).some((id) => !['internal', 'closed-beta'].includes(id) || !SCRYPT_FORMAT.test(hashes[id])))
    throw new Error('Invalid track password hash.');
  const entries = value.invites ?? [];
  if (!Array.isArray(entries) || entries.length > MAX_INVITES) throw new Error('Invalid invite inventory.');
  const invites = new Map();
  for (const item of entries) {
    const exp = Date.parse(item?.expiresAt);
    if (!item || !['internal', 'closed-beta'].includes(item.track) || !Object.hasOwn(hashes, item.track) ||
        !DIGEST.test(item.digest ?? '') || invites.has(item.digest) || !Number.isFinite(exp) ||
        exp > now + 31 * 24 * 60 * 60 * 1000) throw new Error('Invalid invite definition.');
    invites.set(item.digest, { track: item.track, exp });
  }
  const builds = value.releases ?? [];
  if (!Array.isArray(builds) || builds.length > 100) throw new Error('Invalid release inventory.');
  const releases = new Map();
  const assignedArtifactIDs = new Set();
  for (const item of builds) {
    const shelf = item?.artifact;
    const artifactSource = shelf?.source ?? 'cloudflare-shelf';
    const sizeLimit = artifactSource === 'local-staging' ? MAX_LOCAL_ARTIFACT_BYTES : MAX_ARTIFACT_BYTES;
    if (!item || !validRelease(item.id) || releases.has(item.id) || !hasTrack(item.track) ||
        (item.track !== 'public-preview' && !Object.hasOwn(hashes, item.track)) ||
        !credit(item.title, 100) || !/^[a-f0-9]{40}$/.test(item.commit ?? '') ||
        !Array.isArray(item.changelog) || item.changelog.length > 10 || item.changelog.some((line) => !credit(line, 300)) ||
        !shelf || !['cloudflare-shelf', 'local-staging'].includes(artifactSource) || !UUID.test(shelf.id ?? '') || assignedArtifactIDs.has(shelf.id) || !credit(shelf.filename, 100) ||
        safeFilename(shelf.filename) !== shelf.filename || !/\.zip$/i.test(shelf.filename) ||
        !DIGEST.test(shelf.sha256 ?? '') || !Number.isSafeInteger(shelf.bytes) ||
        shelf.bytes < 1 || shelf.bytes > sizeLimit) throw new Error('Invalid beta release or private shelf receipt.');
    assignedArtifactIDs.add(shelf.id);
    releases.set(item.id, {
      id: item.id, track: item.track, title: item.title.trim(), commit: item.commit,
      changelog: item.changelog.map((line) => line.trim()),
      artifact: { id: shelf.id, filename: shelf.filename, sha256: shelf.sha256, bytes: shelf.bytes, source: artifactSource },
    });
  }
  return { hashes: { ...hashes }, invites, releases };
}

export function readableRelease(item, session) {
  // A Closed Beta session does not imply access to another protected track.
  return item && (item.track === 'public-preview' || session?.track === item.track);
}
