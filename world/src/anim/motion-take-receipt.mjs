const FORMAT = 'tgg-motion-take-receipt';
const SOURCES = new Set(['mocap', 'imported-video']);
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const KEYS = ['format', 'version', 'clipId', 'source', 'rig', 'durationSeconds', 'fps', 'skeletalTracks', 'skeletalKeys', 'loop'];
const numberIn = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const intIn = (value, min, max) => Number.isInteger(value) && numberIn(value, min, max);

export function normalizeMotionTakeReceipt(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== KEYS.length ||
      KEYS.some((key) => !Object.hasOwn(value, key))) throw new Error('Use the metadata receipt created by the TGG animation timeline.');
  if (value.format !== FORMAT || value.version !== 1 || !SOURCES.has(value.source) || value.rig !== 'tgg' ||
      typeof value.clipId !== 'string' || !ID.test(value.clipId) || !numberIn(value.durationSeconds, 0.1, 600) ||
      !intIn(value.fps, 1, 120) || !intIn(value.skeletalTracks, 1, 128) ||
      !intIn(value.skeletalKeys, value.skeletalTracks, 200000) || typeof value.loop !== 'boolean') {
    throw new Error('Receipt has invalid baked motion metadata.');
  }
  return Object.fromEntries(KEYS.map((key) => [key, value[key]]));
}

export function motionTakeReceipt(clip) {
  if (!SOURCES.has(clip?.source) || !Array.isArray(clip.tracks)) throw new Error('Choose a baked motion take.');
  const tracks = clip.tracks.filter((track) => typeof track?.bone === 'string' && track.bone &&
    ['quaternion', 'position'].includes(track.path) && Array.isArray(track.keys) && track.keys.length);
  return normalizeMotionTakeReceipt({
    format: FORMAT,
    version: 1,
    clipId: clip.id,
    source: clip.source,
    rig: 'tgg',
    durationSeconds: Math.round(clip.duration * 10000) / 10000,
    fps: clip.fps,
    skeletalTracks: tracks.length,
    skeletalKeys: tracks.reduce((total, track) => total + track.keys.length, 0),
    loop: clip.loop === true,
  });
}

export function parseMotionTakeReceipt(text) {
  if (typeof text !== 'string' || text.length > 2048) throw new Error('Only a small metadata receipt can be imported.');
  let receipt;
  try { receipt = JSON.parse(text); } catch { throw new Error('Paste the complete JSON receipt from the timeline.'); }
  return normalizeMotionTakeReceipt(receipt);
}
