export function createQueue({ concurrency = 1 } = {}) {
  const items = [];
  const running = new Set();
  let seq = 0;
  async function runNext() {
    if (running.size >= concurrency) return;
    const job = items.shift();
    if (!job) return;
    running.add(job.id);
    try { job.resolve(await job.fn()); }
    catch (e) { job.reject(e); }
    finally { running.delete(job.id); runNext(); }
  }
  return {
    enqueue(fn) {
      return new Promise((resolve, reject) => {
        items.push({ id: ++seq, fn, resolve, reject });
        runNext();
      });
    },
    size() { return items.length; },
    running() { return running.size; }
  };
}
