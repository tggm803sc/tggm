/** Fan out exactly co-located Atlas markers without changing geography or travel. */
export function atlasPinLayout(places) {
  const groups = new Map();
  for (const row of places) {
    if (!Number.isFinite(row.x) || !Number.isFinite(row.y)) continue;
    const key = row.x + ':' + row.y;
    const group = groups.get(key) || [];
    group.push(row);
    groups.set(key, group);
  }
  const result = new Map();
  for (const group of groups.values()) {
    // Existing data orders state before city; ensure the same layout if input order changes.
    group.sort((a, b) => Number(a.status === 'playable') - Number(b.status === 'playable') || a.id.localeCompare(b.id));
    for (const [index, row] of group.entries()) {
      result.set(row.id, { shared: group.length > 1, offset: (index - (group.length - 1) / 2) * 28 });
    }
  }
  return result;
}
