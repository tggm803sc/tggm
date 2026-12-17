/**
 * TGG Story Reality — Moving Day chapter.
 *
 * The player arrives at 721 East Apartments with their boxes, meets the family
 * (or the chosen household), unpacks, and the first story beats play out in the
 * unit: conversations at the kitchen counter, a recording session setup, the
 * first mission offer. This module owns the Moving Day state machine: arrival,
 * unloading, unpacking, family meeting, first night.
 *
 * Pure state machine: no renderer, no DOM. The session drives `update(delta)`
 * and reads `currentBeat()` to know what to show.
 */
export const MOVING_DAY_BEATS = Object.freeze([
  { id: 'arrival', label: 'Arrival', prompt: 'Walk to your new unit', next: 'unload' },
  { id: 'unload', label: 'Unload Boxes', prompt: 'Carry boxes from the van', next: 'unpack' },
  { id: 'unpack', label: 'Unpack', prompt: 'Set up the kitchen', next: 'meet-family' },
  { id: 'meet-family', label: 'Meet the Family', prompt: 'Talk to your family', next: 'recording' },
  { id: 'recording', label: 'First Recording', prompt: 'Set up the recording corner', next: 'first-night' },
  { id: 'first-night', label: 'First Night', prompt: 'Rest for tomorrow', next: 'complete' },
  { id: 'complete', label: 'Moving Day Complete', prompt: null, next: null },
]);

export function buildMovingDay() {
  let beatIndex = 0;
  let beatElapsed = 0;
  let completed = false;
  let boxesUnloaded = 0;
  const totalBoxes = 6;

  function currentBeat() {
    return MOVING_DAY_BEATS[Math.min(beatIndex, MOVING_DAY_BEATS.length - 1)];
  }

  function advance() {
    if (completed) return false;
    beatIndex += 1;
    beatElapsed = 0;
    if (beatIndex >= MOVING_DAY_BEATS.length - 1) {
      completed = true;
    }
    return true;
  }

  function update(delta) {
    if (completed) return false;
    beatElapsed += delta;
    return false;
  }

  function unloadBox() {
    if (currentBeat().id !== 'unload') return false;
    boxesUnloaded += 1;
    if (boxesUnloaded >= totalBoxes) advance();
    return true;
  }

  function setBeat(beatId) {
    const idx = MOVING_DAY_BEATS.findIndex((b) => b.id === beatId);
    if (idx >= 0) {
      beatIndex = idx;
      beatElapsed = 0;
      return true;
    }
    return false;
  }

  return {
    currentBeat,
    advance,
    update,
    unloadBox,
    boxesUnloaded,
    totalBoxes,
    setBeat,
    get completed() { return completed; },
    get beatIndex() { return beatIndex; },
    get beatElapsed() { return beatElapsed; },
  };
}
