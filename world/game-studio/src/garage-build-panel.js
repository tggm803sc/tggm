import { BUILD_HREF, GARAGE_PRESET, localStudio, buildOutcome, buildJobHref, buildProgress } from './garage-build-contract.mjs';

const form = document.querySelector('#garage-build-form');
const run = document.querySelector('#garage-build-run');
const status = document.querySelector('#garage-build-status');
const preview = document.querySelector('#garage-build-preview');
const stop = document.querySelector('#garage-build-stop');
let request;

async function jsonRequest(href, method, active, body) {
  const response = await fetch(href, {
    method, mode: 'same-origin', redirect: 'error', credentials: 'same-origin', cache: 'no-store',
    signal: active.controller.signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  return [response.status, response.headers.get('content-type')?.includes('application/json') ? await response.json() : null];
}
function finish(active, result) {
  if (request !== active) return;
  request = undefined;
  active.controller.abort();
  run.disabled = false;
  run.textContent = 'Retry garage preview';
  stop.hidden = true;
  stop.disabled = false;
  status.textContent = result.text;
  if (result.href) { preview.href = result.href; preview.dataset.sourceCommit = result.sourceCommit; preview.hidden = false; }
}
const pause = () => new Promise(resolve => setTimeout(resolve, 750));

stop.addEventListener('click', async () => {
  const active = request;
  if (!active) return;
  if (!active.href) {
    finish(active, { text: 'Stopped waiting on this device. The local builder may still be working.' });
    run.focus({ preventScroll: true });
    return;
  }
  if (active.cancelPending || active.cancelAccepted) return;
  active.cancelPending = true;
  stop.disabled = true;
  status.textContent = 'Asking the local builder to cancel…';
  try {
    const [http, value] = await jsonRequest(active.href, 'DELETE', active);
    if (request !== active) return;
    const result = buildProgress(http, value, active.id);
    if (result && !result.active) { finish(active, result); return; }
    active.cancelAccepted = http === 202 && result?.active === true && value.stage === 'cancelling';
    status.textContent = active.cancelAccepted ? result.text : 'Cancellation was not confirmed. Still checking the local job.';
  } catch {
    if (request === active) status.textContent = 'Could not submit cancellation. Still checking the local job.';
  } finally {
    if (request === active) {
      active.cancelPending = false;
      stop.disabled = Boolean(active.cancelAccepted);
    }
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (request) return;
  preview.hidden = true;
  delete preview.dataset.sourceCommit;
  if (!localStudio(location)) {
    status.textContent = 'Building is available only in an authorized local TGG Studio session. This site does not send a build request.';
    return;
  }
  const active = { controller: new AbortController() };
  request = active;
  run.disabled = true;
  stop.textContent = 'Stop waiting';
  stop.hidden = false;
  status.textContent = 'Requesting the local Studio build…';
  try {
    const [http, value] = await jsonRequest(BUILD_HREF, 'POST', active, GARAGE_PRESET);
    if (request !== active) return;
    const starting = http === 202 ? buildProgress(http, value) : null;
    if (!starting?.active) { finish(active, buildOutcome(http, value)); return; }
    active.id = value.jobId;
    active.href = buildJobHref(active.id);
    stop.textContent = 'Cancel local build';
    status.textContent = starting.text;
    let errors = 0;
    while (request === active) {
      await pause();
      if (request !== active) return;
      if (active.cancelPending) continue;
      let result;
      try {
        const [code, receipt] = await jsonRequest(active.href, 'GET', active);
        if (request !== active) return;
        if (active.cancelPending) continue;
        result = buildProgress(code, receipt, active.id);
      } catch { /* A short network interruption does not prove the builder stopped. */ }
      if (request !== active) return;
      if (!result) {
        if (++errors < 3) { status.textContent = 'Could not read job status. Reconnecting to local Studio…'; continue; }
        finish(active, { text: 'Lost the local job status. It may still be running. No preview was verified.' });
        return;
      }
      errors = 0;
      if (!result.active) { finish(active, result); return; }
      if (!active.cancelAccepted) status.textContent = result.text;
    }
  } catch {
    finish(active, { text: 'Could not reach the local Studio. Check the connection and retry.' });
  }
});
