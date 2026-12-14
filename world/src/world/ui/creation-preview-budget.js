// Bound when an optional renderer or asset may attach. A dynamic import or
// internal GLTF fetch cannot be cancelled here; late figures are disposed and
// no new request is made after a timeout in the same creator.
export function boundedCreatorPreview(start, maxMs, discard = () => {}, timers = globalThis) {
  let done = false, timer, resolve;
  const promise = new Promise(callback => { resolve = callback; });
  function finish(status, value) {
    if (done) return false;
    done = true;
    timers.clearTimeout(timer);
    resolve({ status, value });
    return true;
  }
  timer = timers.setTimeout(() => finish('timeout'), maxMs);
  Promise.resolve().then(() => done ? undefined : start()).then(
    value => {
      if (!finish('ready', value) && value != null) discard(value);
    },
    () => finish('unavailable'),
  );
  return { promise, cancel: () => finish('cancelled') };
}

export const CREATOR_MODULE_WAIT_MS = 8000;
export const CREATOR_FIGURE_WAIT_MS = 12000;
