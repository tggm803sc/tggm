import playable from './next-albums-playable.json' with { type: 'json' };
import { applyCareerRewards } from '../careers.js';
import { applyGulf,gulfBoardRow,gulfScene,GULF_ID,suspendGulf } from '../chester-gulf-station.js';

// The supplied titles are real project references. These gameplay beats are
// placeholders authored for the game, not lyrics, audio, or an album manifest.
export const NEXT_ALBUMS_DARK_DAYS_IDS = Object.freeze([
  'digital-mindset', 'got-the-time', 'hurt-my-soul', 'what-is-l-u-v',
  'heart-racing-demon-chasing', 'goals',
]);

const places = {
  'studio-808': { venue: 'studio-808', sceneId: 'scene-venue-studio-808', name: 'Studio 808 · control room' },
  'studio-booth': { venue: 'studio-808', sceneId: 'scene-venue-studio-808', name: 'Studio 808 · booth', point: { x: -9.15, z: -5.4, radius: 1.1 } },
  'meridian-diner': { venue: 'meridian-diner', sceneId: 'scene-venue-meridian-diner', name: 'Meridian Diner' },
  'chester-home': { sceneId: 'scene-family-home', name: 'Chester family table' },
  'crown-records': { venue: 'crown-records', sceneId: 'scene-venue-crown-records', name: 'Crown Records listening room' },
  'the-crown': { venue: 'the-crown', sceneId: 'scene-venue-the-crown', name: 'The Crown · stage' },
};
const sourceCopy = typeof __TGG_NEXT_ALBUM_COPY__==='undefined' ? {} : __TGG_NEXT_ALBUM_COPY__;
const missions = playable.chapters.flatMap(chapter => chapter.missions.map(mission => {
  const copy=sourceCopy[mission.id];
  return {
    ...mission, chapter:chapter.id, chapterTitle:chapter.title,
    ...(copy ? { verse:{...mission.verse,line:copy.verse}, hook:{...mission.hook,line:copy.hook,
      options:mission.hook.options.map(([id,label])=>[id,copy.buttons[id]??label]) } } : {}),
  };
}));
const value = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : null;
const stateFor = save => save?.world?.nextAlbums ?? {};
const options = rows => rows.map(([id, label, detail]) => ({ id, label, ...(detail ? { detail } : {}) }));

export function nextAlbumsUnlocked(save) {
  const receipts = save?.world?.darkDays?.receipts;
  return NEXT_ALBUMS_DARK_DAYS_IDS.every(id => value(receipts, id)?.missionId === id);
}

function settledCount(save) {
  const receipts = stateFor(save).receipts;
  let count = 0;
  for (const mission of missions) {
    const receipt = value(receipts, mission.id);
    const branch = value(mission.branches, receipt?.choice);
    if (receipt?.missionId !== mission.id || receipt?.chapter !== mission.chapter ||
        !branch || receipt.effect?.id !== branch.effect[0] || receipt.paid !== (branch.cost ?? 0)) break;
    count++;
  }
  return count;
}

/**
 * Side-effect-free snapshot consumed by the existing in-person mission UI.
 * Point radius availability is resolved by the game, never by phone or this
 * reducer. 'chester-home' uses the existing family breakfast/table anchor.
 */
function ordinaryNextAlbumsScene(save) {
  if (!nextAlbumsUnlocked(save)) return null;
  const state = stateFor(save), count = settledCount(save), mission = missions[count];
  if (!mission || state.active !== mission.id) return null;
  if (state.step === 'verse' || state.step === 'hook') {
    const beat = mission[state.step];
    const carry = count ? value(state.receipts, missions[count - 1].id)?.effect?.label : '';
    return {
      mission, step: state.step, place: beat.place, target: places[beat.place],
      line: state.step === 'verse' && carry ? `${beat.line} Carried forward: ${carry}.` : beat.line,
      options: options(beat.options),
    };
  }
  const branch = state.step === 'consequence' && value(mission.branches, state.choice);
  const stage = branch && Number.isInteger(state.stage) ? branch.stages[state.stage] : null;
  if (!stage) return null;
  const final = state.stage === branch.stages.length - 1;
  return {
    mission, step: 'consequence', place: branch.place, target: places[branch.place], branch, choice: state.choice,
    line: `${branch.line} Task ${state.stage + 1} of ${branch.stages.length}.`,
    options: options([stage, ['reconsider-hook', 'Return to the hook without committing']]),
    affordable: !final || !branch.cost || save.profile.cash >= branch.cost,
  };
}

