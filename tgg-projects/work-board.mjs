import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const HEAD = /^[a-f0-9]{40}$/;
const ID = /^[0-9]{3}$/;
const LANES = ['needs_evidence','planned','in_progress','blocked','verified_qa'];
const MAX_BYTES = 512 * 1024;
const labels = { needs_evidence:'Needs evidence', planned:'Planned', in_progress:'In progress',
  blocked:'Blocked', verified_qa:'Verified QA (not released)' };
const method = new Set(['browser','emulator','physical_device','hosted_ci','fixture']);

function bounded(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}

export function parseQueue(markdown) {
  if (!bounded(markdown, 1, MAX_BYTES) || Buffer.byteLength(markdown) > MAX_BYTES) {
    throw new Error('Invalid or oversized canonical queue.');
  }
  const tasks = [];
  let lane = 'General';
  const seen = new Set();
  for (const line of markdown.split(/\r?\n/u)) {
    const section = line.match(/^##\s+(.{1,120})$/u);
    if (section) lane = section[1];
    const asRow = line.match(/^\|\s+([0-9]{3})\s+\|\s*(.*?)\s*\|\s*$/u);
    if (!asRow) continue;
    const [, id, body] = asRow;
    if (seen.has(id) || !bounded(body, 4, 13000) || tasks.length >= 150) {
      throw new Error('Invalid or duplicate canonical row.');
    }
    seen.add(id);
    const task = body.split(/\s+\*\*/u, 1)[0];
    tasks.push({id, section:lane, title:task.slice(0,190)});
  }
  if (!tasks.length) throw new Error('No ticket rows found.');
  return tasks;
}

function explicitEvidence(value) {
  if (!value || !['planned','in_progress','blocked','verified_qa'].includes(value.status) ||
      !HEAD.test(value.queueRevision ?? '') || !ID.test(value.queueId ?? '') ||
      !bounded(value.note, 1, 360)) throw new Error('Invalid board evidence.');
  if (value.status !== 'verified_qa') return { note:value.note.trim() };
  if (!HEAD.test(value.buildRevision ?? '') || !method.has(value.method) ||
      typeof value.reference !== 'string' ||
      !/^https:\/\/github\.com\/tggm803sc\/(?:[A-Za-z0-9_-]+)\/(?:actions\/runs\/[0-9]+(?:\/job\/[0-9]+|\/artifacts\/[0-9]+)?|pull\/[0-9]+|commit\/[a-f0-9]{40})$/u.test(value.reference)) {
    throw new Error('Verified QA requires exact build, method, and TGG GitHub evidence.');
  }
  return { note:value.note.trim(), buildRevision:value.buildRevision, method:value.method,
           reference:value.reference, verifiedBy:'caller-supplied receipt' };
}

export function draftTicket(value, validIds) {
  if (!value || (value.kind !== undefined && value.kind !== 'ticket_draft') ||
      !bounded(value.title, 3, 120) || !bounded(value.description, 3, 6000) ||
      (value.queueId !== undefined && !validIds.has(value.queueId))) throw new Error('Invalid ticket draft.');
  return {kind:'ticket_draft', title:value.title.trim(), description:value.description.trim(),
    ...(value.queueId ? {queueId:value.queueId} : {}), approval:'required', submitted:false};
}

export function workBoard({markdown, queueRevision, evidence = [], drafts = []} = {}) {
  if (!HEAD.test(queueRevision ?? '') || !Array.isArray(evidence) || evidence.length > 150 ||
      !Array.isArray(drafts) || drafts.length > 20) throw new Error('Invalid board request.');
  const tasks = parseQueue(markdown);
  const ids = new Set(tasks.map(task => task.id));
  const seen = new Map();
  const stale = [];
  for (const event of evidence) {
    const details = explicitEvidence(event);
    if (!ids.has(event.queueId)) throw new Error('Evidence points to an unknown canonical ticket.');
    if (event.queueRevision !== queueRevision) { stale.push(event.queueId); continue; }
    if (seen.has(event.queueId)) throw new Error('One current evidence record per ticket.');
    seen.set(event.queueId, {status:event.status, evidence:details});
  }
  const lanes = Object.fromEntries(LANES.map(l => [l, []]));
  for (const ticket of tasks) {
    const verified = seen.get(ticket.id);
    const status = verified?.status ?? 'needs_evidence';
    lanes[status].push({...ticket, status, evidence:verified?.evidence ?? null});
  }
  return {kind:'tgg_work_board', queueRevision, origin:'canonical queue supplied by caller',
    total:tasks.length, staleEvidence:[...new Set(stale)].sort(),
    counts:Object.fromEntries(LANES.map(l => [l,lanes[l].length])), lanes,
    proposals:drafts.map(d => draftTicket(d,ids)), releaseAuthorizations:0};
}

const escapeMarkdown = value => value.replace(/[\r\n]+/gu,' ').replace(/[&<>]/gu,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[x])
  .replace(/[[\]()!_*#|]/gu,x=>'\\'+x);
export function toMarkdown(board) {
  const lines = ['# TGG Work Board','', 'Canonical queue commit: '+board.queueRevision,
    'QA is not a release decision. Draft proposals are not submitted.',''];
  for (const lane of LANES) {
    lines.push('## '+labels[lane]+' ('+board.counts[lane]+')','');
    for (const task of board.lanes[lane]) {
      lines.push('- **#'+task.id+'** '+escapeMarkdown(task.title));
      if (task.evidence) lines.push('  - '+escapeMarkdown(task.evidence.note));
      if (task.evidence?.reference) lines.push('  - '+task.evidence.method+
           ' · '+task.evidence.buildRevision+' · '+task.evidence.reference);
    }
    lines.push('');
  }
  if (board.staleEvidence.length) lines.push('Ignored stale receipts: '+board.staleEvidence.join(', '),'');
  if (board.proposals.length) {
    lines.push('## Ticket drafts (owner approval required)','');
    for (const proposal of board.proposals)
      lines.push('- '+escapeMarkdown(proposal.title)+': '+escapeMarkdown(proposal.description));
  }
  return lines.join('\n')+'\n';
}

async function main() {
  let bytes = 0;
  const chunks = [];
  for await (const part of process.stdin) {
    bytes += part.length;
    if (bytes > MAX_BYTES) throw new Error('Board input too large.');
    chunks.push(part);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (input.format !== undefined && !['json','markdown'].includes(input.format))
    throw new Error('Unsupported board format.');
  const board = workBoard(input);
  process.stdout.write(input.format === 'markdown' ? toMarkdown(board) : JSON.stringify(board)+'\n');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => {process.stderr.write('Invalid TGG Work Board input.\n');process.exitCode=1;});
}
