import { BUILD_HREF, GARAGE_PRESET, localStudio, buildOutcome } from './garage-build-contract.mjs';

const form = document.querySelector('#garage-build-form');
const run = document.querySelector('#garage-build-run');
const status = document.querySelector('#garage-build-status');
const preview = document.querySelector('#garage-build-preview');
const stop = document.querySelector('#garage-build-stop');
let request;

function resetControls() {
  run.disabled = false;
  run.textContent = 'Retry garage preview';
  stop.hidden = true;
}
stop.addEventListener('click', () => {
  const active = request;
  if (!active) return;
  request = undefined;
  active.abort();
  resetControls();
  status.textContent = 'Stopped waiting on this device. The local builder may still be working.';
  run.focus({ preventScroll: true });
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (request) return;
  preview.hidden = true;
  if (!localStudio(location)) {
    status.textContent = 'Building is available only in an authorized local TGG Studio session. This site does not send a build request.';
    return;
  }
  const active = new AbortController();
  request = active;
  run.disabled = true;
  stop.hidden = false;
  status.textContent = 'Waiting for the local Studio build and tests…';
  try {
    const response = await fetch(BUILD_HREF, {
      method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GARAGE_PRESET), signal: active.signal,
    });
    const value = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
    if (request !== active) return;
    const result = buildOutcome(response.status, value);
    status.textContent = result.text;
    if (result.href) {
      preview.href = result.href;
      preview.hidden = false;
    }
  } catch {
    if (request === active) status.textContent = 'Could not reach the local Studio. Check the connection and retry.';
  } finally {
    if (request === active) {
      request = undefined;
      resetControls();
    }
  }
});
