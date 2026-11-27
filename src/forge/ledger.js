/**
 * Append-only credit ledger helpers.
 *
 * A ledger entry is never edited after it is written. The available balance is
 * the sum of signed amounts, and every entry records the balance after it was
 * applied so an exported ledger can be audited independently.
 */

export const LEDGER_KINDS = [
  'grant',
  'hold',
  'capture',
  'release',
  'purchase',
  'refund',
  'adjustment',
];

export function ledgerBalance(entries = []) {
  return entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
}

export function verifyLedger(entries = []) {
  let running = 0;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry || !LEDGER_KINDS.includes(entry.kind)) {
      return { ok: false, index, reason: `Unknown ledger kind at row ${index + 1}.` };
    }
    if (!Number.isFinite(Number(entry.amount))) {
      return { ok: false, index, reason: `Non-numeric amount at row ${index + 1}.` };
    }
    running += Number(entry.amount);
    if (Number(entry.balanceAfter) !== running) {
      return {
        ok: false,
        index,
        reason: `Balance mismatch at row ${index + 1}: recorded ${entry.balanceAfter}, expected ${running}.`,
      };
    }
    if (running < 0) {
      return { ok: false, index, reason: `Negative balance at row ${index + 1}.` };
    }
  }
  return { ok: true, balance: running };
}

export function ledgerEntry({
  kind,
  amount,
  balanceAfter,
  description = '',
  jobId = null,
  idempotencyKey = '',
  meta = null,
  at = null,
  id = '',
}) {
  return {
    id,
    at,
    kind,
    amount: Number(amount || 0),
    balanceAfter,
    description,
    jobId,
    idempotencyKey,
    meta,
  };
}

export function ledgerCsv(entries = []) {
  const header = ['id', 'at', 'kind', 'amount', 'balanceAfter', 'jobId', 'idempotencyKey', 'description'];
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [
    header.join(','),
    ...entries.map((entry) => header.map((key) => escape(entry[key])).join(',')),
  ].join('\n');
}
