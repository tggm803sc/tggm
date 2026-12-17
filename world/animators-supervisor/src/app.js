import { CLIP_CATALOG, RETARGET_PROFILES, REVIEW_GATES, ANIMATION_DEPARTMENTS, ANIMATION_WORKSPACES, createShot, approveShot, summarizeProduction, validateClipMetadata } from './domain.js';
import { normalizeMotionTakeReceipt, parseMotionTakeReceipt } from '../../src/anim/motion-take-receipt.mjs';
const TAKE_KEY = 'tgg-animators-supervisor-takes-v1';
const MAX_TAKES = 24;
const $ = (selector) => document.querySelector(selector);
const STORAGE_KEY = 'tgg-animators-supervisor-v1';
const initialShots = [
  createShot({ name: 'Midtown — player locomotion pass', character: 'Player', performance: 'Locomotion', priority: 'High' }, () => 'shot-midtown-locomotion'),
  createShot({ name: 'Studio 808 — artist performance', character: 'Maya / Dante', performance: 'Performance', priority: 'High' }, () => 'shot-studio808-performance'),
  createShot({ name: 'The Crown — arrival cinematic', character: 'Player', performance: 'Cinematic', priority: 'Normal' }, () => 'shot-crown-arrival'),
];
let shots = loadShots();
let motionTakes = loadMotionTakes();
function loadShots() {
  try { const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); return Array.isArray(parsed) ? parsed : initialShots; }
  catch { return initialShots; }
}
function loadMotionTakes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TAKE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    const collected = new Map();
    for (const entry of parsed.slice(0, MAX_TAKES)) {
      try {
        const receipt = normalizeMotionTakeReceipt(entry);
        if (!collected.has(receipt.clipId)) collected.set(receipt.clipId, receipt);
      } catch { /* Ignore malformed local records. */ }
    }
    return [...collected.values()];
  } catch { return []; }
}
function renderMotionTakes() {
  const list = $('#motion-take-list');
  list.replaceChildren();
  for (const take of motionTakes) {
    const card = document.createElement('p');
    card.className = 'clip-row';
    card.textContent = take.clipId + ' · ' + (take.source === 'mocap' ? 'Camera take' : 'Imported-video take') +
      ' · ' + take.durationSeconds + 's at ' + take.fps + ' fps · ' + take.skeletalTracks + ' skeletal tracks · Pending evidence';
    list.append(card);
  }
  if (!motionTakes.length) list.textContent = 'No motion takes catalogued.';
  const select = $('#motion-take-select');
  const previous = select.value;
  select.replaceChildren(...motionTakes.map((take) => new Option(take.clipId, take.clipId)));
  if (motionTakes.some((take) => take.clipId === previous)) select.value = previous;
  $('#motion-take-link').disabled = !select.value || !$('#review-shot').value;
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(shots)); }
  catch { announce('Local storage is unavailable. Export the report to keep a copy.'); }
}
function announce(message) { $('#review-message').textContent = message; }
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function render() {
  const summary = summarizeProduction(shots);
  $('#metric-shots').textContent = summary.active;
  $('#metric-clips').textContent = CLIP_CATALOG.length;
  $('#metric-review').textContent = shots.filter((shot) => shot.status !== 'Approved').length;
  $('#metric-ready').textContent = summary.readiness + '%';
  $('#shot-rows').innerHTML = shots.map((shot) => '<tr><td><strong>' + escapeHtml(shot.name) + '</strong><small>' + escapeHtml(shot.id) + '</small></td><td>' + escapeHtml(shot.character) + '</td><td>' + escapeHtml(shot.performance) + '</td><td><span class="priority ' + shot.priority.toLowerCase() + '">' + escapeHtml(shot.priority) + '</span></td><td><span class="status ' + (shot.status === 'Approved' ? 'approved' : 'progress') + '">' + escapeHtml(shot.status) + '</span></td></tr>').join('') || '<tr><td colspan="5">No shots in the queue yet.</td></tr>';
  $('#clip-count').textContent = CLIP_CATALOG.length + ' CLIPS';
  $('#clip-list').innerHTML = CLIP_CATALOG.map((clip) => {
    const valid = validateClipMetadata(clip).ok;
    return '<article class="clip-row"><div class="clip-icon">◷</div><div><strong>' + escapeHtml(clip.label) + '</strong><small>' + clip.duration + 's · ' + (clip.loop ? 'Looping' : 'One-shot') + ' · ' + escapeHtml(clip.id) + '</small></div><span class="status ' + (valid ? 'approved' : 'progress') + '">' + (valid ? 'Metadata OK' : 'Check') + '</span></article>';
  }).join('');
  $('#rig-list').innerHTML = RETARGET_PROFILES.map((rig) => '<div class="rig-row"><div><strong>' + escapeHtml(rig.label) + '</strong><small>' + escapeHtml(rig.source) + '</small></div><span class="status approved">Profile exists</span></div>').join('');
  $('#department-list').innerHTML = ANIMATION_DEPARTMENTS.map((item) => '<article class="map-card"><strong>' + escapeHtml(item.label) + '</strong><p>' + escapeHtml(item.focus) + '</p></article>').join('');
  $('#workspace-list').innerHTML = ANIMATION_WORKSPACES.map((item) => '<article class="map-card"><div class="map-card-head"><strong>' + escapeHtml(item.label) + '</strong><span class="status ' + (item.status === 'active' ? 'approved' : 'progress') + '">' + (item.status === 'active' ? 'MVP active' : 'Next phase') + '</span></div><p>' + escapeHtml(item.detail) + '</p></article>').join('');
  const select = $('#review-shot'); const previous = select.value;
  select.innerHTML = shots.filter((shot) => shot.status !== 'Approved').map((shot) => '<option value="' + escapeHtml(shot.id) + '">' + escapeHtml(shot.name) + '</option>').join('');
  if (shots.some((shot) => shot.id === previous && shot.status !== 'Approved')) select.value = previous;
  $('#approve-shot').disabled = !select.value;
  renderReviewEditor();
  renderMotionTakes();
}
function renderReviewEditor() {
  const shot = shots.find((item) => item.id === $('#review-shot').value);
  const take = motionTakes.find((item) => item.clipId === shot?.motionTakeId);
  $('#review-motion-take').textContent = take ? 'Linked motion take: ' + take.clipId + ' (metadata only)' : '';
  $('#motion-take-link').disabled = !$('#motion-take-select').value || !shot;
  $('#review-checklist').innerHTML = shot ? REVIEW_GATES.map((gate) =>
    '<label class="check-row"><input type="checkbox" data-gate="' + gate.id + '"' + (shot.gates?.[gate.id] ? ' checked' : '') + '><span>' + escapeHtml(gate.label) + '</span></label>'
  ).join('') : '<p class="note">Add a shot to begin review.</p>';
  $('#evidence-capture').value = shot?.evidence?.reviewCapture || '';
  $('#evidence-runtime').value = shot?.evidence?.runtimeBuild || '';
  $('#evidence-performance').value = shot?.evidence?.performanceReport || '';
  $('#evidence-commit').value = shot?.evidence?.sourceCommit || '';
}
$('#add-shot').addEventListener('click', () => $('#shot-dialog').showModal());
$('#shot-form').addEventListener('submit', (event) => {
  event.preventDefault(); const data = new FormData(event.currentTarget);
  try {
    shots.unshift(createShot(Object.fromEntries(data.entries())));
    persist(); render(); event.currentTarget.reset(); $('#shot-dialog').close(); announce('Shot added to the production queue.');
  } catch (error) { announce(error.message); }
});
$('#review-shot').addEventListener('change', renderReviewEditor);
$('#review-checklist').addEventListener('change', (event) => {
  const gateId = event.target?.dataset?.gate;
  const shot = shots.find((item) => item.id === $('#review-shot').value);
  if (!shot || !gateId) return;
  shot.gates = { ...shot.gates, [gateId]: event.target.checked };
  persist();
});
for (const [inputId, evidenceKey] of [['evidence-capture','reviewCapture'],['evidence-runtime','runtimeBuild'],['evidence-performance','performanceReport'],['evidence-commit','sourceCommit']]) {
  $('#' + inputId).addEventListener('change', (event) => {
    const shot = shots.find((item) => item.id === $('#review-shot').value);
    if (!shot) return;
    shot.evidence = { ...shot.evidence, [evidenceKey]: event.target.value.trim() };
    persist();
  });
}
$('#motion-take-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = $('#motion-take-message');
  try {
    const receipt = parseMotionTakeReceipt($('#motion-take-json').value);
    if (motionTakes.some((take) => take.clipId === receipt.clipId)) throw new Error('A take with that clip ID is already catalogued.');
    if (motionTakes.length >= MAX_TAKES) throw new Error('This local review library has reached its 24-take limit.');
    const next = [...motionTakes, receipt];
    localStorage.setItem(TAKE_KEY, JSON.stringify(next));
    motionTakes = next;
    $('#motion-take-json').value = '';
    renderMotionTakes();
    $('#motion-take-select').value = receipt.clipId;
    message.textContent = 'Motion take metadata added locally.';
  } catch (error) {
    message.textContent = error?.name === 'QuotaExceededError' || error?.name === 'SecurityError'
      ? 'Local storage is unavailable. The take was not saved.' : error.message;
  }
});
$('#motion-take-link').addEventListener('click', () => {
  const shot = shots.find((item) => item.id === $('#review-shot').value);
  const take = motionTakes.find((item) => item.clipId === $('#motion-take-select').value);
  if (!shot || !take || shot.status === 'Approved') return;
  const next = shots.map((item) => item === shot ? { ...item, motionTakeId: take.clipId } : item);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    shots = next;
    renderReviewEditor();
    $('#motion-take-message').textContent = 'Take linked. Existing review gates and evidence are still required.';
  } catch {
    $('#motion-take-message').textContent = 'Local storage is unavailable. The link was not saved.';
  }
});
$('#approve-shot').addEventListener('click', () => {
  const index = shots.findIndex((item) => item.id === $('#review-shot').value);
  if (index < 0) return;
  const result = approveShot(shots[index]);
  if (!result.ok) { announce('Approval blocked: ' + result.issues[0]); return; }
  shots[index] = result.shot; persist(); render(); announce('Shot approved and recorded locally.');
});
$('#export-report').addEventListener('click', () => {
  const report = {
    product: 'TGG Animators Supervisor', version: '0.1.0', generatedAt: new Date().toISOString(),
    storage: 'local-browser',
    integration: { worldAnimationCatalog: 'snapshot', tggFlow: 'not-connected', unrealRuntime: 'not-connected', browserRuntime: 'not-connected' },
    shots, motionTakes, clips: CLIP_CATALOG, retargetProfiles: RETARGET_PROFILES, summary: summarizeProduction(shots),
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = 'tgg-animators-supervisor-report.json'; link.click(); URL.revokeObjectURL(url);
});
render();
