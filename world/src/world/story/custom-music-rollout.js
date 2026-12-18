import { CUSTOM_MUSIC_TRACKS } from './custom-music-catalog.js';
import { applyCareerRewards } from '../careers.js';
import { venueById } from '../venues.js';
import { DRIVABLE_LAYERS, WALKABLE_LAYERS, findPath, nearestNode } from '../game/nav-graph.js';
import { normalizeDirectorTake } from '../../act2-director-take.js';

export const CUSTOM_MUSIC_REWARD = Object.freeze({ cash: 400, reputation: 8 });
export const CUSTOM_MUSIC_STAGES = Object.freeze([
  { id: 'rehearse', label: 'Write / Rehearse', venue: 'studio-808',
    cues: [['Pick an arrangement', 'Verse → hook → verse', 'Cold open → verse → hook'],
      ['Rehearse the entrance', 'Count in for the first verse'], ['Run the hook', 'Mark your hook cue']] },
  { id: 'record', label: 'Record in the Studio 808 booth', venue: 'studio-808', minimum: 50 },
  { id: 'film', label: 'Film a location music video', venue: track => track.videoVenueId },
  { id: 'release', label: 'Drop on 98.7 Charlotte Heat & TGG Stream', venue: 'the-current',
    cues: [['Choose your on-air callout', 'Introduce the track on 98.7 Charlotte Heat'],
      ['This stays inside the game', 'Simulate release on 98.7 + TGG Stream']] },
  { id: 'perform', label: 'Perform live on stage', venue: track => track.stageVenueId, minimum: 50 },
]);
const complete = CUSTOM_MUSIC_STAGES.length;
const contextReady = context => context?.onFoot === true && context.inMission === false;

function trackState(save, id) {
  const tracks = save?.world?.customMusicRollout?.tracks;
  const state = tracks && Object.hasOwn(tracks, id) ? tracks[id] : null;
  return state && Number.isInteger(state.stage) && state.stage >= 0 && state.stage <= complete
    ? state : { stage: 0 };
}

export function customMusicTrackReleased(save, id) {
  return typeof id === 'string' && trackState(save, id).stage >= 4;
}

export function customMusicStep(track, index) {
  const stage = CUSTOM_MUSIC_STAGES[index];
  if (!track || !stage) return null;
  const venueId = typeof stage.venue === 'function' ? stage.venue(track) : stage.venue;
  const venue = venueById(venueId);
  if (!venue) return null;
  return {
    ...stage, venue, sceneId: 'scene-venue-' + venueId,
    // Studio 808's built walkable vocal booth surrounds the mic at x -9.7/z -6.4.
    point: stage.id === 'record' ? { x: -9.15, z: -5.4, radius: 1.05 } : venue.activity,
  };
}

export function customMusicActive(save, tracks = CUSTOM_MUSIC_TRACKS) {
  const track = tracks.find(row => row.id === save?.world?.customMusicRollout?.active);
  const stage = track ? trackState(save, track.id).stage : complete;
  const step = customMusicStep(track, stage);
  return step ? { track, stage, step } : null;
}

export function customMusicView(save, tracks = CUSTOM_MUSIC_TRACKS) {
  return tracks.map(track => {
    const stage = trackState(save, track.id).stage;
    const step = customMusicStep(track, stage);
    return { id: track.id, title: track.title, artist: track.artist, stage, step: step?.label,
      venue: step?.venue.name, active: track.id === save?.world?.customMusicRollout?.active,
      released: stage >= 4, completed: stage === complete };
  });
}

export function canRunCustomMusicStage(active, context) {
  if (!active || !contextReady(context) || context.sceneId !== active.step.sceneId ||
      !Number.isFinite(context.x) || !Number.isFinite(context.z)) return false;
  const point = active.step.point;
  return Math.hypot(point.x - context.x, point.z - context.z) <= point.radius;
}

function writeState(save, state, at) {
  return { ...save, modified: at, world: { ...save.world, customMusicRollout: state } };
}

