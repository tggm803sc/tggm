/** Offline fictional city feed. Real releases still live in the music catalog. */
export const I77_TREND_MPS = 140 * 0.44704;
const LIMIT = 24;
const ID = /^[a-zA-Z0-9:_-]{1,100}$/;
const THEMES = Object.freeze({
  release: ['Mila Makes Cuts', 'Studio 808', 'New release', 'The hook is already stuck in my head.', 34],
  cypher: ['Laney on the Block', 'Cypher Plaza', 'Cypher win', 'The whole circle caught that last reply.', 18],
  court: ['Chester Courtside', 'Pickup courts', '3v3 win', 'Get the next three ready. They earned that one.', 14],
  highway: ['Queen City Watch', 'I-77', 'I-77 speed milestone', 'Keep the speed in the game. The clip is all over the city.', 10],
});
const clean = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 96) : '';
const integer = (value, max) => Number.isFinite(value) ? Math.max(0, Math.min(max, Math.trunc(value))) : 0;
const rank = score => Math.max(1, 100 - Math.floor(Math.sqrt(score) * 4));
const decay = (score, days) => Math.max(0, score - Math.max(0, days) * 7);

export function readWorldReactions(save, day = save?.world?.day) {
  const raw = save?.world?.socialReactions || {};
  const dayNow = integer(day, 1e6);
  const seen = new Set();
  const posts = [];
  for (const value of Array.isArray(raw.posts) ? raw.posts.slice(0, LIMIT * 2) : []) {
    const theme = Object.hasOwn(THEMES, value?.kind) && THEMES[value.kind];
    const detail = clean(value?.detail);
    if (!theme || typeof value.id !== 'string' || !ID.test(value.id) || !detail || seen.has(value.id)) continue;
    seen.add(value.id);
    const [author, place, title, comment] = theme;
    const oldRank = integer(value.oldRank, 100) || 100;
    const newRank = integer(value.newRank, 100) || 100;
    posts.push({ id: value.id, kind: value.kind, detail, day: integer(value.day, 1e6),
      oldRank, newRank, author, place: clean(value.place) || place, title, comment });
    if (posts.length === LIMIT) break;
  }
  return {
    posts,
    seen: Array.isArray(raw.seen) ? [...new Set(raw.seen.slice(-96).filter(id => typeof id === 'string' && ID.test(id)))] : [],
    score: decay(integer(raw.score, 750), dayNow - integer(raw.day, 1e6)),
    highwayPosted: raw.highwayPosted === true,
    day: Math.max(dayNow, integer(raw.day, 1e6)),
  };
}

export function addWorldReaction(save, {kind, id, detail, place, day = save?.world?.day} = {}) {
  if (!save?.world || !Object.hasOwn(THEMES, kind) || typeof id !== 'string' || !ID.test(id) || !clean(detail)) return save;
  const state = readWorldReactions(save, day);
  if (state.seen.includes(id) || state.posts.some(post => post.id === id) || (kind === 'highway' && state.highwayPosted)) return save;
  const score = Math.min(750, state.score + THEMES[kind][4]);
  const post = {kind, id, detail: clean(detail), place: clean(place), day: state.day,
    oldRank: rank(state.score), newRank: rank(score)};
  return {...save, world: {...save.world, socialReactions: {...state, score,
    highwayPosted: state.highwayPosted || kind === 'highway',
    posts: [post, ...state.posts].slice(0, LIMIT), seen: [...state.seen, id].slice(-96),
  }}};
}

export function recordReleasedTracks(previous, next) {
  const tracks = value => Array.isArray(value?.world?.music?.tracks) ? value.world.music.tracks : [];
  const known = new Set(tracks(previous).filter(t => t?.status === 'released').map(t => t.id));
  return tracks(next).reduce((save, track) => track?.status === 'released' && !known.has(track.id)
    ? addWorldReaction(save, {kind:'release', id:'release:'+track.id, detail:track.title, day:track.release?.day}) : save, next);
}

export function recordCypherWin(previous, next, radio) {
  for (const city of ['chester','charlotte']) {
    const old = previous?.world?.act2Radio;
    const serial = radio?.lastSerial?.[city];
    const result = radio?.cities?.[city];
    if (Number.isSafeInteger(serial) && serial > (old?.lastSerial?.[city] || 0)
        && result?.wins === (old?.cities?.[city]?.wins || 0) + 1) {
      next = addWorldReaction(next, {kind:'cypher', id:`cypher:${city}:${serial}`,
        place:city === 'charlotte' ? 'Charlotte' : 'Chester',
        detail:`Jordan won ${integer(result.lastScore,138)}–${integer(result.lastOpponent,138)}`});
    }
  }
  return next;
}

export function recordPickupWin(save, game) {
  const stats = game?.result?.stats;
  if (game?.phase !== 'finished' || game?.mode !== '3v3' || !game.result?.won ||
      !['shots','passes','breakers','steals'].some(key => stats?.[key] > 0)) return save;
  return addWorldReaction(save,{kind:'court',id:'pickup:'+game.id,
    place:game.courtId === 'chester' ? 'Chester Park' : 'West End',
    detail:`Jordan’s team won ${integer(game.result.score?.home,100)}–${integer(game.result.score?.away,100)}`});
}

// Only the center of the paved northbound through lanes, after the ramp
// and before the Charlotte handoff. This is virtual in-game vehicle tuning.
export function isI77TrendZone({sceneId,position} = {}) {
  return sceneId === 'scene-corridor' && position?.x >= 1.6 && position.x <= 12.4 &&
    position?.z >= 115 && position.z <= 930 &&
    (!Number.isFinite(position.heading) || Math.cos(position.heading) >= .85);
}

export function i77VortexTouringSpec(spec,vehicle,event) {
  if (vehicle?.id !== 'sports-coupe' || vehicle.tuning?.ecu !== 'touring-ecu' ||
      !isI77TrendZone(event)) return spec;
  return {...spec, maxSpeed:64, maxSteer:Math.min(spec.maxSteer,.36)};
}

export function recordI77Milestone(save, {sceneId,speed,position,day} = {}) {
  if (!isI77TrendZone({sceneId,position}) || !Number.isFinite(speed) || speed < I77_TREND_MPS) return save;
  return addWorldReaction(save,{kind:'highway',id:'i77:140mph',day,
    detail:`Jordan hit ${Math.round(speed / 0.44704)} mph in TGG World`});
}

export function worldTrend(save) {
  const state = readWorldReactions(save);
  return { ...state, rank: rank(state.score) };
}
