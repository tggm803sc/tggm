import releaseIndex from './dark-days-release-index.json' with { type: 'json' };
import { applyCareerRewards } from '../careers.js';
import { nextAlbumsBoard } from './next-albums-chapters.js';
import { RELEASE_ARCS } from './release-arcs-playable.js';

const places = Object.freeze({
  'studio-808': { venue: 'studio-808', sceneId: 'scene-venue-studio-808', name: 'Studio 808 · control room' },
  'studio-booth': { venue: 'studio-808', sceneId: 'scene-venue-studio-808', name: 'Studio 808 · booth', point: { x: -9.15, z: -5.4, radius: 1.1 } },
  'meridian-diner': { venue: 'meridian-diner', sceneId: 'scene-venue-meridian-diner', name: 'Meridian Diner' },
  'chester-home': { sceneId: 'scene-family-home', name: 'Chester · family table' },
  'crown-records': { venue: 'crown-records', sceneId: 'scene-venue-crown-records', name: 'Crown Records · listening room' },
  'the-crown': { venue: 'the-crown', sceneId: 'scene-venue-the-crown', name: 'The Crown · stage' },
});
const byId = new Map(RELEASE_ARCS.map(route => [route.id, route]));
const byTitle = new Map(RELEASE_ARCS.map(route => [route.title, route]));
const stateOf = save => save?.world?.releaseArcs ?? {};
const chapterBoard = save => nextAlbumsBoard(save);
const opensAfterChapters = board => board.unlocked && board.total > 0 && board.completed === board.total;
const own = (record, id) => record && Object.hasOwn(record, id) ? record[id] : null;
const branchOf = (route, id) => route?.branches.find(branch => branch.id === id);

function verifiedReceipt(state, route) {
  const receipt = own(state.receipts, route.id);
  const branch = branchOf(route, receipt?.branchId);
  return branch && receipt.arcId === route.id && receipt.effect === branch.effect &&
    receipt.paid === branch.cost && receipt.cash === branch.cash && receipt.rep === branch.rep ? receipt : null;
}

export function releaseArcScene(save, chapters) {
  const state = stateOf(save), route = byId.get(state.active);
  if (!route || verifiedReceipt(state, route) || !opensAfterChapters(chapters ?? chapterBoard(save))) return null;
  const prerequisite = route.prerequisite && verifiedReceipt(state, byId.get(route.prerequisite));
  if (route.prerequisite && !prerequisite) return null;
  const mission = { id: route.id, title: route.title, chapterTitle: route.kind === 'story' ? 'Release Story Arc' : 'Release Side Gig' };
  const anchor = (place, line, options, extra = {}) => ({ mission, step: state.step, place, target: places[place], line, options, ...extra });
  if (state.step === 'verse') {
    const line = prerequisite ? `${route.verse} Carried forward: ${prerequisite.effect}.` : route.verse;
    return anchor(route.place, line, [{ id:'setup', label:route.cue }]);
  }
  if (state.step === 'hook') return anchor(route.place, route.hook,
    route.branches.map(({ id, label }) => ({ id, label })));
  const branch = state.step === 'consequence' && branchOf(route, state.branchId);
  if (!branch || !Number.isInteger(state.task) || state.task < 0 || state.task >= branch.tasks.length) return null;
  const final = state.task === branch.tasks.length - 1;
  const affordable = !final || !branch.cost || (Number.isFinite(save.profile?.cash) && save.profile.cash >= branch.cost);
  const options = [];
  if (affordable) options.push({
    id: 'task:' + state.task,
    label: branch.tasks[state.task] + (final && branch.cost ? ` · pay $${branch.cost}` : ''),
  });
  options.push({ id:'reconsider', label:'Return to the hook · nothing charged' });
  const costNote = affordable ? '' : ` This needs $${branch.cost} in career cash; nothing has been charged.`;
  return anchor(branch.place, `${branch.brief} Task ${state.task + 1} of ${branch.tasks.length}.${costNote}`, options, { branch, affordable });
}

