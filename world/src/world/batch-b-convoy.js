/** Fictional closed-course story challenges. No real maps, media or money. */
export const CONVOY_MISSIONS = Object.freeze([
  Object.freeze({ id:'master-tape', title:'Master-Tape Escort', client:'Maya / Studio 808',
    brief:'Keep Maya’s showcase van together and get the sealed master tape to Aurora Stage.',
    reward:180, startingIntegrity:4, startingPressure:0, maxPressure:5, chapters:2 }),
  Object.freeze({ id:'paparazzi', title:'Paparazzi Escape', client:'Aurora Stage / VIP Desk',
    brief:'Escort the VIP shuttle to the green room while the rival camera crew closes in.',
    reward:240, startingIntegrity:3, startingPressure:1, maxPressure:5, chapters:3 }),
]);
const TITLES = Object.fromEntries(CONVOY_MISSIONS.map((mission) => [mission.id, mission]));
const makeGate = (name, lane, pace, jammer = false) => Object.freeze({name, lane, pace, jammer});
export const CONVOY_ROUTES = Object.freeze([
  Object.freeze({id:'glass-deck', title:'Glasslight Parking Deck', look:'deck',
    blurb:'An elevated studio set with tight turns and amber pace markers.',
    gates:Object.freeze([
      makeGate('Amber ramp', 1, 'steady'),
      makeGate('Projection bend', 0, 'steady'),
      makeGate('Return bridge', 1, 'boost', true),
    ])}),
  Object.freeze({id:'echo-subway', title:'Echo Subway Shortcut', look:'subway',
    blurb:'A decommissioned, closed-course set with a blue light tunnel.',
    gates:Object.freeze([
      makeGate('Tunnel mouth', 1, 'steady'),
      makeGate('Echo tunnel', 2, 'boost', true),
      makeGate('Platform bypass', 1, 'steady'),
    ])}),
  Object.freeze({id:'neon-spine', title:'Neon Spine', look:'street',
    blurb:'A fictional downtown backlot lined with pink marquees.',
    gates:Object.freeze([
      makeGate('Marquee row', 1, 'boost'),
      makeGate('Aurora turn', 0, 'steady', true),
      makeGate('Stage arrival', 1, 'boost'),
    ])}),
]);
const ROUTES = Object.fromEntries(CONVOY_ROUTES.map((route) => [route.id, route]));
const at = (id, lookup) => typeof id === 'string' && Object.hasOwn(lookup, id) ? lookup[id] : null;

export function readBatchBConvoy(save) {
  const stored = save?.world?.batchBConvoy?.completed;
  return {
    completed: Object.fromEntries(CONVOY_MISSIONS.flatMap((mission) => {
      const result = stored && Object.hasOwn(stored, mission.id) && stored[mission.id];
      return result?.missionId === mission.id
        ? [[mission.id, { missionId: mission.id, at: Number.isFinite(result.at) ? result.at : 0 }]] : [];
    })),
  };
}

export function startBatchBConvoy(id) {
  const mission = at(id, TITLES);
  if (!mission) return null;
  return { missionId: mission.id, status:'route', chapter:0, gate:0, lane:1,
    integrity:mission.startingIntegrity, pressure:mission.startingPressure,
    routeId:null, routes:[], actions:[], feedback:'Pick a route for the convoy.' };
}

export function batchBConvoyGate(run) {
  if (run?.status !== 'running') return null;
  return at(run.routeId, ROUTES)?.gates[run.gate] || null;
}

export function stepBatchBConvoy(run, action) {
  const mission = at(run?.missionId, TITLES);
  if (!mission || !action || typeof action !== 'object') return run;
  if (action.kind === 'route' && run.status === 'route') {
    const route = at(action.id, ROUTES);
    if (!route || run.routes.includes(route.id)) return run;
    return { ...run, status:'running', routeId:route.id, gate:0, lane:1,
      routes:[...run.routes, route.id], actions:[...run.actions,{kind:'route', id:route.id}],
      feedback:route.title };
  }
  const gate = batchBConvoyGate(run);
  if (!gate || action.kind !== 'gate' || !Number.isInteger(action.lane) ||
      action.lane < 0 || action.lane > 2 || Math.abs(action.lane - run.lane) > 1 ||
      (action.pace !== 'steady' && action.pace !== 'boost')) return run;
  const laneOk = action.lane === gate.lane;
  const paceOk = action.pace === gate.pace;
  const clean = laneOk && paceOk;
  const stayedTogether = laneOk || action.pace === 'steady';
  const integrity = Math.max(0, run.integrity - (stayedTogether ? 0 : 1));
  const pressure = Math.max(0, run.pressure + (clean ? (gate.jammer ? -2 : -1) : (action.pace === 'boost' ? 2 : 1)));
  const next = { ...run, lane:action.lane, integrity, pressure, gate:run.gate+1,
    actions:[...run.actions,{kind:'gate',lane:action.lane,pace:action.pace}],
    feedback:clean ? (gate.jammer ? 'Camera signal dropped. Convoy clear.' : 'Clean checkpoint. Van is with you.')
      : (!stayedTogether ? 'Shuttle dropped back; rival camera closes in.' : 'Rival camera closes in. Hold the next marker.') };
  if (integrity === 0 || pressure >= mission.maxPressure) {
    return { ...next, status:'failed', feedback:'The crew called the run. Your career and cash are unchanged.' };
  }
  if (next.gate === ROUTES[run.routeId].gates.length) {
    return next.chapter + 1 === mission.chapters
      ? { ...next, status:'finished', feedback:'Convoy delivered. File the mission receipt.' }
      : { ...next, status:'route', chapter:next.chapter+1, routeId:null, gate:0,
        feedback:'Convoy intact. Choose the next route.' };
  }
  return next;
}

/**
 * The current career owns the receipt. Re-run the bounded action trace before
 * posting; no reward, cash transfer or gate result originates from the panel.
 */
export function completeBatchBConvoy(save, receipt, now = Date.now()) {
  const mission = at(receipt?.missionId, TITLES);
  const fail = (reason) => ({ ok:false, reason, save });
  if (!save?.profile?.id || !save.world || !mission || !Array.isArray(receipt.actions) ||
      receipt.actions.length !== mission.chapters * 4 || !Number.isFinite(now)) {
    return fail('Convoy receipt is incomplete.');
  }
  const state = readBatchBConvoy(save);
  if (state.completed[mission.id]) return fail('This convoy has already paid out in this career.');
  let run = startBatchBConvoy(mission.id);
  for (const action of receipt.actions) {
    const next = stepBatchBConvoy(run, action);
    if (next === run) return fail('Convoy receipt is invalid.');
    run = next;
  }
  if (run.status !== 'finished') return fail('Only a delivered convoy can file a receipt.');
  const previousCash = save.profile.cash;
  if (!Number.isSafeInteger(previousCash) || previousCash < 0 ||
      !Number.isSafeInteger(previousCash + mission.reward)) return fail('Career balance is invalid.');
  const completion = { missionId:mission.id, at:now };
  return { ok:true, reward:mission.reward, completion, save:{
    ...save, profile:{ ...save.profile, cash:previousCash + mission.reward },
    world:{ ...save.world, batchBConvoy:{
      completed:{ ...state.completed, [mission.id]:completion },
    }},
  }};
}
