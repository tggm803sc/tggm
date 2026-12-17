import { mogulChart } from './mogul-empire.js';

export const COVER_CHART_MIN = 85;

function slot(day, hour) {
  if (!Number.isInteger(day) || day < 1 || day > 1e6 || !Number.isFinite(hour) || hour < 0 || hour >= 24) return null;
  return (day - 1) * 24 + Math.floor(hour);
}

/** Derive the city campaign from the same ranking as the label Phone panel.
 * The next full city hour is the first slot; an old release with a known day
 * but no hour rolls at the next day. No wallet/rep writes or separate advert log. */
export function chartCoverCampaign(save, clock = {}) {
  const current = slot(clock.day, clock.hour);
  if (current === null) return null;
  const { leader } = mogulChart(save);
  if (leader?.source !== 'career' || leader.rank !== 1 || leader.score < COVER_CHART_MIN) return null;
  const track = save.world.music.tracks.find((entry) => `career:${entry?.id}` === leader.id);
  const release = track?.release;
  const released = slot(release?.day, release?.hour ?? 23);
  if (released === null || current <= released) return null;
  const title = leader.title.trim().slice(0, 48);
  const artist = String(leader.artist).trim().slice(0, 32);
  if (!title || !artist) return null;
  return { id: leader.id, title, artist, motif: leader.motif };
}
