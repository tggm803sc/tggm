/**
 * Film timeline math (W3-47). Film time is the sum of shot durations; the same
 * mapping drives the scrub slider, shot previews and transition overlays.
 */
export function filmTimeline(film) {
  let start = 0;
  return (film?.shots || []).map((shot, index) => {
    const duration = Math.max(0.1, Number(shot.duration) || 3);
    const row = { index, shot, start, duration, end: start + duration };
    start += duration;
    return row;
  });
}

export function filmAtTime(film, time) {
  const rows = filmTimeline(film);
  if (!rows.length) return { ok: false, index: -1, local: 0, progress: 0, row: null, total: 0 };
  const total = rows.at(-1).end;
  const t = Math.min(total, Math.max(0, Number(time) || 0));
  const row = rows.find((entry) => t < entry.end) || rows.at(-1);
  const local = Math.min(row.duration, Math.max(0, t - row.start));
  return { ok: true, index: row.index, row, shot: row.shot, local, progress: local / row.duration, total };
}

export function totalFilmDuration(film) {
  return filmTimeline(film).at(-1)?.end || 0;
}
