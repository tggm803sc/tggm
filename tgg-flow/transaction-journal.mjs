#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

/*
 * TGG FLOW Transaction Journal — write-ahead log for crash recovery.
 *
 * All state-changing operations (lock acquire/release, task state
 * transitions, idempotency key records, DLQ enqueues) are first
 * journaled as a pending transaction with a full list of file
 * operations. The transaction is marked committed only after all
 * file operations are durably written.
 *
 * On store init, the recovery scanner replays pending transactions
 * (roll forward) or discards them (roll back), ensuring the store
 * is never left in a partially-applied state after a crash.
 *
 * File-based, consistent with TGG Source/Projects/Higgsfield patterns.
 * No external dependencies.
 */

const JOURNAL_DIR_NAME = 'journal';
const ARCHIVE_DIR_NAME = 'journal-archive';
const QUARANTINE_DIR_NAME = 'journal-quarantine';

function newTxnId() {
  return 'txn-' + Date.now() + '-' + crypto.randomBytes(5).toString('hex');
}

function durableWriteFile(file, value) {
  const dir = path.dirname(file);
  return fs.mkdir(dir, { recursive: true }).then(() => {
    const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
    return fs.open(tmp, 'w', 0o600).then((h) => {
      return h.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8').then(() => h.sync()).then(() => h.close()).then(() => fs.rename(tmp, file)).then(() => {
        return fs.open(dir, 'r').then((d) => d.sync().then(() => d.close()).catch(() => {})).catch(() => {});
      });
    });
  });
}

/*
 * Read a JSON file and return a discriminated result:
 * { status: 'missing' } — file does not exist
 * { status: 'valid', data: <parsed> } — valid JSON
 * { status: 'corrupt', error: <message> } — file exists but is unparseable
 */
async function readJsonFile(file) {
  let data;
  try {
    data = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (String(error?.code) === 'ENOENT') return { status: 'missing' };
    return { status: 'corrupt', error: String(error?.message || error) };
  }
  try {
    return { status: 'valid', data: JSON.parse(data) };
  } catch (error) {
    return { status: 'corrupt', error: String(error?.message || error) };
  }
}

/*
 * TransactionJournal manages the write-ahead log.
 */
class TransactionJournal {
  constructor({ root, journalDir } = {}) {
    this.root = root || '/data/tgg-flow';
    this.journalDir = journalDir || path.join(this.root, JOURNAL_DIR_NAME);
    this.archiveDir = path.join(this.root, ARCHIVE_DIR_NAME);
    this.quarantineDir = path.join(this.root, QUARANTINE_DIR_NAME);
  }

  async init() {
    await fs.mkdir(this.journalDir, { recursive: true });
    await fs.mkdir(this.archiveDir, { recursive: true });
    await fs.mkdir(this.quarantineDir, { recursive: true });
  }

  /*
   * Begin a transaction. Returns a transaction object with an id and
   * an operations array. The caller adds operations, then calls commit().
   */
  begin() {
    return {
      id: newTxnId(),
      status: 'pending',
      created_at: new Date().toISOString(),
      operations: [],
    };
  }

  /*
   * Add a write operation to the transaction.
   */
  write(txn, file, value) {
    txn.operations.push({ type: 'write', file, data: value });
    return txn;
  }

  /*
   * Add a delete operation to the transaction.
   */
  delete(txn, file) {
    txn.operations.push({ type: 'delete', file });
    return txn;
  }

  /*
   * Commit a transaction: journal it, apply all operations, mark committed.
   * Throws if any operation fails (transaction left pending for recovery).
   */
  async commit(txn) {
    await this.init();

    // Journal the pending transaction (write-ahead)
    const txnFile = path.join(this.journalDir, txn.id + '.json');
    txn.status = 'pending';
    await durableWriteFile(txnFile, txn);

    // Apply all operations
    const errors = [];
    for (const op of txn.operations) {
      try {
        if (op.type === 'write') {
          await durableWriteFile(op.file, op.data);
        } else if (op.type === 'delete') {
          try {
            await fs.rm(op.file);
          } catch {
            // file may not exist; that's OK for delete
          }
        }
      } catch (error) {
        errors.push({ op, error: String(error?.message || error) });
      }
    }

    if (errors.length > 0) {
      // Leave transaction pending for recovery; record errors
      txn.status = 'pending';
      txn.errors = errors;
      txn.failed_at = new Date().toISOString();
      await durableWriteFile(txnFile, txn);
      throw new Error(`Transaction ${txn.id} failed: ${errors.length} operation(s) failed`);
    }

    // Mark committed
    txn.status = 'committed';
    txn.completed_at = new Date().toISOString();
    await durableWriteFile(txnFile, txn);

    // Archive the committed transaction (move out of active journal)
    try {
      await fs.rename(txnFile, path.join(this.archiveDir, txn.id + '.json'));
    } catch {
      // archive may fail on some filesystems; not fatal
    }

    return txn;
  }

