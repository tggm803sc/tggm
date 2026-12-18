/**
 * The small persistent block the Live Circuit keeps: promoter memory and the
 * performance records. Split from the settlement flow so the support-slot
 * catalogue can read promoter confidence without importing the settlement
 * module (and creating a cycle).
 */

export function readLiveCircuit(save) {
  const raw = save?.world?.liveCircuit || {};
  const promoters = raw.promoters && typeof raw.promoters === 'object' ? raw.promoters : {};
  return {
    promoters,
    history: Array.isArray(raw.history) ? raw.history.slice(-24) : [],
  };
}

export function promoterStanding(save, venueId) {
  const state = readLiveCircuit(save);
  const raw = state.promoters[venueId] || {};
  return {
    shows: Math.max(0, Number(raw.shows) || 0),
    misses: Math.max(0, Number(raw.misses) || 0),
    trust: Math.max(0, Math.min(5, Number(raw.trust) || 0)),
    lastDay: Number(raw.lastDay) || null,
    lastQuality: raw.lastQuality == null ? null : Number(raw.lastQuality) || 0,
  };
}

/** Trust for every circuit room, for offer eligibility checks. */
export function promoterStandings(save) {
  return {
    'neon-room': promoterStanding(save, 'neon-room'),
    'the-vault': promoterStanding(save, 'the-vault'),
    'meridian-festival': promoterStanding(save, 'meridian-festival'),
  };
}

export function withLiveCircuit(save, state, at) {
  return {
    ...save,
    world: {
      ...(save.world || {}),
      liveCircuit: { promoters: state.promoters, history: state.history, updatedAt: at },
    },
    modified: at,
  };
}