export function nextAlbumsScene(save) {
  return gulfScene(save) ?? ordinaryNextAlbumsScene(save);
}

export function nextAlbumsBoard(save) {
  const state = stateFor(save), unlocked = nextAlbumsUnlocked(save), count = unlocked ? settledCount(save) : 0;
  const beat = nextAlbumsScene(save), gulf = gulfBoardRow(save);
  return {
    title: playable.title, completed: count, total: missions.length, unlocked: unlocked || !!gulf,
    source: Object.keys(sourceCopy).length===missions.length ? 'authorized-manifest-copy' : playable.source,
    lockedReason: unlocked || gulf ? null : 'Finish all six Dark Days song missions in this career.',
    chapters: playable.chapters.map(chapter => ({ id: chapter.id, title: chapter.title })),
    scene: beat && {
      label: beat.line, place: beat.target.name, stage: beat.step,
      affordable: beat.affordable ?? true,
    },
    rows: [...missions.map((mission, i) => ({
      id: mission.id, title: mission.title, chapter: mission.chapter, chapterTitle: mission.chapterTitle,
      state: i < count ? 'complete' : !unlocked || i > count ? 'locked' : state.active === mission.id && gulf?.state !== 'active' ? 'active' : 'available',
      receipt: i < count ? value(state.receipts, mission.id) : null,
    })), ...(gulf ? [gulf] : [])],
  };
}

const write = (save, state, at) => ({ ...save, modified: at, world: { ...save.world, nextAlbums: state } });
const ok = (save, line) => ({ ok: true, save, line });
const fail = reason => ({ ok: false, reason });

export function nextAlbumsCanInteract(scene, ctx) {
  return Boolean(scene && ctx?.inMission === false && ctx?.reachable === true &&
    ctx?.onFoot === true && ctx.sceneId === scene.target?.sceneId);
}

export function applyNextAlbums(save, action, payload = {}, ctx = {}, at = Date.now()) {
  if (!save?.profile?.id || ctx.inMission !== false) return fail('Finish the active story objective first.');
  if (action === 'track' && payload.id === GULF_ID) return applyGulf(save, action, payload, ctx, at);
  if (action !== 'track' && gulfScene(save)) return applyGulf(save, action, payload, ctx, at);
  if (!nextAlbumsUnlocked(save)) return fail('Finish all six Dark Days song missions in this career.');
  const state = stateFor(save), current = missions[settledCount(save)];
  if (action === 'track') {
    if (!current || payload.id !== current.id) return fail('Only the next song mission can be tracked.');
    const resumed = suspendGulf(save, at);
    if (ordinaryNextAlbumsScene(save)) return ok(resumed, 'Song mission tracked.');
    return ok(write(resumed, { receipts: state.receipts ?? {}, active: current.id, step: 'verse' }, at), 'Song mission tracked.');
  }
  const scene = nextAlbumsScene(save);
  if (!nextAlbumsCanInteract(scene, ctx)) return fail('Reach the marked place on foot first.');
  const id = payload.id;
  if (action !== 'select' || !scene.options.some(option => option.id === id)) return fail('That cue is not available.');
  if (scene.step === 'verse') {
    return ok(write(save, { ...state, step: 'hook', verse: id }, at), 'Verse saved.');
  }
  if (scene.step === 'hook') {
    return ok(write(save, { ...state, step: 'consequence', choice: id, stage: 0 }, at), 'Hook saved. Finish this choice at the marked place.');
  }
  if (id === 'reconsider-hook') {
    return ok(write(save, { ...state, step: 'hook', choice: null, stage: 0 }, at), 'Back to the hook. Nothing was charged.');
  }
  const branch = scene.branch;
  if (state.stage + 1 < branch.stages.length) {
    return ok(write(save, { ...state, stage: state.stage + 1 }, at), 'Task saved.');
  }
  const cost = branch.cost ?? 0;
  const cash = save.profile.cash;
  if (cost && (!Number.isFinite(cash) || cash < cost)) return fail('Not enough career cash. Nothing was charged.');
  const receipt = {
    missionId: current.id, chapter: current.chapter, verse: state.verse, choice: state.choice,
    at, paid: cost, reputation: branch.rep ?? 0, place: branch.place,
    effect: { id: branch.effect[0], label: branch.effect[1] },
  };
  const charged = cost ? { ...save, profile: { ...save.profile, cash: cash - cost } } : save;
  const next = write(charged, { receipts: { ...state.receipts, [current.id]: receipt } }, at);
  return ok(applyCareerRewards(next, { reputation: receipt.reputation, at }), `Saved · ${receipt.effect.label}`);
}
