/**
 * Snapshot diff summary (W1-13).
 *
 * Compares two serialized project documents by object id and reports what an
 * undo/redo would change, without walking deep geometry. It is descriptive: it
 * never mutates either snapshot.
 */
const nameOf = (node) => String(node?.name || node?.id || 'Object');
const transformOf = (node) => JSON.stringify(node?.transform || null);

export function summarizeSnapshotDiff(previous, next) {
  const before = new Map((previous?.objects || []).map((node) => [node.id, node]));
  const after = new Map((next?.objects || []).map((node) => [node.id, node]));
  const added = [];
  const removed = [];
  const renamed = [];
  const changed = [];
  after.forEach((node, id) => {
    if (!before.has(id)) added.push(nameOf(node));
    else {
      const old = before.get(id);
      if (nameOf(old) !== nameOf(node)) renamed.push({ from: nameOf(old), to: nameOf(node) });
      if (transformOf(old) !== transformOf(node)) changed.push(nameOf(node));
    }
  });
  before.forEach((node, id) => {
    if (!after.has(id)) removed.push(nameOf(node));
  });
  const beforeClips = new Set((previous?.clips || []).map((clip) => clip.id));
  const afterClips = new Set((next?.clips || []).map((clip) => clip.id));
  const clips = {
    added: [...afterClips].filter((id) => !beforeClips.has(id)).length,
    removed: [...beforeClips].filter((id) => !afterClips.has(id)).length,
  };
  const environmentChanged = JSON.stringify(previous?.env || null) !== JSON.stringify(next?.env || null);
  return {
    added,
    removed,
    renamed,
    changed,
    clips,
    environmentChanged,
    total: added.length + removed.length + renamed.length + changed.length + clips.added + clips.removed + (environmentChanged ? 1 : 0),
  };
}

export function diffSummaryText(diff) {
  if (!diff || !diff.total) return 'No visible changes';
  const parts = [];
  if (diff.added.length) parts.push(`+${diff.added.length} object${diff.added.length === 1 ? '' : 's'}`);
  if (diff.removed.length) parts.push(`−${diff.removed.length} object${diff.removed.length === 1 ? '' : 's'}`);
  if (diff.renamed.length) parts.push(`${diff.renamed.length} renamed`);
  if (diff.changed.length) parts.push(`${diff.changed.length} transformed`);
  if (diff.clips.added) parts.push(`+${diff.clips.added} clip${diff.clips.added === 1 ? '' : 's'}`);
  if (diff.clips.removed) parts.push(`−${diff.clips.removed} clip${diff.clips.removed === 1 ? '' : 's'}`);
  if (diff.environmentChanged) parts.push('environment');
  return parts.join(' · ');
}