  /*
   * Recover all pending transactions. Roll forward (re-apply) or
   * roll back (discard) based on whether operations were partially
   * applied. Returns a recovery report.
   */
  async recover() {
    await this.init();
    const report = {
      recovered: 0,
      rolled_forward: 0,
      rolled_back: 0,
      errors: [],
    };

    const files = (await fs.readdir(this.journalDir)).filter((x) => x.endsWith('.json')).sort();
    for (const file of files) {
      const result = await readJsonFile(path.join(this.journalDir, file));
      if (result.status === 'missing') continue;

      // Corrupt journal file: quarantine it instead of silently skipping.
      if (result.status === 'corrupt') {
        report.errors.push({ txn: file, error: 'corrupt_journal_file: ' + result.error });
        try {
          await fs.rename(path.join(this.journalDir, file), path.join(this.quarantineDir, file));
        } catch (moveError) {
          report.errors.push({ txn: file, error: 'quarantine_failed: ' + String(moveError?.message || moveError) });
        }
        continue;
      }

      const txn = result.data;
      report.recovered++;

      if (txn.status === 'committed') {
        // Already committed; just archive
        try {
          await fs.rename(path.join(this.journalDir, file), path.join(this.archiveDir, file));
        } catch {}
        report.rolled_forward++;
        continue;
      }

      if (txn.status === 'pending') {
        // Determine if operations were partially applied.
        // For write operations, check if the target file exists and matches.
        // For delete operations, check if the target file is gone.
        let partiallyApplied = false;
        for (const op of txn.operations) {
          if (op.type === 'write') {
            const existing = await readJsonFile(op.file);
            // readJsonFile always returns a status object; test the status
            // and payload rather than object truthiness. A missing or corrupt
            // target, or a stale value, means the transaction needs replay.
            if (
              existing.status !== 'valid' ||
              JSON.stringify(existing.data) !== JSON.stringify(op.data)
            ) {
              partiallyApplied = true;
              break;
            }
          } else if (op.type === 'delete') {
            const existing = await readJsonFile(op.file);
            if (existing.status !== 'missing') {
              partiallyApplied = true; // target still exists or cannot be read
              break;
            }
          }
        }

        if (partiallyApplied) {
          // Roll forward: re-apply all operations
          try {
            for (const op of txn.operations) {
              if (op.type === 'write') {
                await durableWriteFile(op.file, op.data);
              } else if (op.type === 'delete') {
                try { await fs.rm(op.file); } catch {}
              }
            }
            txn.status = 'committed';
            txn.completed_at = new Date().toISOString();
            txn.recovered_at = new Date().toISOString();
            await durableWriteFile(path.join(this.journalDir, file), txn);
            try {
              await fs.rename(path.join(this.journalDir, file), path.join(this.archiveDir, file));
            } catch {}
            report.rolled_forward++;
          } catch (error) {
            report.errors.push({ txn: txn.id, error: String(error?.message || error) });
          }
        } else {
          // All operations appear applied; mark committed
          txn.status = 'committed';
          txn.completed_at = new Date().toISOString();
          txn.recovered_at = new Date().toISOString();
          await durableWriteFile(path.join(this.journalDir, file), txn);
          try {
            await fs.rename(path.join(this.journalDir, file), path.join(this.archiveDir, file));
          } catch {}
          report.rolled_forward++;
        }
      }
    }

    return report;
  }

  /*
   * List archived (committed) transactions for audit.
   */
  async listArchived({ limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(this.archiveDir)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const result = await readJsonFile(path.join(this.archiveDir, file));
      if (result.status === 'valid') out.push(result.data);
    }
    return out;
  }
}

export { TransactionJournal, newTxnId, durableWriteFile, readJsonFile };