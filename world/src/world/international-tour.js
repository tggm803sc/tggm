/** A career-local record of the best international show in each city. */
export const INTERNATIONAL_STOPS = Object.freeze({
  london: Object.freeze({
    region: 'United Kingdom', perHit: 2,
    local: Object.freeze(['3:00 PM local', '6:30 PM local']),
    calls: Object.freeze(['Raise the blue arena wash', 'Call to the arena floor', 'Open the second-verse wash', 'Call across the upper bowl', 'Take the London finale']),
  }),
  lagos: Object.freeze({
    region: 'Nigeria', perHit: 3,
    local: Object.freeze(['4:00 PM local', '8:00 PM local']),
    calls: Object.freeze(['Light the waterfront stage', 'Call to the festival pit', 'Bring up the amber side wash', 'Call across the waterfront', 'Take the Lagos festival finale']),
  }),
});

export function internationalStop(hub) {
  return Object.hasOwn(INTERNATIONAL_STOPS, hub) ? INTERNATIONAL_STOPS[hub] : null;
}

export function readInternationalTourChart(save) {
  const raw = save?.world?.internationalTourChart || {};
  return Object.fromEntries(Object.entries(INTERNATIONAL_STOPS).flatMap(([hub, city]) => {
    const entry = raw[hub];
    if (!Number.isInteger(entry?.points) || entry.points < city.perHit ||
      entry.points > city.perHit * 5 || entry.points % city.perHit) return [];
    const trackId = typeof entry.trackId === 'string' && entry.trackId.length > 0 &&
      entry.trackId.length <= 160 ? entry.trackId : null;
    return [[hub, { points: entry.points, trackId }]];
  }));
}

/** Treat a stronger show as an upgrade, not another stackable chart grant. */
export function recordInternationalShow(save, hub, hits, trackId) {
  const city = internationalStop(hub);
  const ledger = readInternationalTourChart(save);
  if (!city || !Number.isInteger(hits) || hits < 1 || hits > 5) return { ledger, gained: 0 };
  const points = hits * city.perHit;
  const existing = ledger[hub];
  if (points <= (existing?.points ?? 0)) return { ledger, gained: 0 };
  const release = typeof trackId === 'string' && trackId.length > 0 && trackId.length <= 160 ? trackId : null;
  return { ledger: { ...ledger, [hub]: { points, trackId: existing?.trackId ?? release } },
    gained: points - (existing?.points ?? 0) };
}

export function applyInternationalTourProjection(save, releases) {
  const ledger = readInternationalTourChart(save);
  const latest = releases.reduce((selected, row) =>
    !selected || Number(row.publishedAt || 0) > Number(selected.publishedAt || 0) ||
    (Number(row.publishedAt || 0) === Number(selected.publishedAt || 0) && row.id < selected.id) ? row : selected, null);
  return releases.map(row => {
    let points = 0;
    for (const stop of Object.values(ledger)) {
      if ((stop.trackId ?? latest?.id) === row.id) points += stop.points;
    }
    return points ? { ...row, score: Number(row.score || 0) + points, internationalBoost: points } : row;
  });
}