export function trackCustomMusicRollout(save, id, context, tracks = CUSTOM_MUSIC_TRACKS, at = Date.now()) {
  if (!save?.profile?.id || !contextReady(context) || !tracks.some(track => track.id === id) ||
      trackState(save, id).stage === complete) return null;
  const state = save.world?.customMusicRollout || {};
  if (state.active === id) return save;
  return writeState(save, { ...state, active: id }, at);
}

/** Atomic one-stage settlement. Phone/navigation can never call this directly. */
export function advanceCustomMusicRollout(save, receipt, context, tracks = CUSTOM_MUSIC_TRACKS, at = Date.now()) {
  const active = customMusicActive(save, tracks);
  if (!save?.profile?.id || !active || receipt?.id !== active.track.id || receipt?.stage !== active.stage ||
      !canRunCustomMusicStage(active, context)) return null;
  const { cues, minimum } = active.step;
  let proof;
  if (cues) {
    const answers = receipt.answers;
    if (!Array.isArray(answers) || answers.length !== cues.length ||
        !answers.every((answer, index) => Number.isInteger(answer) && answer >= 0 && answer < cues[index].length - 1))
      return null;
    proof = answers.slice();
  } else if (minimum) {
    const { percent } = receipt.take || {};
    if (!Number.isFinite(percent) || percent < minimum || percent > 100) return null;
    proof = { percent };
  } else {
    const cut = normalizeDirectorTake(receipt.cut);
    if (!cut || cut.durationMs < 1000 || cut.format !== 'music') return null;
    proof = cut;
  }
  const state = save.world.customMusicRollout;
  const prior = trackState(save, receipt.id);
  const nextStage = active.stage + 1;
  const next = { stage: nextStage, choices: { ...prior.choices, [active.step.id]: proof } };
  if (active.step.id === 'release') next.releasedTo = ['98.7 Charlotte Heat', 'TGG Stream'];
  else if (prior.releasedTo) next.releasedTo = prior.releasedTo;
  const updated = writeState(save, { active: nextStage === complete ? null : receipt.id,
    tracks: { ...state.tracks, [receipt.id]: next } }, at);
  return nextStage === complete ? applyCareerRewards(updated, { ...CUSTOM_MUSIC_REWARD, at }) : updated;
}

/** Real district road/sidewalk nodes only. Missing paths remain unconnected. */
export function customMusicStreetRoute(graph, position, venue, driving, prior = null) {
  if (!graph || !position || !venue?.entrance) return null;
  const layers = driving ? DRIVABLE_LAYERS : WALKABLE_LAYERS;
  const node = nearestNode(graph, position, { layers })?.node;
  const goal = nearestNode(graph, venue.entrance, { layers })?.node;
  if (!node || !goal) return null;
  if (prior?.scene === graph && prior.venue === venue.id && prior.driving === driving && prior.from === node.id) return prior;
  const path = findPath(graph, node.id, goal.id, { walkable: layers });
  if (!path) return null;
  const points = path.nodes.map(id => graph.nodes[id]);
  const directions = points.map((point, i) => {
    const before = points[i - 1], after = points[i + 1];
    if (!before || !after) return null;
    const first = Math.atan2(point.x - before.x, point.z - before.z);
    const next = Math.atan2(after.x - point.x, after.z - point.z);
    const turn = Math.atan2(Math.sin(next - first), Math.cos(next - first));
    return Math.abs(turn) < 0.4 ? null : { point, label: turn > 0 ? 'Turn left' : 'Turn right' };
  });
  const upcoming = directions.find(Boolean);
  return { scene: graph, venue: venue.id, driving, from: node.id, points,
    guidance: upcoming ? upcoming.label + ' in ' + Math.round(Math.hypot(upcoming.point.x - position.x,
      upcoming.point.z - position.z)) + ' m'
      : path.length > 1 ? 'Continue toward ' + venue.name
      : driving ? 'Park and enter on foot' : 'Enter ' + venue.name };
}
