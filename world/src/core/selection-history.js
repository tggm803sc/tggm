/** Bounded back/forward history for scene selections (W1-45). */
export const SELECTION_HISTORY_LIMIT = 30;

export function createSelectionHistory(limit = SELECTION_HISTORY_LIMIT) {
  const max = Math.max(1, Math.trunc(Number(limit) || SELECTION_HISTORY_LIMIT));
  let entries = [[]];
  let index = 0;
  const same = (a, b) => a.length === b.length && a.every((object, i) => object === b[i]);
  return {
    record(objects) {
      const next = (Array.isArray(objects) ? objects : [objects]).filter(Boolean);
      if (same(next, entries[index])) return false;
      entries = entries.slice(0, index + 1);
      entries.push(next);
      if (entries.length > max + 1) entries.shift();
      index = entries.length - 1;
      return true;
    },
    back() {
      if (index <= 0) return null;
      index -= 1;
      return entries[index].slice();
    },
    forward() {
      if (index >= entries.length - 1) return null;
      index += 1;
      return entries[index].slice();
    },
    get canBack() {
      return index > 0;
    },
    get canForward() {
      return index < entries.length - 1;
    },
    reset() {
      entries = [[]];
      index = 0;
    },
  };
}

export const selectionHistory = createSelectionHistory();
