import { CINEMATIC_SEQUENCES } from '../../src/world/game/cinematic-sequences.js';

const cameraPath = 'world/src/world/game/cinematic-sequences.js';
const authoredShots = Object.values(CINEMATIC_SEQUENCES)
  .filter((sequence) => sequence.kind !== 'ident')
  .flatMap((sequence) => sequence.shots.flatMap((shot, index) => {
    if (!shot.camera?.pos || !shot.camera?.target) return [];
    return [Object.freeze({
      id: sequence.id + ':' + (index + 1),
      label: [sequence.title, sequence.subtitle, 'Shot ' + (index + 1), shot.title].filter(Boolean).join(' · '),
      source: cameraPath, sequenceId: sequence.id, shotNumber: index + 1,
      camera: Object.freeze({
        position: Object.freeze([...shot.camera.pos]),
        target: Object.freeze([...shot.camera.target]),
        fov: shot.camera.fov ?? null,
      }),
      authoredDuration: shot.duration,
    })];
  }));
export const CAMERA_REFERENCES = Object.freeze(authoredShots);
export const MAX_SHOTS = 16;

function bounded(input, min, max, field) {
  const value = input === '' || input == null ? NaN : Number(input);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(field + ' must be between ' + min + ' and ' + max + '.');
  return value;
}
function name(input, max, field) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('Enter a valid ' + field + '.');
  return value;
}
const ms = (value) => Math.round(value * 1_000);
export function makeTrack({ title, bpm }) {
  return Object.freeze({ title: name(title, 100, 'track title'), bpm: bounded(bpm, 40, 240, 'BPM') });
}
export function makeShot({ label, cameraId = '', beat, clipStart, clipLength }, track) {
  const cueBeat = bounded(beat, 1, 1024, 'Beat');
  const camera = cameraId === '' ? null : CAMERA_REFERENCES.find((entry) => entry.id === cameraId);
  if (cameraId !== '' && !camera) throw new Error('Choose an existing TGG camera reference or plan a new framing.');
  return Object.freeze({
    label: name(label, 100, 'shot name'),
    beat: cueBeat,
    timelineStartMs: ms((cueBeat - 1) * 60 / track.bpm),
    clipStartMs: ms(bounded(clipStart, 0, 1_800, 'Clip in-point')),
    durationMs: ms(bounded(clipLength, 0.1, 120, 'Clip length')),
    camera,
  });
}
export function footageFits(shot, media) {
  return Boolean(media?.playable && Number.isFinite(media.duration)
    && ms(media.duration) >= shot.clipStartMs + shot.durationMs);
}
export function compileApprovedCut({ track, shots, soundtrack = null }) {
  if (!track) throw new Error('Start by setting the track and tempo.');
  const clean = shots.filter((row) => row.approved && footageFits(row.shot, row.media))
    .map(({ shot, media }) => ({
      ...shot, sourceFile: name(media.filename, 255, 'footage filename'),
    }))
    .sort((a, b) => a.timelineStartMs - b.timelineStartMs);
  if (!clean.length) throw new Error('Approve a playable take before exporting.');
  for (let i = 1; i < clean.length; i += 1) {
    const last = clean[i - 1];
    if (last.timelineStartMs + last.durationMs > clean[i].timelineStartMs) {
      throw new Error('Approved takes overlap. Remove one or move its cue before exporting.');
    }
  }
  const last = clean.at(-1);
  if (soundtrack?.duration && Number.isFinite(soundtrack.duration) && last.timelineStartMs + last.durationMs > ms(soundtrack.duration)) {
    throw new Error('An approved take extends past the selected soundtrack.');
  }
  return {
    format: 'tgg.music-video-edit-plan.v1',
    track: { ...track, sourceFile: soundtrack?.filename || null, durationMs: Number.isFinite(soundtrack?.duration) ? ms(soundtrack.duration) : null },
    cuts: clean,
    excludedCount: shots.length - clean.length,
    output: 'editorial handoff only; media and rendered video not included',
  };
}
