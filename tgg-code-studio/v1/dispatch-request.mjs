import { createHash } from 'node:crypto';
import { plan } from './handoff-inbox.mjs';

const spec = plan.find(x => x.id === 'moving-day');
const repo = 'tggm803sc/tggm';
const schema = 'tgg-code-studio.dispatch-request.v1';
const makePayload = () => ({
  schema, repository: repo, operation: 'verify-existing-opening-receipt',
  pr: spec.pr, commit: spec.sha, run: spec.run, job: spec.jobs[0].name,
  scheduler: 'Studio Cloud', executionScope: 'read-only-existing-hosted-evidence',
});
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function prepareDispatch(report) {
  const candidates = report?.cards?.filter(c => c.id === spec.id);
  const card = candidates?.length === 1 ? candidates[0] : null;
  if (!card?.exactHead || card.pr !== spec.pr || card.commit !== spec.sha ||
      card.approval !== 'not granted' || card.dispatch !== 'disabled' ||
      card.receipts?.length !== 1 || card.receipts[0].label !== spec.jobs[0].label ||
      card.receipts[0].result !== 'passed' || !new RegExp('^https://github[.]com/tggm803sc/tggm/actions/runs/' + spec.run + '/job/[0-9]+$').test(card.receipts[0].jobUrl ?? '')) {
    return { approval:'not granted', dispatch:'blocked', reason:'The pinned Moving Day receipt is unavailable, stale or not passing.', request:null };
  }
  const payload = makePayload();
  return { approval:'not granted', dispatch:'blocked', reason:'The owner has not approved this request. No scheduler connection is active.', request:{
    payload, requestDigest:digest(payload), approval:'not granted', dispatch:'not dispatched',
  }};
}

/** Only validate the offline request format. This never confers permission. */
export function validateDispatchRequest(candidate) {
  const payload = makePayload();
  try {
    return Object.keys(candidate).sort().join(',') === 'approval,dispatch,payload,requestDigest' &&
      candidate.approval === 'not granted' && candidate.dispatch === 'not dispatched' &&
      JSON.stringify(candidate.payload) === JSON.stringify(payload) && candidate.requestDigest === digest(payload);
  } catch { return false; }
}

export function addDispatchControls(html, status) {
  const end = '</h2><p class="hint">Hosted evidence only.';
  const target = '<h2>Handoff Inbox' + end;
  if (!html.includes(target)) throw Error('Handoff Inbox markup changed');
  const available = validateDispatchRequest(status.request);
  const controls = '<div class="stat"><h3>Prepare one dispatch request</h3>' +
    '<p>Approval: not granted. Dispatch: blocked. Studio Cloud remains the sole scheduler.</p>' +
    (available
      ? '<p>Read-only scope: verify the existing Moving Day hosted receipt, no rerun or repo writes.</p><a href="./moving-day-dispatch-request.json" download>Download request for owner review</a><p class="hint">Downloading does not approve, queue or start anything.</p>'
      : '<p class="hint">No request: exact hosted evidence is stale, missing or did not pass.</p>') + '</div>';
  return html.replace(target,'<h2>Handoff Inbox</h2>'+controls+'<p class="hint">Hosted evidence only.');
}