export function releaseArcsBoard(save, chapters = chapterBoard(save)) {
  const state = stateOf(save);
  const unlocked = opensAfterChapters(chapters);
  const active = releaseArcScene(save, chapters);
  const canonical = new Map(chapters.rows.map(row => [row.title, row]));
  const groups = releaseIndex.groups.map(group => ({
    name:group.name,
    rows:group.releases.map(title => {
      const existing = canonical.get(title);
      if (existing) return { id: existing.id, title, kind:'canonical', state:existing.state, chapter:existing.chapterTitle };
      const route = byTitle.get(title);
      if (!route) return { title, kind:'rotation', state:'listed' };
      const receipt = verifiedReceipt(state, route);
      const prerequisite = route.prerequisite && byId.get(route.prerequisite);
      const eligible = unlocked && (!prerequisite || verifiedReceipt(state, prerequisite));
      return {
        id: route.id, title, kind: route.kind, receipt,
        state:receipt ? 'complete' : !eligible ? 'locked' : active?.mission.id === route.id
          ? 'active' : active ? 'waiting' : 'available',
        lockedBy:!unlocked ? 'Music Chapters 2 & 3' : prerequisite?.title,
      };
    }),
  }));
  return { groups, unlocked, total: RELEASE_ARCS.length,
    completed: RELEASE_ARCS.filter(route => verifiedReceipt(state, route)).length,
    active: active && { id:active.mission.id, title:active.mission.title, label:active.line, place:active.target.name },
  };
}

const fail = reason => ({ ok:false, reason });
const ok = (save, line) => ({ ok:true, save, line });
const write = (save, state, at) => ({ ...save, modified:at, world:{ ...save.world, releaseArcs:state } });

export function releaseArcCanInteract(scene, ctx) {
  return Boolean(scene && ctx?.inMission === false && ctx.onFoot === true &&
    ctx.reachable === true && ctx.sceneId === scene.target?.sceneId);
}

export function applyReleaseArc(save, action, payload = {}, ctx = {}, at = Date.now()) {
  if (!save?.profile?.id || ctx.inMission !== false) return fail('Finish the current story objective first.');
  const chapters = chapterBoard(save);
  if (!opensAfterChapters(chapters)) return fail('Finish Music Chapters 2 & 3 to open release stories and gigs.');
  const state = stateOf(save), scene = releaseArcScene(save, chapters);
  if (action === 'track') {
    const route = byId.get(payload.id);
    if (!route || verifiedReceipt(state, route)) return fail('That release arc is unavailable or already saved.');
    if (scene?.mission.id === route.id) return ok(save, 'Already tracking this release.');
    if (scene) return fail('Finish or untrack the current release first.');
    if (route.prerequisite && !verifiedReceipt(state, byId.get(route.prerequisite))) return fail('Finish the preceding release first.');
    return ok(write(save,{ receipts:state.receipts ?? {}, active:route.id, step:'verse' },at), 'Release tracked.');
  }
  if (action === 'cancel') {
    if (!scene || scene.mission.id !== payload.id) return fail('That release is not active.');
    return ok(write(save,{ receipts:state.receipts ?? {} },at), 'Release untracked. Nothing was charged.');
  }
  if (action !== 'select' || !releaseArcCanInteract(scene,ctx)) return fail('Reach the marked place on foot first.');
  if (!scene.options.some(option => option.id === payload.id)) return fail('That cue is no longer available.');
  if (scene.step === 'verse') return ok(write(save,{ ...state, step:'hook' },at), 'Verse saved.');
  if (scene.step === 'hook') return ok(write(save,{ ...state, step:'consequence', branchId:payload.id, task:0 },at), 'Hook saved. Route to the marked place.');
  if (payload.id === 'reconsider') return ok(write(save,{ ...state, step:'hook', branchId:null, task:null },at), 'Back to the hook. Nothing was charged.');
  if (state.task + 1 < scene.branch.tasks.length) return ok(write(save,{ ...state, task:state.task + 1 },at), 'Task saved.');
  const { id:branchId, place, effect, cost:paid, cash, rep } = scene.branch;
  const balance = save.profile.cash;
  if (!Number.isFinite(balance) || balance < paid) return fail('Not enough career cash. Nothing was charged.');
  const receipt = { arcId:state.active, branchId, effect, place, paid, cash, rep, at };
  const charged = paid ? { ...save, profile:{ ...save.profile, cash:balance - paid } } : save;
  const next = write(charged,{ receipts:{ ...state.receipts, [state.active]:receipt } },at);
  return ok(applyCareerRewards(next,{ cash, reputation:rep, at }), `Saved · ${effect}`);
}
