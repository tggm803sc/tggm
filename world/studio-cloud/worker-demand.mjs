/** Private worker demand; no public endpoint or scheduled task required. */
export function createDemand({ maxWaiters = 8 } = {}) {
  let generation = 0;
  const waiting = new Map();
  return {
    get generation() { return generation; },
    get waiting() { return waiting.size; },
    wake() {
      generation++;
      for (const complete of waiting.values()) complete('changed');
    },
    wait(worker, seen, ms, response) {
      if (seen !== generation) return Promise.resolve('changed');
      if (response.destroyed) return Promise.resolve('closed');
      if (waiting.size >= maxWaiters || waiting.has(worker)) return Promise.resolve('busy');
      return new Promise(resolve => {
        const timer = setTimeout(() => complete('timeout'), ms);
        const closed = () => complete('closed');
        function complete(reason) {
          clearTimeout(timer);
          response.off('close', closed);
          waiting.delete(worker);
          resolve(reason);
        }
        waiting.set(worker, complete);
        response.once('close', closed);
      });
    },
  };
}

export const CLAIM_WAIT_MS = 20000;
export const PROBE_STARTS_PER_MINUTE = 30;
