import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM_MUSIC_TRACKS, normalizeCatalogAudioPath, validateCustomMusicCatalog } from '../src/world/story/custom-music-catalog.js';
import { advanceCustomMusicRollout, customMusicActive, customMusicStreetRoute, customMusicTrackReleased, customMusicView,
  trackCustomMusicRollout } from '../src/world/story/custom-music-rollout.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { buildNavigationGraph } from "../src/world/game/nav-graph.js";

const fixture = { id:'qa-only-tones', title:'Disposable QA tones', artist:'Synthetic test', audioFile:'Disposable QA tones.wav' };
const other = { id:'qa-other-tones', title:'Other synthetic test', audioFile:'Test.wav' };
const tracks = validateCustomMusicCatalog({ tracks:[fixture, other] });
const career = () => createCareerSave({ profile:{ id:'fixture', name:'Fixture Jordan', careerId:'artist', cash:120, reputation:0 }, now:1 }).save;
const foot = { onFoot:true, inMission:false };
const ready = (save) => {
  const active = customMusicActive(save, tracks);
  return { ...foot, sceneId:active.step.sceneId, ...active.step.point };
};
const record = { take:{ percent:75 } };
const film = { cut:{ version:1, durationMs:1250, title:'Disposable cut', format:'music', music:'silent',
  cues:[{ atMs:0, shot:'dolly-in', lighting:'natural', lens:'standard', azimuth:25 }] } };
const apply = (save, receipt, context = ready(save), id = fixture.id, stage = customMusicActive(save, tracks).stage) =>
  advanceCustomMusicRollout(save, { id, stage, ...receipt }, context, tracks, 1);

test('canonical file paths are relative, idempotent, and reject unsafe values', () => {
  assert.equal(tracks[0].audioPath, './audio/tgg-catalog/Disposable%20QA%20tones.wav');
  assert.equal(normalizeCatalogAudioPath(tracks[0].audioPath), tracks[0].audioPath);
  for (const bad of ['https://other/a.mp3','/audio/tgg-catalog/x.mp3','../x.mp3','/x.mp3','../audio/tgg-catalog/x.mp3',
    'audio/tgg-catalog/..%2Fx.mp3','audio/tgg-catalog/%252Fx.mp3','audio/tgg-catalog/x.mp3?query',
    'x.mp3#hash','foo\\x.mp3','foo.exe','\u0000x.mp3',' .hidden.mp3']) assert.equal(normalizeCatalogAudioPath(bad), null, bad);
});

test('invalid and duplicate entries cannot install a catalog row', () => {
  assert.equal(validateCustomMusicCatalog({ songs:[fixture] }).length, 0);
  assert.equal(validateCustomMusicCatalog([fixture,{ ...fixture, title:'Duplicate' }]).length, 0);
  assert.equal(validateCustomMusicCatalog([{ ...fixture,id:'constructor'}, { ...other,stageVenueId:'fake-scene'}]).length, 0);
  assert.equal(CUSTOM_MUSIC_TRACKS.length, 0, 'Node imports without Vite never ship test fixtures');
});

test('all five stages require the right venue, real credentials and order; ordinary Continue preserves per-track payouts', () => {
  const blank = career();
  const store = (() => {
    const map = new Map();
    return { getItem:key => map.get(key) ?? null, setItem:(key,v) => map.set(key,v) };
  })();
  assert.equal(trackCustomMusicRollout(blank, fixture.id, { ...foot, onFoot:false }, tracks), null);
  let save = trackCustomMusicRollout(blank, fixture.id, foot, tracks, 1);
  assert.equal(customMusicView(save, tracks)[0].stage, 0);
  assert.equal(apply(save, { answers:[1,0,0] }, { ...ready(save), onFoot:false }), null);
  assert.equal(apply(save, { answers:[1,0,0] }, { ...ready(save), inMission:true }), null);
  assert.equal(apply(save, { answers:[1,0,0] }, { ...ready(save), sceneId:'scene-neighborhood' }), null);
  assert.equal(apply(save, { answers:[1,0,0] }, { ...ready(save), x:1000 }), null);
  assert.equal(apply(save, { answers:[1,0,0] }, ready(save), fixture.id, 3), null);
  assert.equal(apply(save, { answers:[1,0] }), null);
  save = apply(save, { answers:[1,0,0] });
  assert.equal(customMusicActive(save, tracks).step.id, 'record');
  assert.equal(apply(save, { take:{ percent:49 } }), null);
  assert.equal(apply(save, record, { ...ready(save), x:0, z:-5.1 }), null, 'console is not booth');
  save = apply(save, record);
  assert.equal(apply(save, film, { ...ready(save), sceneId:'scene-venue-studio-808' }), null);
  assert.equal(apply(save, { cut:{ ...film.cut,durationMs:500 } }), null);
  save = apply(save, film);
  assert.equal(save.profile.cash, blank.profile.cash);
  assert.equal(customMusicTrackReleased(save, fixture.id), false);
  assert.equal(apply(save, { answers:[0] }), null, 'unconfirmed release');
  save = apply(save, { answers:[0,0] });
  assert.equal(customMusicTrackReleased(save, fixture.id), true);
  assert.equal(customMusicTrackReleased(save, other.id), false);
  assert.equal(save.profile.reputation, blank.profile.reputation);
  const saved = writeSave(save, store);
  assert.equal(saved.ok, true);
  save = loadSave(save.slot, store).save;
  assert.equal(customMusicActive(save, tracks).step.id, 'perform');
  const finishAt = ready(save);
  save = apply(save, record);
  assert.equal(save.profile.cash, blank.profile.cash + 400);
  assert.equal(save.profile.reputation, blank.profile.reputation + 8);
  assert.equal(advanceCustomMusicRollout(save, { id:fixture.id,stage:4,...record }, finishAt, tracks), null);
  assert.equal(trackCustomMusicRollout(save, fixture.id, foot, tracks), null);
  assert.equal(blank.world.customMusicRollout, undefined, 'input career untouched');
  save = trackCustomMusicRollout(save, other.id, foot, tracks);
  assert.equal(customMusicActive(save, tracks).stage, 0);
  assert.equal(customMusicView(save, tracks)[0].completed, true);
});

test('Meridian route follows authored corners and never invents a disconnected link', () => {
  const points = [{x:0,z:0},{x:0,z:4},{x:12,z:4}];
  const graph = buildNavigationGraph({ sidewalks:[{points,closed:false}],
    venues:[{id:'test-venue',entrance:points[2]}] });
  const venue = { id:'test-venue',name:'Test venue',entrance:points[2] };
  const route = customMusicStreetRoute(graph, points[0], venue, false);
  assert.deepEqual(route.points.map(({x,z})=>({x,z})), points);
  assert.equal(route.guidance, 'Turn left in 4 m', 'positive game heading is a left turn');
  assert.equal(customMusicStreetRoute(graph, points[0], venue, true), null, 'no authored road layer');
  const disconnected = buildNavigationGraph({ sidewalks:[
    {points:points.slice(0,2),closed:false}, {points:[{x:8,z:4},points[2]],closed:false},
  ] });
  assert.equal(customMusicStreetRoute(disconnected, points[0], venue, false), null);
});
