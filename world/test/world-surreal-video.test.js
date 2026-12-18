import test from 'node:test';
import assert from 'node:assert/strict';
import {
  judgeVideoCue, qualifiesForVideo, readTrackVideoHype, readVideoDrops, readVideoHype,
  scoreSurrealVideo, settleSurrealVideo, VIDEO_MAX_HYPE, VIDEO_STAGES, videoCueAt,
} from '../src/world/surreal-video.js';
import { createCareerSave, defaultStorage, loadSave, writeSave } from '../src/world/save.js';
import { dailyGross, releaseTrack } from '../src/world/releases.js';
import { equipStreetballGear, readStreetballMerch, withStreetballGearAppearance } from '../src/world/streetball-merch.js';

const [highway, turntable] = VIDEO_STAGES;
const cut = (stage, hits = Array(stage.cues.length).fill(2)) => ({ stageId: stage.id, hits });
const master = (id, grade = 'S', percent = 97) =>
  ({ id, title: id, grade, percent, audience: 212, status: 'unreleased', payout: 0 });
function career(...tracks) {
  const { save } = createCareerSave({ now: 10, profile: { id: 'surreal-video-qa', name: 'Jordan', cash: 800, careerId: 'producer', avatar: {} } });
  return { ...save, world: { ...save.world, music: { tracks, count: tracks.length }, hour: 20, day: 3 } };
}

test('video requires a qualified Studio master, and a 2nd cut cannot overwrite it', () => {
  assert.equal(qualifiesForVideo({ grade: 'A', percent: 81 }), false);
  assert.equal(qualifiesForVideo({ grade: 'A', percent: 82 }), true);
  assert.equal(qualifiesForVideo({ grade: 'B', percent: 100 }), false);
  assert.equal(qualifiesForVideo({ grade: 'S', percent: Infinity }), false);
  const save = career(master('lead'), master('rough', 'B', 75), master('other'));
  assert.equal(settleSurrealVideo(save, { trackId: 'rough', result: cut(highway) }).save, save);
  assert.equal(settleSurrealVideo(save, { trackId: 'missing', result: cut(highway) }).save, save);
  const settled = settleSurrealVideo(save, { trackId: 'lead', result: cut(highway), at: 250 });
  assert.equal(settled.ok, true);
  assert.equal(settled.hype, VIDEO_MAX_HYPE);
  assert.equal(settled.dropId, highway.rewardId);
  assert.equal(settled.save.world.music.tracks[1], save.world.music.tracks[1]);
  assert.equal(settled.save.world.music.tracks[2], save.world.music.tracks[2]);
  assert.equal(readVideoHype(settled.save, 'lead'), VIDEO_MAX_HYPE);
  assert.equal(readVideoHype(settled.save, 'rough'), 0);
  assert.equal(readTrackVideoHype(settled.save.world.music.tracks[0]), VIDEO_MAX_HYPE);
  const replay = settleSurrealVideo(settled.save, { trackId: 'lead', result: cut(turntable) });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.save, settled.save);
});

test('timestamps and cue identity determine the score; incomplete, cancelled, off-time and corrupt runs cannot award', () => {
  const at = videoCueAt(highway, 0);
  assert.equal(judgeVideoCue(highway, 0, 'left', at), 2);
  assert.equal(judgeVideoCue(highway, 0, 'left', at + highway.windowMs), 1);
  assert.equal(judgeVideoCue(highway, 0, 'left', at + highway.windowMs + 1), null);
  assert.equal(judgeVideoCue(highway, 0, 'beat', at), null);
  assert.equal(judgeVideoCue(highway, 0, 'left', NaN), null);
  assert.notDeepEqual(highway.cues, turntable.cues);
  assert.equal(scoreSurrealVideo(null), null);
  assert.equal(scoreSurrealVideo(cut(highway, [2, 2])), null);
  assert.equal(scoreSurrealVideo(cut(highway, [2, 2, 2, 2, 2, 2, 2, 3])), null);
  assert.equal(scoreSurrealVideo(cut(highway, Array(8))), null);
  assert.equal(scoreSurrealVideo({ stageId: '__proto__', hits: Array(8).fill(2) }), null);
  const save = career(master('lead'));
  assert.equal(settleSurrealVideo(save, { trackId: 'lead', result: null }).save, save);
  assert.equal(settleSurrealVideo(save, { trackId: 'lead', result: cut(highway, Array(8).fill(0)) }).save, save);
  assert.equal(readTrackVideoHype({ ...master('bad'), video: { stageId: highway.id, hype: 500, score: 100 } }), 0);
});

test('one cut can add bounded hype without cash, audience, clock, career/story or royalty changes', () => {
  const save = career(master('lead'));
  const result = cut(turntable, [2, 2, 1, 1, 0, 0, 0, 0]);
  const finished = settleSurrealVideo(save, { trackId: 'lead', result });
  assert.equal(finished.ok, true);
  assert.equal(finished.hype, 15);
  assert.equal(finished.dropId, null);
  assert.deepEqual([...readVideoDrops(finished.save)], []);
  assert.equal(finished.save.profile, save.profile);
  assert.equal(finished.save.progress, save.progress);
  assert.equal(finished.save.world.story, save.world.story);
  assert.equal(finished.save.world.hour, save.world.hour);
  assert.equal(finished.save.world.day, save.world.day);
  const track = finished.save.world.music.tracks[0];
  assert.equal(track.audience, 212);
  assert.equal(track.status, 'unreleased');
  assert.equal(dailyGross(track, { day: 5 }), 0);
  const vanilla = releaseTrack(save, { trackId: 'lead', channel: 'independent', day: 3 });
  const videoRelease = releaseTrack(finished.save, { trackId: 'lead', channel: 'independent', day: 3 });
  assert.equal(dailyGross(vanilla.track, { day: 4 }), dailyGross(videoRelease.track, { day: 4 }));
  assert.equal(readVideoHype(videoRelease.save, 'lead'), 15);
  result.hits[0] = 0;
  assert.equal(readVideoHype(finished.save, 'lead'), 15);
});

test('earned looks equip on existing wardrobe pipeline and survive real save-slot Continue', () => {
  const fresh = career(master('lead'), master('next'));
  assert.equal(equipStreetballGear(fresh, highway.rewardId).ok, false);
  assert.equal(equipStreetballGear(fresh, turntable.rewardId).ok, false);
  const video = settleSurrealVideo(fresh, { trackId: 'lead', result: cut(highway) }).save;
  const extra = settleSurrealVideo(video, { trackId: 'next', result: cut(turntable) }).save;
  const apparel = equipStreetballGear(extra, highway.rewardId);
  const sneakers = equipStreetballGear(apparel.save, turntable.rewardId);
  assert.equal(sneakers.ok, true);
  const storage = defaultStorage();
  assert.equal(writeSave(sneakers.save, storage).ok, true);
  const restored = loadSave('slot-1', storage);
  assert.equal(restored.ok, true);
  assert.equal(readVideoHype(restored.save, 'lead'), VIDEO_MAX_HYPE);
  assert.deepEqual(readStreetballMerch(restored.save).equipped, { apparel: highway.rewardId, sneakers: turntable.rewardId });
  assert.deepEqual(restored.save.profile.avatar, fresh.profile.avatar);
  assert.deepEqual(withStreetballGearAppearance(restored.save.profile.avatar, restored.save).streetballGear, {
    jacketColor: '#6d1b71', jacketTrim: '#ffd98d', sneakerColor: '#29729c', soleColor: '#e1f8ff',
  });
});
