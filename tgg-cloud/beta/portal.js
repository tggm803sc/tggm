import { createCrashCapture } from './crash-capture.mjs';

const $ = (id) => document.getElementById(id);
const form = $('auth');
const status = $('status');
const crashes = createCrashCapture();
const humanErrors = {
  access_denied: 'Access denied. Check your track, password, and invite. Invite keys only work once.',
  auth_busy: 'Too many sign-in attempts. Wait a few minutes and try again.',
  invalid_credentials: 'Check that your handle and password meet the form requirements.',
  tester_name_unavailable: 'That tester handle is already registered for this track.',
  invalid_beta_report: 'TGG could not sign that file. Choose an unsigned TGG Beta Report.',
  body_too_large: 'That report is too large for the portal.',
  report_signing_budget: 'You reached the signing limit for this session.',
};
function announce(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}
async function api(path, body) {
  const response = await fetch('/api/beta/' + path, body === undefined ? {
    credentials: 'same-origin', redirect: 'error',
  } : {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(humanErrors[data.error] ?? 'The portal could not complete that request. Try again or contact the TGG operator.');
  return data;
}
function node(tag, value, className) {
  const item = document.createElement(tag);
  item.textContent = value;
  if (className) item.className = className;
  return item;
}
function renderReleases({ releases, tester }) {
  for (const section of document.querySelectorAll('[data-track]')) {
    const track = section.dataset.track;
    const visible = releases.filter((item) => item.track === track);
    const list = section.querySelector('[data-builds]');
    list.replaceChildren();
    if (visible.length === 0) {
      const empty = track !== 'public-preview' && tester?.track !== track ? 'Sign in with access to this track.' : 'No build in this track yet.';
      list.append(node('p', empty, 'muted'));
    }
    for (const release of visible) {
      const item = document.createElement('article');
      item.className = 'release';
      const size = (release.bytes / 1024 / 1024).toFixed(2);
      const changes = document.createElement('ul');
      changes.setAttribute('aria-label', 'Changelog');
      for (const line of release.changelog) changes.append(node('li', line));
      const download = node('a', 'Download ZIP · ' + size + ' MiB', 'download');
      download.href = '/api/beta/download/' + encodeURIComponent(release.id);
      const check = document.createElement('details');
      check.append(node('summary', 'Verify download'), node('code', release.sha256));
      item.append(node('h4', release.title), node('p', 'Commit ' + release.commit.slice(0, 12), 'muted'), changes, download, check);
      list.append(item);
    }
  }
}
async function refresh() {
  const data = await api('catalog');
  renderReleases(data);
  const tester = data.tester;
  $('account').hidden = !tester;
  form.hidden = Boolean(tester);
  $('feedback').hidden = !tester;
  $('seal').hidden = !data.reportSigning;
  $('signed-in').textContent = tester ? tester.handle + ' · ' + data.tracks[tester.track] : '';
  $('consent').elements.enabled.checked = tester?.crashConsent === true;
  crashes.restore(tester?.crashConsent === true);
  return data;
}
function syncAuth() {
  const joining = $('mode').value === 'signup';
  const protectedSignup = joining && $('track').value !== 'public-preview';
  for (const field of ['track-password', 'invite-key']) {
    $(field).hidden = !protectedSignup;
    $(field).firstElementChild.required = protectedSignup;
    $(field).firstElementChild.disabled = !protectedSignup;
  }
  form.elements.password.autocomplete = joining ? 'new-password' : 'current-password';
  $('auth-submit').textContent = joining ? 'Create tester account' : 'Sign in';
}
$('track').addEventListener('change', syncAuth);
$('mode').addEventListener('change', syncAuth);
syncAuth();
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { mode, ...payload } = Object.fromEntries(new FormData(form));
  const button = $('auth-submit');
  button.disabled = true;
  try {
    await api(mode, payload);
    form.reset();
    syncAuth();
    await refresh();
    announce(mode === 'signup' ? 'Tester account created.' : 'Signed in.');
  } catch (error) { announce(error.message, true); }
  finally { button.disabled = false; }
});
$('logout').addEventListener('click', async () => {
  try { crashes.dispose(); await api('logout', {}); await refresh(); announce('Signed out.'); }
  catch (error) { announce(error.message, true); }
});
$('consent').addEventListener('submit', async (event) => {
  event.preventDefault();
  const enabled = event.target.elements.enabled.checked;
  try { await crashes.setEnabled(enabled); announce(enabled ? 'Crash counts enabled for this session.' : 'Crash counts are off.'); }
  catch { announce('Could not save your crash preference. No new events are sent unless the portal confirms opt-in.', true); }
});
$('seal').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { report, approval } = event.target.elements;
  const file = report.files[0];
  if (!approval.checked || !file) return;
  if (file.size >= 3 * 1024 * 1024) return announce('That report is too large for the portal.', true);
  try {
    let original;
    try { original = JSON.parse(await file.text()); }
    catch { throw new Error('Choose a valid TGG Beta Report JSON file.'); }
    const { envelope } = await api('report/seal', { consent: true, envelope: original });
    const url = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 2) + '\n'], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tgg-beta-report-signed.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    event.target.reset();
    announce('Signed report downloaded. Nothing was posted to an issue tracker.');
  } catch (error) { announce(error.message, true); }
});
refresh().then(() => announce('Release tracks loaded.')).catch((error) => announce(error.message, true));
