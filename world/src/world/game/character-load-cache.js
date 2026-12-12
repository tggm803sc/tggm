/** Share in-flight and successful loads. Only explicit retries evict failures. */
export function characterLoadCache() {
  const entries = new Map();
  return (key, load, { retryFailed = false } = {}) => {
    const existing = entries.get(key);
    if (existing && (!existing.failed || !retryFailed)) return existing.promise;
    const entry = { failed: false, promise: null };
    entry.promise = Promise.resolve().then(load);
    entries.set(key, entry);
    void entry.promise.catch(() => { entry.failed = true; });
    return entry.promise;
  };
}
