import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { CRASH_TTL_MS } from './portal-policy.mjs';

export async function createPortalStore(directory) {
  if (!directory) throw new Error('A dedicated beta state directory is required.');
  const root = resolve(directory);
  await mkdir(root, { recursive: true, mode: 0o700 });
  // State is a single-instance ledger. Do not serve a second process against it.
  const lockPath = resolve(root, 'portal.lock');
  const lock = await open(lockPath, 'wx', 0o600);
  const path = resolve(root, 'portal-state.json');
  let state;
  let tail = Promise.resolve();
  let closed = false;
  try {
    await lock.writeFile(String(process.pid) + '\n');
    try { state = JSON.parse(await readFile(path, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      state = { version: 1, accounts: [], redeemedInvites: [], crashes: [] };
    }
    if (state?.version !== 1 || !Array.isArray(state.accounts) ||
        !Array.isArray(state.redeemedInvites) || !Array.isArray(state.crashes))
      throw new Error('Invalid portal ledger.');
  } catch (error) {
    await lock.close();
    await unlink(lockPath);
    throw error;
  }

  function transact(update) {
    if (closed) throw new Error('Portal store closed.');
    const operation = tail.then(async () => {
      const draft = structuredClone(state);
      const result = update(draft);
      const next = resolve(root, 'portal-state.' + randomBytes(12).toString('hex') + '.tmp');
      try {
        const file = await open(next, 'wx', 0o600);
        try { await file.writeFile(JSON.stringify(draft) + '\n'); await file.sync(); }
        finally { await file.close(); }
        await rename(next, path);
      } catch (error) {
        await unlink(next).catch(() => {});
        throw error;
      }
      state = draft;
      return result;
    });
    tail = operation.catch(() => {});
    return operation;
  }

  return {
    account(track, handle) { return state.accounts.find((account) => account.track === track && account.handle === handle) ?? null; },
    redeemed(digest) { return state.redeemedInvites.some((item) => item.digest === digest); },
    transact,
    prune(now) {
      if (!state.crashes.some((event) => now - event.at >= CRASH_TTL_MS)) return Promise.resolve();
      return transact((draft) => { draft.crashes = draft.crashes.filter((event) => now - event.at < CRASH_TTL_MS); });
    },
    async close() {
      if (closed) return;
      closed = true;
      await tail;
      await lock.close();
      await unlink(lockPath);
    },
  };
}
