/**
 * Drag-drop import queue (W1-25).
 *
 * A drop is validated before any file is read, capped at 12 files, and drained
 * sequentially so a large model does not race a second import. Rejected files
 * come back with their reasons and never enter the queue.
 */
import { checkImportFile } from './import-guard.js';

export const IMPORT_QUEUE_LIMIT = 12;

export function queueImportFiles(files, { limit = IMPORT_QUEUE_LIMIT } = {}) {
  const accepted = [];
  const rejected = [];
  const list = [...(files || [])];
  list.forEach((file, index) => {
    if (index >= limit) {
      rejected.push({ name: file?.name || 'file', message: `Only ${limit} files can be queued at once.` });
      return;
    }
    const check = checkImportFile(file);
    if (check.ok) accepted.push(file);
    else rejected.push({ name: file?.name || 'file', message: check.message });
  });
  return {
    ok: accepted.length > 0,
    accepted,
    rejected,
    message: `${accepted.length} queued${rejected.length ? `, ${rejected.length} rejected` : ''}.`,
  };
}

/** Import accepted files one at a time; a failed file does not abort the rest. */
export async function drainImportQueue(queue, run) {
  const results = [];
  for (const file of queue.accepted || []) {
    try {
      results.push(...(await run(file)));
    } catch (error) {
      results.push(`${file?.name || 'file'} could not be imported: ${error?.message || error}`);
    }
  }
  return results;
}
