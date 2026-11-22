/**
 * Mocap start retry (W3-19). Camera-busy and model-download failures are
 * transient enough to retry; denied permission and unsupported devices are not.
 */

const RETRYABLE = /busy|abort|network|fetch|load|download|timeout|temporar|readable|try again/i;
const PERMANENT = /denied|permission|not found|no usable camera|unavailable|requires https|not supported|webassembly/i;

export function retryableMocapError(error) {
  const message = String(error?.message || error || '');
  if (PERMANENT.test(message)) return false;
  return RETRYABLE.test(message);
}

export async function retryMocapStart(start, { attempts = 2, delayMs = 350, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), onRetry = () => {} } = {}) {
  const limit = Math.max(1, Math.min(4, Math.floor(Number(attempts) || 1)));
  let lastError;
  for (let attempt = 1; attempt <= limit; attempt += 1) {
    try {
      return { ok: true, session: await start(attempt), attempts: attempt };
    } catch (error) {
      lastError = error;
      if (attempt >= limit || !retryableMocapError(error)) break;
      onRetry({ attempt, attempts: limit, error });
      await wait(delayMs);
    }
  }
  return { ok: false, error: lastError, message: lastError?.message || String(lastError), retryable: retryableMocapError(lastError) };
}
